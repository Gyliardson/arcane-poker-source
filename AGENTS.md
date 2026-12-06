# Arcane Poker — Persistent Engineering & Cognitive UX Governance (`AGENTS.md`)

This file is automatically discovered and loaded by coding agents (including Google Antigravity) across conversations in this repository. Every agent operating on Arcane Poker MUST obey these instructions alongside the project's documented architecture and guidelines.

---

## 0. Standing Operational Authorization

This policy applies to the current and future Goals within the scope the owner has approved.

- Proceed autonomously with routine, reversible, low-risk work that directly serves the approved Goal. Standing authorization covers files, branches, commits, and PRs; integrating validated changes into `develop`; CI, tests, builds, and staging deployments; staging services, integrations, and dedicated credentials; authorized browser sessions and tools; technical fixes and implementation decisions; documentation and evidence; and disposable test accounts and synthetic data.
- Request explicit approval when an operation involves a production deploy, rollback, or consequential production change; significant risk to real data; irreversible action; financial cost; a material change to security, permissions, or public exposure that has yet to be approved; a significant scope or product change; or a decision requiring the owner's preference. Honor specific approvals already granted for the same action and scope.
- Validate decisions with evidence, retain a recoverable checkpoint where useful, and keep staging accounts, data, and credentials separate from production. Continue independent work when owner intervention is required, and group non-urgent requests. Apply the repository's engineering and player-facing gates throughout.

## 1. Mandatory Pre-Implementation UX Gate

Before designing, creating, or modifying **ANY** player-facing feature — including UI components, layouts, animations, notifications, temporary messages, callouts, banners, audio cues, tooltips, modals, powers, opponents, mechanics, events, menus, tutorials, or rewards — you **MUST**:

1. **Read [`docs/COGNITIVE_UX_GUIDELINES.md`](docs/COGNITIVE_UX_GUIDELINES.md)** and **[`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md)** in full before writing code.
2. **Evaluate the 8 Mandatory Player-Information Questions** for every piece of information shown to the player:
   1. What does the player need to know?
   2. Why do they need to know it?
   3. When do they need to know it?
   4. Where will their visual attention be at that exact moment?
   5. How much steady legible time do they need to locate, read, and assimilate it?
   6. Is this information already communicated by another region or modality?
   7. Does it need to remain persistently available for future strategic decisions?
   8. How does it behave across `Normal`, `Rápida`, and `Movimento Reduzido` modes (and audio muted)?
3. **Never treat automated tests as a substitute for human perceptual evaluation.** Do not declare a flow "intuitive" or freeze a definitive reading speed solely because unit/E2E checks passed.

---

## 2. Permanent Cognitive UX & Information Architecture Rules

### 2.1 Single Source of Truth per Tabletop Region
Each region owns ONE primary informational responsibility. Never create competing simultaneous text indicators for the same state:

- **Horizontal Priority Divider (`PriorityHorizonRail`)**: sole primary textual source of current priority/turn (`Sua Vez`, `Vez de <Rival>`, `Reação Defensiva`). Must remain visible across `Normal`, `Rápida`, and `Movimento Reduzido` (statically without CSS animation in Reduced Motion).
- **Phase Stepper (`FLOP -> TURN -> RIVER`)**: sole indicator of current phase progression; accompanied only by the quiet phase-order tracker (`Ordem: 1º ... -> 2º ...`) indicating who opened the phase and whether the next normal action closes it.
- **Primary Focal Callout (`.focal-stage-lane` / `SpellCastCallout`)**: single predictable location for the current relevant event sentence in natural Portuguese. Never split callouts unpredictably across competing zones or duplicate them with deck pills or opponent action bubbles.
- **Cards & Deck**: localized spatial effects, persistent tactical badges (`Escudo`, `Âncora`, `Revelada`, `Vista`, `Sob Ameaça`), localized change tags (`Transmutada`, `Reescrita`, `Desorientada`, `Recuperada`, `Bloqueada`, `Prevista`), and private miniature deck predictions (`deck-scry-panel`).
- **HUD**: persistent numeric resources and statuses (Arcana crystals/deltas, Powers `x/2`, `+Foco`, `Silenciado`, `Sua melhor mão atual`, `Descartes` popover).
- **Action Controls & Power Dock**: available actions, costs, flow hints, and explicit unavailability reasons without requiring hover.
- **Chronicle (`Crônica do Duelo`)**: complete synchronized historical log (`log_seq`-filtered, zero future spoilers) for recognition over recall.
- **Codex & On-Demand Rules (`Códice`, `Ver Regras`)**: full mechanical explanations via progressive disclosure.

### 2.2 Strictly Forbidden UX Anti-Patterns
- **Zero Duplicate Priority Labels**: never render simultaneous textual equivalents such as `AGINDO`, `Ação atual: ...`, and multiple `Sua Vez` badges alongside `PriorityHorizonRail`.
- **Zero Internal Implementation Jargon**: never expose developer choreography states to players (e.g., `Transição da Mesa`, `Nova ação`, `Prioridade transferida`, `Mesa` on the priority divider during active turns).
- **Zero Scattered Dwell Constants**: never hardcode arbitrary `setTimeout` durations for temporary player-facing text inside React components.
- **Zero Fade-Time Inflation**: entrance/exit fades and slide animations MUST NOT be counted as full legible reading time.
- **Zero Forced Fast Reading**: critical decisions (reactions, card choices, showdown verdict) remain user-dismissed without timers; timed presentations must remain pauseable/steppable (`P`, `Passo >`, `Espaço`).
- **Zero Accelerated Reading Under Reduced Motion**: `Movimento Reduzido` MUST disable CSS animations (`0` running animations) while keeping readable summaries persistent until the player acts next.

### 2.3 Centralized Reusable Timing Engine
- All temporary textual durations MUST flow through **`frontend/src/config/cognitiveTiming.ts`** (`computeReadingBudget`) and **`frontend/src/utils/tableChoreography.ts`**.
- Separate **permanent principles** (reading budget model, fade exclusion, single-source ownership, visual-kinematics vs reading-time decoupling) from **experimental parameters** (CPS rates, orientation margins, category bounds), which remain adaptable as future playtesting data arrives.
- If a message requires excessive dwell time to read, **simplify the copy or make the strategic state persistent** instead of adding sluggish waits.
- Any new component needing custom timing MUST justify the exception explicitly in code comments and update `docs/COGNITIVE_UX_GUIDELINES.md`.

### 2.4 Permanent Artistic & Diegetic Governance (`Pixel Arcano Clean` + P01.2)
Every player-facing visual or interactive evolution MUST uphold these permanent artistic principles alongside Cognitive UX rules:

- **Cohesive Visual Identity**: keep every component inside the physical dark-wood, emerald-felt, burnished-brass, and parchment language of `Pixel Arcano Clean`. Never ship default flat HTML boxes, generic system modals, or clashing stock widgets alongside crafted tabletop elements.
- **Purposeful Ornament**: every seal, wax crest, diamond constellation, brass notch, rim glow, or atmospheric vignette MUST reflect a meaningful gameplay state (phase, cost discount, focus, imminent unseal, threat, or victory). Zero decorative noise without communicative function.
- **Proportional Motion & Ceremony**: reserve high-ceremony motion (3D flips, wax-seal fracture bloom, phase watermarks, spell impact bursts) for genuinely meaningful moments (`Carta Selada` reveal, phase transitions, spell impacts, showdown); keep routine actions (`Passar`, subtle state tags) brisk and composed.
- **Object-Integrated Communication**: embed tactical feedback directly onto tabletop objects (cards, recessed alcoves, crystal conduit tray, spell plates, deck scry lens) rather than stacking detached floating badges or redundant pills.
- **Clear Hierarchy & Spatial Calm**: protect visual breathing room, single-row non-wrapping status strips, and `<= 2 px` vertical layout stability across `1440x900`, `1366x820`, `1280x720`, and `1024x768`. Elevating craft means reducing box clutter while enriching material depth — never adding particles or glow indiscriminately.
- **Legibility First**: artistic polish MUST NEVER compromise card rank/suit contrast, Arcana cost legibility, `2+3` showdown traceability, explicit unavailability reasons, `Movimento Reduzido` (`0` animations), or centralized reading-time budgets (`cognitiveTiming.ts`).
- **Validate in Live Motion & Human Playtesting**: always inspect live browser flows in motion across phases, speeds, and resolutions. Treat approved references (`PriorityHorizonRail`, active lighting washes, synchronized spell VFX + audio) as quality benchmarks — not rigid formulas — and never equate passing automated checks with final human artistic approval.

### 2.5 Permanent Sound Design Governance (`SOUND_DESIGN_GUIDELINES.md`)
Every audio asset and Web Audio integration MUST obey [`docs/SOUND_DESIGN_GUIDELINES.md`](docs/SOUND_DESIGN_GUIDELINES.md) alongside [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md):

- **Physical vs. Authorial Magical Identity**: use curated foley for physical tabletop objects (cards, wood, parchment, commerce), and prioritize original offline procedural synthesis (Csound 6.18 + Python/SciPy, zero runtime dependency) for phases, priority, powers, rituals, and Guardians. Keep **Arcana (magic)** strictly distinct from **coins/money**.
- **Zero Silent Truncation & Verified Harmony**: never chop active tails via pre-resample `dur_s`, overflowing mix buffers, or short reverb pads; let musical release finish before anti-click fades (`true_peak_dbtp <= -1.0`, `loop_seam_jump < 0.02`). Treat **D Dorian (`B natural`, matching `music_duel.ogg`)** and **D Natural Minor (`Bb`)** as distinct modes; never alter approved music tracks.
- **Preservation, A/B Alternatives & Causal Sync**: preserve explicitly approved assets bit-for-bit via selective rebuild, provide `>= 3` loudness-matched alternatives in **Arcane Audio Lab (`/?view=audiolab`)** for major artistic changes, and drive sounds strictly from `StepEventDTO[]` (`AudioEngine.ts`) without `ui_click` collision, backend delays, audio-only critical cues, or spoilers.
- **Open Licensing Segregation**: use PolyForm Noncommercial 1.0.0 for eligible original code in the canonical repository and new source/compiled distributions; preserve historical MIT grants, per-asset audio terms, offline production tool licenses and verified `CC0-1.0`/`CC-BY-3.0+` packs in [`docs/AUDIO_PROVENANCE_MANIFEST.json`](docs/AUDIO_PROVENANCE_MANIFEST.json) and [`docs/THIRD_PARTY_AUDIO_LICENSES.md`](docs/THIRD_PARTY_AUDIO_LICENSES.md). Keep root [`LICENSE`](LICENSE) byte-identical to the approved PolyForm text and preserve [`NOTICE`](NOTICE). See [`LICENSING.md`](LICENSING.md).

---

## 3. Core Project Invariants (Never Violate Without Explicit Approval)

1. **Single Authoritative Rules Engine**: `backend/arcane_poker/engine/` is the sole source of truth. Preserve `RULES_VERSION` compatibility; never alter rules, costs, RNG, or action economy during UX/visual iterations.
2. **Strict Hidden-Information Isolation**: frontend and RL models consume ONLY viewer-sanitized `AuthorizedPlayerView` and `StepEventDTO[]`. Never expose hidden opponent cards, unseen deck order, or internal seeds.
3. **Zero Backend Presentation Delays**: all animation pacing and reading-time waits live strictly in the frontend playback layer. Never `sleep()` in FastAPI or engine code.
4. **Preserve Art Direction & Offline Autonomy**: keep `Pixel Arcano Clean` (1:1 integer pixel sprites, 9-slice brass frames, offline `@fontsource/*` fonts, local OGG Web Audio assets, zero paid/external runtime APIs).
5. **Zero Emojis / Emotes**: never insert emojis or informal emotes in source code, comments, UI copy, commit messages, or documentation. Use SVG icons/badges, pixel sprites, or plain text tags (`[OK]`, `[INFO]`, `[ERROR]`).
6. **Preserve Local User Data & Checkpoints**: never overwrite or corrupt `data/` saves or PPO checkpoints. Run automated tests against isolated temporary `ARCANE_DATA_DIR` directories.

---

## 4. Definition of Done & Automated Regression Gates

For every new player-facing interface or significant state, provide a proportionate way to reproduce it in development. Prefer a seed and ordinary game actions. Use a disposable fixture when the state is rare, expensive to reach, or important to review repeatedly. Record the functional contract and evidence at the same checkpoint. Keep development controls and data isolated from player profiles.

Before considering any frontend, gameplay presentation, or documentation task complete, verify:

1. **Static UX Governance Checks**: `.\.venv\Scripts\python.exe -m pytest tests/test_cognitive_ux_governance.py` passes (checks `AGENTS.md` size/integrity, guidelines cross-links, forbidden jargon absence, and centralized timing usage).
2. **Full Backend Suite**: `.\.venv\Scripts\python.exe -m pytest tests/` passes with zero failures.
3. **Production Frontend Build**: `cd frontend && npm run build` passes cleanly (`tsc -b && vite build`, zero TypeScript errors).
4. **Playwright E2E & Cognitive UX Regressions**: `cd frontend && npx playwright test` passes across:
   - `e2e/arcane-poker.spec.ts` (core roguelike flow)
   - `e2e/quality-and-powers.spec.ts` (12 powers, 4 resolutions `1440x900` / `1366x820` / `1280x720` / `1024x768`, 1:1 sprites, audio sync)
   - `e2e/cognitive-ux.spec.ts` (single priority source, zero competing callouts, effective legible time & CPS instrumentation via `window.__arcaneCognitiveTelemetry`, pause/step/skip, Reduced Motion persistence, zero spoilers, zero layout shift)
   - `e2e/strategic-lab.spec.ts` (separated variant lab, 4F/5F/Original parity, spellcasting freedom, telemetry, connection recovery)
   - `e2e/artistic-evolution.spec.ts` (consolidated main 5-phase duel, Sealed Card unseal hygiene, Showdown 2+3 recipes, 4 resolutions, Reduced Motion)
   - `e2e/sound-design.spec.ts` (91-asset manifest integrity, 4-channel volume + mute persistence, multi-domain/AI Lab scenes, Reduced Motion & zero UI+SFX collision)
5. **Living Documentation**: update `docs/COGNITIVE_UX_GUIDELINES.md`, `docs/DESIGN_SYSTEM.md`, `docs/SOUND_DESIGN_GUIDELINES.md`, `CHANGELOG.md`, and the 4-language READMEs (`README.md`, `README.pt-BR.md`, `README.ja.md`, `README.es.md`) whenever UX or audio architecture changes. Never weaken tests or guidelines merely to make a build pass.
