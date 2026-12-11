"""Reproduce a public source archive from its exact tagged Git tree."""

import argparse
from hashlib import file_digest, sha256
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from zipfile import ZIP_STORED, ZipFile, ZipInfo


PUBLIC_MANIFEST = "SOURCE_MANIFEST.json"
PUBLIC_RECORD = "SOURCE_RELEASE.json"
PUBLIC_METADATA = {PUBLIC_MANIFEST, PUBLIC_RECORD}
FULL_SHA = re.compile(r"[0-9a-f]{40}")
SHA256 = re.compile(r"[0-9a-f]{64}")
RELEASE_VERSION = re.compile(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)?")


def file_hash(path: Path) -> str:
    with path.open("rb") as handle:
        return file_digest(handle, "sha256").hexdigest()


def repository_git(repository: Path, *arguments: str, **kwargs) -> bytes:
    environment = {name: value for name, value in os.environ.items() if not name.upper().startswith("GIT_")}
    environment.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_SYSTEM=os.devnull)
    return subprocess.check_output(
        ["git", "-C", str(repository), "-c", "core.autocrlf=false", "-c", "core.eol=lf", *arguments],
        env=environment, stderr=subprocess.PIPE, **kwargs,
    )


def valid_path(name: str) -> bool:
    path = PurePosixPath(name)
    return (bool(path.parts) and not path.is_absolute() and name == path.as_posix()
            and not {".git", ".."}.intersection(part.casefold() for part in path.parts)
            and all(not re.search(r'[\\:\x00-\x1f<>|?*"]|[. ]$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)',
                                  part, re.IGNORECASE) for part in path.parts))


def decode_manifest(body: bytes) -> dict[str, str]:
    files = json.loads(body)
    if (not isinstance(files, dict) or not files or PUBLIC_METADATA.intersection(files)
            or len({name.casefold() for name in files}) != len(files)
            or any(not valid_path(name) or not isinstance(digest, str) or not SHA256.fullmatch(digest)
                   for name, digest in files.items())):
        raise ValueError("Invalid source manifest paths or digests")
    canonical = json.dumps(files, sort_keys=True, separators=(",", ":")).encode() + b"\n"
    if body != canonical:
        raise ValueError("Expected the canonical source manifest serialization")
    return files


def verify_zip(archive: Path, files: dict[str, str], digest: str) -> None:
    if not SHA256.fullmatch(digest) or file_hash(archive) != digest:
        raise ValueError("Source ZIP digest differs from the exact release digest")
    with ZipFile(archive) as bundle:
        if bundle.namelist() != sorted(files):
            raise ValueError("The source ZIP differs from the selected paths")
        for name, expected in files.items():
            with bundle.open(name) as file:
                if file_digest(file, "sha256").hexdigest() != expected:
                    raise ValueError(f"The source ZIP differs from the manifest at {name}")


def write_bundle(snapshot: Path, archive: Path, hash_by_path: dict[str, str]) -> str:
    with ZipFile(archive, "w", compression=ZIP_STORED) as bundle:
        for name in sorted(hash_by_path):
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, (snapshot / name).read_bytes())
    digest = file_hash(archive)
    verify_zip(archive, hash_by_path, digest)
    return digest


def verify_record(body: bytes, manifest: bytes, version: str, parent: str | None) -> dict:
    record = json.loads(body)
    required = {"schema", "version", "released_at", "source_zip_sha256", "manifest_sha256", "previous_public_commit"}
    if (not isinstance(record, dict) or set(record).difference(required | {"game_version"})
            or not required <= record.keys() or not RELEASE_VERSION.fullmatch(version)
            or record["schema"] != 1 or record["version"] != version
            or not isinstance(record["source_zip_sha256"], str) or not SHA256.fullmatch(record["source_zip_sha256"])
            or record["manifest_sha256"] != sha256(manifest.removesuffix(b"\n")).hexdigest()
            or record["previous_public_commit"] != parent
            or ("game_version" in record and record["game_version"] != version.partition("-")[0])):
        raise ValueError("Source-release metadata differs from the expected release")
    return record


def build_artifacts(repository: Path, commit: str, tag: str, output: Path) -> None:
    if not FULL_SHA.fullmatch(commit) or not tag.startswith("v") or not RELEASE_VERSION.fullmatch(tag[1:]):
        raise ValueError("Expected a full source SHA and version tag")

    def git(*args: str) -> bytes:
        return repository_git(repository, *args)

    if git("cat-file", "-t", f"refs/tags/{tag}").strip() != b"tag":
        raise ValueError("The public release tag must be annotated")
    if git("rev-parse", f"refs/tags/{tag}^{{commit}}").decode().strip() != commit:
        raise ValueError("Public release tag points at a different commit")
    current, *parents = git("rev-list", "--parents", "-n", "1", commit).decode().split()
    if current != commit or len(parents) > 1:
        raise ValueError("Expected a linear public snapshot history")
    manifest = git("show", f"{commit}:{PUBLIC_MANIFEST}")
    record_body = git("show", f"{commit}:{PUBLIC_RECORD}")
    files = decode_manifest(manifest)
    record = verify_record(record_body, manifest, tag[1:], next(iter(parents), None))
    if "game_version" in record and git("show", f"{commit}:VERSION").decode().strip() != record["game_version"]:
        raise ValueError("VERSION differs from the tagged public release")
    with TemporaryDirectory(dir=output.parent) as scratch:
        scratch = Path(scratch)
        archive = scratch / "source.tar"
        git("archive", "--format=tar", f"--output={archive}", commit)
        with tarfile.open(archive) as tar:
            members = [entry for entry in tar if not entry.isdir()]
            if (sorted(entry.name for entry in members) != sorted(files.keys() | PUBLIC_METADATA)
                    or any(not entry.isfile() for entry in members)):
                raise ValueError("Public commit differs from the manifest file selection")
            tree = scratch / "tree"
            tar.extractall(tree, members=members, filter="data")
        result = scratch / "artifacts"
        result.mkdir()
        digest = write_bundle(tree, result / "source.zip", files)
        if digest != record["source_zip_sha256"]:
            raise ValueError("The tagged public commit does not reproduce the release ZIP")
        (result / PUBLIC_MANIFEST).write_bytes(manifest)
        (result / PUBLIC_RECORD).write_bytes(record_body)
        result.rename(output)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--tag", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("The artifact output already exists")
    build_artifacts(Path.cwd(), args.commit, args.tag, args.output.resolve())


if __name__ == "__main__":
    main()
