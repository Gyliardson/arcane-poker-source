"""Reserve a local port, verify Arcane Poker over HTTP, and open the selected view."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
from threading import Event, Thread
from time import monotonic
from urllib.error import URLError
from urllib.request import ProxyHandler, build_opener
import webbrowser


ROOT = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1"
DEFAULT_PORT, FALLBACK_PORT = 8000, 8016
READINESS_TIMEOUT = 25


def reserve_port(port: int) -> socket.socket:
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        listener.bind((HOST, port))
        listener.listen()
    except OSError:
        listener.close()
        raise
    return listener


def build_frontend_if_needed(force: bool) -> None:
    frontend = ROOT / "frontend"
    output = frontend / "dist" / "index.html"
    if not force and output.is_file():
        built_at = output.stat().st_mtime
        sources = [*frontend.glob("*.json"), *frontend.glob("vite.config.*"), frontend / "index.html"]
        for folder in ("src", "public"):
            sources.extend(path for path in (frontend / folder).rglob("*") if path.is_file())
        if all(path.stat().st_mtime <= built_at for path in sources):
            return
    print("[INFO] Compilando o frontend...", flush=True)
    npm = "npm.cmd" if os.name == "nt" else "npm"
    subprocess.run([npm, "run", "build"], cwd=frontend, check=True)


def check_http(origin: str) -> None:
    client = build_opener(ProxyHandler({}))

    def is_app_shell(body: bytes) -> bool:
        return b'id="root"' in body

    checks = (
        ("/api/health", lambda body: json.loads(body)["status"] == "ok"),
        ("/api/bootstrap", lambda body: "profile" in json.loads(body)),
        ("/api/journey/overview", lambda body: "records" in json.loads(body)),
        ("/api/journey/catalog", lambda body: bool(json.loads(body)["starting_cores"])),
        ("/api/journey/session?mode=expedition", lambda body: json.loads(body)["mode"] == "expedition"),
        ("/api/journey/session?mode=chronicle", lambda body: json.loads(body)["mode"] == "chronicle"),
        ("/api/lab/catalog", lambda body: any(
            variant["variant_id"] == "hybrid_5p_6c" and variant["single_use_powers_per_hand"] is False
            for variant in json.loads(body)["variants"]
        )),
        ("/api/lab/session", lambda body: isinstance(json.loads(body)["active"], bool)),
        ("/api/powers/catalog", lambda body: bool(json.loads(body)["conditions"])),
        ("/api/powers/session", lambda body: isinstance(json.loads(body)["active"], bool)),
        *((path, is_app_shell) for path in (
            "/", "/?view=expedition", "/?view=chronicle", "/?view=grimoire", "/?view=lab", "/?view=powers", "/?view=audiolab",
        )),
    )
    for path, valid in checks:
        with client.open(origin + path, timeout=2) as response:
            if not valid(response.read()):
                raise ValueError(f"resposta inesperada em {path}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, choices=range(1, 65536), metavar="PORT")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--rebuild-frontend", action="store_true")
    target = parser.add_mutually_exclusive_group()
    target.add_argument("--lab", dest="view", action="store_const", const="lab", help="Abre o Laboratório de Variantes.")
    target.add_argument("--powers", dest="view", action="store_const", const="powers", help="Abre o Laboratório de Poderes.")
    target.add_argument("--audiolab", dest="view", action="store_const", const="audiolab", help="Abre o Arcane Audio Lab (Avaliação Sonora).")
    args = parser.parse_args()

    port = args.port or DEFAULT_PORT
    try:
        listener = reserve_port(port)
    except OSError as error:
        if args.port is not None:
            print(f"[ERRO] Porta {port} indisponível ({error}). Use -Port para escolher outra porta.", file=sys.stderr)
            return 1
        print(f"[INFO] Porta {port} indisponível. Tentando a porta {FALLBACK_PORT}.", flush=True)
        port = FALLBACK_PORT
        try:
            listener = reserve_port(port)
        except OSError as fallback_error:
            print(f"[ERRO] Porta {port} indisponível ({fallback_error}). Use -Port para escolher outra porta.", file=sys.stderr)
            return 1

    with listener:
        try:
            build_frontend_if_needed(args.rebuild_frontend)
        except (OSError, subprocess.CalledProcessError) as error:
            print(f"[ERRO] Falha na compilação do frontend ({error}).", file=sys.stderr)
            return 1

        sys.path.insert(0, str(ROOT / "backend"))
        import uvicorn
        from arcane_poker.api.app import app

        origin = f"http://{HOST}:{port}"
        url = f"{origin}/" + (f"?view={args.view}" if args.view else "")
        label = {"powers": "Laboratório de Poderes", "lab": "Laboratório de Variantes", "audiolab": "Arcane Audio Lab"}.get(args.view, "Menu principal")
        server = uvicorn.Server(uvicorn.Config(app, host=HOST, port=port))
        ready, stopped = Event(), Event()

        def publish_when_ready() -> None:
            deadline = monotonic() + READINESS_TIMEOUT
            failure = "backend não começou a responder"
            while not stopped.is_set() and monotonic() < deadline:
                if server.started:
                    try:
                        check_http(origin)
                    except (OSError, URLError, ValueError, KeyError, TypeError) as error:
                        failure = str(error)
                    else:
                        ready.set()
                        print(f"[OK] {label} disponível em {url}", flush=True)
                        if not args.no_browser and not webbrowser.open(url):
                            print(f"[INFO] Abra {url} no navegador.", flush=True)
                        return
                stopped.wait(0.15)
            if not stopped.is_set():
                print(f"[ERRO] {label} não ficou pronto em {url} ({failure}).", file=sys.stderr)
                server.should_exit = True

        verifier = Thread(target=publish_when_ready, daemon=True)
        verifier.start()
        try:
            server.run(sockets=[listener])
        finally:
            stopped.set()
        return 0 if ready.is_set() else 1


if __name__ == "__main__":
    raise SystemExit(main())
