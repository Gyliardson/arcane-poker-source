"""Synchronize release version projections from the root VERSION file."""

import argparse
import json
from pathlib import Path
import re
import tomllib


ROOT = Path(__file__).resolve().parents[1]
STABLE_VERSION = re.compile(r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)")
READMES = ("README.md", "README.pt-BR.md", "README.ja.md", "README.es.md")


def read_version(root: Path) -> str:
    version = (root / "VERSION").read_text(encoding="ascii").removesuffix("\n")
    if not STABLE_VERSION.fullmatch(version):
        raise ValueError("VERSION must contain a single stable SemVer version (X.Y.Z)")
    return version


def replace_version(content: str, pattern: str, version: str, name: str) -> str:
    updated, count = re.subn(pattern, lambda match: match[1] + version + match[2], content, flags=re.MULTILINE)
    if count != 1:
        raise ValueError(f"Expected one product version in {name}, found {count}")
    return updated


def sync_versions(root: Path, *, check: bool) -> list[str]:
    version = read_version(root)
    changes: dict[Path, str] = {}

    def update(name: str, transform) -> None:
        path = root / name
        content = path.read_text(encoding="utf-8")
        updated = transform(content)
        if updated != content:
            changes[path] = updated

    def project_version(content: str) -> str:
        updated = replace_version(content, r'^(version = ")[^"\r\n]*(")$', version, "pyproject.toml")
        if tomllib.loads(updated)["project"]["version"] != version:
            raise ValueError("Expected the version field in the [project] table of pyproject.toml")
        return updated

    def package_version(content: str, lockfile: bool) -> str:
        package = json.loads(content)
        changed = package["version"] != version
        package["version"] = version
        if lockfile:
            frontend_package = package["packages"][""]
            changed |= frontend_package["version"] != version
            frontend_package["version"] = version
        return json.dumps(package, ensure_ascii=False, indent=2) + "\n" if changed else content

    update("pyproject.toml", project_version)
    update("frontend/package.json", lambda content: package_version(content, False))
    update("frontend/package-lock.json", lambda content: package_version(content, True))
    balance = "backend/arcane_poker/config/balance.py"
    update(balance, lambda content: replace_version(content, r'^(GAME_VERSION = ")[^"\r\n]*(")$', version, balance))
    for readme in READMES:
        update(readme, lambda content: replace_version(
            content, r"^(\[!\[[^\]]+\]\(https://img\.shields\.io/badge/[^/\n-]+-)[^-\n]+(-f0cf7b\?)",
            version, readme,
        ))

    if not check:
        for path, content in changes.items():
            path.write_text(content, encoding="utf-8", newline="\n")
    return [path.relative_to(root).as_posix() for path in changes]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="Report drift without editing files")
    mode.add_argument("--write", action="store_true", help="Update projections to match VERSION")
    arguments = parser.parse_args()
    try:
        changed = sync_versions(ROOT, check=arguments.check)
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"{error}\n")
    if changed:
        print("\n".join(changed))
    if arguments.check and changed:
        parser.exit(1, "Product version drift. Run python scripts/sync_product_version.py --write\n")


if __name__ == "__main__":
    main()
