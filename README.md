[English](README.md) · [Português (BR)](README.pt-BR.md) · [日本語](README.ja.md) · [Español](README.es.md)

# Arcane Poker

[Play Arcane Poker](https://arcanepoker.pages.dev/), a single-player tactical poker roguelike. Build a grimoire and play a Duel, follow the three-act Chronicles campaign, or explore branching Expeditions. Arcana funds powers and defensive reactions. Each showdown explains which two private and three shared cards decided the hand.

### Screens from the game

Captured in an earlier local build. The Portal shows the development menu.

![Arcane Poker portal](reports/goal07_2b/captures/menu_1366x820.png)

[Showdown and hand comparison](reports/goal07_2b/captures/showdown_1024x768.png)

Play in Brazilian Portuguese, English, or Latin American Spanish. Open **Settings > Language** to change languages, including during a duel. [Localization guide](docs/INTERNATIONALIZATION.md).

## Architecture

The Python rules engine owns the deck, legality and outcomes. FastAPI gives the React client a viewer-specific state and an ordered event stream. Hidden cards, internal seeds and future actions stay on the server. The hosted backend commits progress in PostgreSQL transactions and uses one write owner at a time. The Pages Function checks the request origin and proxies the game API. The local profile runs with JSON saves and no hosted dependencies. [Architecture](docs/ARCHITECTURE.md) · [Rules](docs/RULES_AND_POWERS.md)

The web beta uses heuristic opponents. The local development profile includes masked PPO training on CPU, checkpoints and paired benchmarks that swap seats. [Training and evaluation](docs/TRAINING.md)

## Run locally

Use Python 3.13 and Node.js 24.19.0. Run the commands from the checkout root, then open [http://127.0.0.1:8000](http://127.0.0.1:8000/).

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-runtime.txt
Push-Location frontend
npm ci
npm run build
Pop-Location
.\start-dev.ps1
```

## Tests and release validation

The private development pipeline checks lint, type safety, unit and integration tests with disposable PostgreSQL, local and web builds, Pages Function tests and Playwright. It also scans dependencies and the checkout for known issues and credentials. For a quick local check of the Pages Function after installation, run the following command.

```powershell
Push-Location frontend
npm run check:i18n
node --test tests/*.test.mjs
Pop-Location
```

Playwright covers the battle table, powers, accessibility-related visual behavior, persistence and the web boundary with test data. Keep test data in a temporary directory.

The [source snapshot checks](.github/workflows/source-ci.yml) run on public release snapshots and use disposable test data. The workflow verifies the code and builds with read-only repository access and has no deployment jobs.

## Current limits and credits

The web beta offers guest play and optional Google sign-in. The free hosted API can take time to wake. Desktop is recommended for the duel table. The original code in this source snapshot is [source-available under PolyForm Noncommercial 1.0.0](LICENSE). The [licensing scope](LICENSING.md) preserves earlier MIT grants and third-party terms. [Third-party audio credits](docs/THIRD_PARTY_AUDIO_LICENSES.md). [Sound provenance](docs/AUDIO_PROVENANCE_MANIFEST.json) · [Contribution policy](CONTRIBUTING.md) · [Private vulnerability reporting](SECURITY.md).
