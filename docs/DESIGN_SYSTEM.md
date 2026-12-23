# Arcane Poker — Design System (`Pixel Arcano Clean` v0.5.3)

A build web entrega todas as fontes WOFF e WOFF2 como arquivos da mesma origem, inclusive os subconjuntos pequenos. Isso conserva a tipografia aprovada sob a política `font-src 'self'`. Verificação do Goal 09.1.

This document specifies the visual architecture, original pixel-art asset pipeline, material surfaces, typography, spatial animation choreography, cognitive UX / information architecture integration, local sound design, and layout tokens for **Arcane Poker**.

> **Mandatory UX Companion:** Every visual, textual, or temporal change to Arcane Poker MUST follow [`docs/COGNITIVE_UX_GUIDELINES.md`](COGNITIVE_UX_GUIDELINES.md) and [`AGENTS.md`](../AGENTS.md). Visual polish and animation choreography are co-equal with human reading time, single-source information ownership, and cognitive load hygiene.

---

## 1. Art Direction & Visual Philosophy

**Direction:** `Pixel Arcano Clean` — a physical dark-wood and emerald-felt arcane card table rendered with crisp, palette-unified pixel art, chamfered antique brass metalwork, warm parchment cards, and selective luminous accents that always communicate game state.

### Guiding Rules

- **Materials over flat HTML boxes:** Surfaces use seamless tileable pixel textures (`felt-tile.png`, `wood-tile.png`, `slate-tile.png`, `parchment-tile.png`) combined with 9-slice chamfered metallic frames (`border-image` with `image-rendering: pixelated` and exact 1:1 `border-width === border-image-slice` parity).
- **1:1 integer pixel scale & shared palette:** All **145** sprite assets are generated deterministically from one shared palette (`scripts/generate_pixel_assets.py`), providing dedicated small/medium variants (`16x16`, `24x24`, `32x32`, `42x48`, compact/large cards) instead of fractional CSS downscaling.
- **Zero emojis / zero external runtime APIs:** All icons, emblems, card suits, gems, hearts, laurels, candles, and fonts (`Cinzel`, `Crimson Pro`, `Inter`, `JetBrains Mono` via `@fontsource/*`) are bundled offline inside `frontend/dist/assets/`.
- **Purposeful luminescence:** Glow and motion are reserved for active phase banners, Arcana crystals, valid targeting highlights, active power activations, and winning showdown hands.

---

## 2. Color & Material Tokens (`frontend/src/styles/tokens.css`)

| Role                        | Token                                                             | Hex / Value                                   | Usage                                                 |
| :-------------------------- | :---------------------------------------------------------------- | :-------------------------------------------- | :---------------------------------------------------- |
| Abyss / Wood Surround       | `--bg-abyss` / `--bg-wood`                                        | `#0c0a14` / `#15101e`                         | Outer table room & top bar base                       |
| Baize Felt (Center -> Edge) | `--felt-center` / `--felt-mid` / `--felt-edge`                    | `#164f41` / `#0f3a30` / `#071e19`             | Duel arena surface layered over `felt-tile.png`       |
| Burnished Brass / Gold      | `--gold-spec` / `--gold-bright` / `--gold-primary` / `--gold-dim` | `#fff3c4` / `#f0cf7b` / `#c99f49` / `#836226` | 9-slice frames, headings, primary CTAs, score plaques |
| Card Parchment              | `--card-ivory` / `--card-parchment` / `--card-border`             | `#f7f0df` / `#e9dcbe` / `#bfa77d`             | Playing card faces with 4-corner gold filigree        |
| Card Ink & Crimson          | `--card-ink` / `--card-crimson`                                   | `#1b2230` / `#b82532`                         | Black (`S`, `C`) and red (`H`, `D`) ranks & suits     |
| School: Manipulation        | `--cat-manipulation`                                              | `#f0be59`                                     | Amber-gold frame & medallions                         |
| School: Information         | `--cat-information`                                               | `#5bd6ff`                                     | Sapphire-cyan frame & medallions                      |
| School: Protection          | `--cat-protection`                                                | `#4be3a0`                                     | Emerald-jade frame & medallions                       |
| School: Interference        | `--cat-interference`                                              | `#c77dff`                                     | Royal-amethyst frame & medallions                     |

---

## 3. Typography (Offline Bundled)

| Role                   | Variable         | Font Family                 | Application                                                                 |
| :--------------------- | :--------------- | :-------------------------- | :-------------------------------------------------------------------------- |
| Display / Heraldry     | `--font-display` | `Cinzel` (600, 700, 800)    | Game logo, stage headings, phase banners, scoreboard caps                   |
| Editorial / Card Ranks | `--font-serif`   | `Crimson Pro` (500–800)     | Card ranks (`10`, `A`, `K`, `8`, `2`), power titles, button copy, narrative |
| Compact UI Copy        | `--font-ui`      | `Inter` (400–700)           | Power summaries, rule tooltips, chronicle log entries, badges               |
| Technical / Numeric    | `--font-mono`    | `JetBrains Mono` (500, 700) | Seed identifiers, phase tags (`[FLOP]`, `[TURN]`), tabular readouts         |

---

## 4. Original Asset Library (`frontend/src/assets/pixel/`)

All **145** assets are reproducibly generated by `scripts/generate_pixel_assets.py`, validated by `tests/test_pixel_assets.py`, and typed through `frontend/src/assets/pixelAssets.ts`.

| Folder        | Asset Count | Description                                                                                                                                                                                                                                            |
| :------------ | :---------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `textures/`   |      4      | Seamless tileable opaque PNGs: `felt-tile.png` (`128x128`), `wood-tile.png` (`128x128`), `slate-tile.png` (`128x128`), `parchment-tile.png` (`96x96`)                                                                                                  |
| `frames/`     |     15      | 9-slice chamfered metallic frames with compensated diagonal bevel widths (`frame-table-brass.png`, `frame-panel-gold.png`, `frame-card-face.png`, `frame-plaque-gold.png`, `frame-btn-*`, 4 school power frames + `selected`, pointed `frame-phase-*`) |
| `cards/`      |     28      | `card-face.png`, standard/compact/large backs (`80x112`, `68x96`, `88x124`), deck stacks (`88x124`, `76x108`), suit pips at `32x32`, `24x24`, `12x12`, `10x10`, and royal `J`/`Q`/`K` watermarks (`40x40`, `32x32`)                                    |
| `powers/`     |     54      | Illustrated medallions for all 18 powers in `48x48`, `32x32` (`-md`) and `16x16` (`-sm`) sizes |
| `archetypes/` |     10      | Heraldic brass shields for `sentinela`, `calculista`, `alquimista`, `trapaceiro`, and `boss` at `56x64` and `42x48` (`-sm`)                                                                                                                            |
| `hud/`        |     27      | `brand-crest.png` (`64x64`, `32x32`), faceted Arcana crystals (`22x22`, `14x14`), crimson hearts (`18x16`), boss skull (`22x22`), golden laurels (`16x32`), arcane candle (`36x104`), and shaded UI icons in `24x24` and `16x16` (`-sm`)               |
| `scenes/`     |      7      | `table-sigil.png` (`384x384`), `chronicle-compass.png` (`192x192`), `sanctuary-altar.png` (`560x196` obsidian arch sanctuary), and 4 event choice medallions (`48x48`)                                                                                 |

---

## 5. Screen Composition Architecture

```mermaid
flowchart LR
    subgraph Top["Run Top Bar (46-50px)"]
        Logo["Brand Crest + Ato Plaque + Seed"]
        Track["Encounter Diamond Track + Boss Skull"]
        Meta["Lives Capsule + Rerolls + Codex + Options"]
    end

    subgraph Arena["Duel Felt Arena (9-Slice Brass Frame)"]
        Opp["Opponent Shield + Info | 2 Hole Cards | Laurel Scoreboard"]
        Phase["Phase Track (FLOP -> TURN -> RIVER) + Quiet Order + Playback Controls"]
        Focal["Single Fixed-Height Focal Stage Lane (SpellCastCallout)"]
        Board["Physical Deck Stack + Private Scry | 5 Community Slots | Clickable Discard Well"]
        Horizon["Brass Priority Horizon Rail (Sole Textual Priority Source)"]
        Player["2 Player Hole Cards + Hand Plaque | Arcana Crystals + Pass/Concentrate"]
        Dock["3 School-Framed Arcane Power Cards"]
    end

    subgraph Side["Chronicle Sidebar (276px)"]
        AI["Active AI Policy Indicator"]
        Log["Chronicle Feed with 16x16 Medallions"]
        Rose["Etched Compass Watermark"]
    end

    Top --> Arena
    Top --> Side

    classDef chrome fill:#121728,stroke:#c99f49,color:#f5ebd2;
    classDef surface fill:#0f3a30,stroke:#4be3a0,color:#f5ebd2;
    class Logo,Track,Meta,AI,Log,Rose chrome;
    class Opp,Phase,Focal,Board,Horizon,Player,Dock surface;
```

Each non-combat screen has a dedicated functional composition:

- **Main Menu:** Illuminated green-felt showcase framed in cast brass with fanned playing cards, 4 school medallions, arcane candle, primary Run CTAs, and bottom account ledger.
- **Initial Draft:** Three vertical grimoire tome cards with large 68px medallions, progressive rule disclosure (`Regra Completa` toggle), and carved 3-slot grimoire formation bar.
- **Grimoire Preparation:** Left rival scouting dossier poster paired with an illuminated emerald-felt 3-slot Active Combat Altar visually separated from the Grimoire reserve grid.
- **Rewards:** Laurel-framed victory banner over 3 relic pedestals tagged with pointed heraldic role ribbons (`Sinergia`, `Versatilidade`, `Imprevisível`).
- **Between-Acts Event:** Dedicated pixel-art `sanctuary-altar.png` narrative centerpiece above 3 medallion-illustrated altar paths.
- **Showdown & Run End:** Textured felt board comparison highlighting winning 5 cards while attenuating unused cards; final run chronicle with medallion loadout strip and permanent unlock ledger.
- **Codex & AI Lab:** Compact analytical views sharing identical 9-slice frames, typography, archetype shields, and power medallions.

---

## 6. Cognitive UX, Spatial Choreography, Reading-Time Budget & Local Sound Design (`v0.5.3`)

All visual effects, tabletop illumination, reading-time exposure budgets, and synchronized sound cues are driven deterministically from sanitized backend `StepEventDTO[]` sequences (`GameSessionManager` -> `PlaybackQueue` -> `cognitiveTiming.ts` + `tableChoreography.ts` + `TableVfxLayer.tsx` + `SpellCastCallout.tsx` + `PriorityHorizonRail` + `AudioEngine.ts`):

1. **Single-Source Regional Information Architecture ([`docs/COGNITIVE_UX_GUIDELINES.md`](COGNITIVE_UX_GUIDELINES.md)):**
   - **Canonical Priority Divider (`PriorityHorizonRail`):** anchored strictly on the brass horizontal seam above `.player-zone`, serving as the **sole primary textual source of current priority** across `Normal`, `Rápida`, and `Movimento Reduzido` — eliminating competing `AGINDO`, `Ação atual`, and duplicate `Sua Vez` beacons.
   - **Single Predictable Focal Callout (`.focal-stage-lane` / `SpellCastCallout`):** all player, rival, and board event announcements render in one fixed-height location with concise natural Portuguese sentences (never colliding with `PriorityHorizonRail` or duplicating deck/opponent bubbles).
   - **Centralized Reading-Time Budget (`cognitiveTiming.ts`):** calculates legible duration from text length, semantic complexity, player familiarity, visual competition, gaze shift, and persistence — strictly excluding entrance/exit fades from steady legible reading time, while decoupling physical animation speed (`MotionCssTokens`) from text legibility duration.
   - **Player Pacing Agency (XAG 116):** playback exposes Pause/Resume (`P`), manual step advance (`Passo >` / `→`), and fast-forward (`Espaço` / `Avançar >>`), alongside three permanent reading-pace settings (`Moderada`, `Confortável`, `Deliberada`) in `Configurações -> Ritmo de Leitura`.
2. **Spatial Storytelling & 12-Power VFX (`TableVfxLayer`):**
   - **Active-Region Tabletop Lighting:** GPU-interpolated `.arena-lighting-rig` highlights the active zone without layout snaps, while `TableVfxLayer` measures real tabletop anchors for distinct trajectories and impacts across all 12 powers plus mid-air defensive reaction shields and live crimson threat tethers.
   - **Pre-Showdown Live Table Reveal & Chronicle Synchronization:** the Chronicle sidebar filters entries strictly to `activePlaybackStep.log_seq` (zero future spoilers); before the Showdown Verdict overlay opens, opponent hole cards physically flip face-up in place on the felt.
   - **Calm Consecutive Rival Cadence:** chained rival actions separate via smooth visual closure and a non-verbal crest/horizon pulse without flashing unreadable sub-fixation text or re-firing `turn_opponent.ogg`.
3. **Spectral Top-Deck Preview (`Presságio` / `Oráculo`):** renders private deck predictions as miniature parchment rank-and-suit cards (`deck-scry-mini-card`) anchored at the deck stack for the player, while opponent scries emit only a veiled cyan deck shimmer without exposing secrets or adding redundant deck text pills.
4. **Local Procedural Sound Design (39 Original OGG Assets):** generated reproducibly via `scripts/generate_audio_assets.py` into `frontend/public/audio/` (historical MIT grant for the recordings, 100% offline, verified by `tests/test_audio_assets.py`), preserved intact in `v0.5.3` with persistent Master/SFX/Ambient sliders and 1-click mute.
5. **Speed & Accessibility:** Full support for `Normal`, `Rápida` (`.speed-fast`), and `Movimento Reduzido` (`.speed-reduced` + `prefers-reduced-motion: reduce`). Under `Movimento Reduzido`, 0 CSS animations run while `PriorityHorizonRail` remains statically visible and the concise turn summary stays persistently readable until the player's next action (never accelerating reading).

---

## 7. Responsive Layout Targets

In Strategic Lab P01.1, the existing opponent power tags use their spent appearance only when the individual limit applies. Casting limits are configured and explained in the existing lab panels. Connection recovery uses the existing framed panel and action buttons, with a persistent message and a retry action.

| Resolution | Behavior                                                                                                                                                |
| :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `1440x900` | Full arena + Chronicle sidebar + ambient left candle, zero scroll                                                                                       |
| `1366x820` | Primary desktop target; full duel table + Chronicle + candle visible with zero scroll                                                                   |
| `1280x720` | Compact vertical media scale (`--card-w: 68px`, `46px` topbar); entire duel table including 3-power dock stays inside 720px viewport with zero overflow |
| `1024x768` | Chronicle stacks cleanly below the duel arena; zero horizontal overflow                                                                                 |

---

## 8. Artistic Evolution P01.2 — Diegetic Artifact System & Permanent Artistic Governance

Starting on `experiment/strategic-v060` (P01.2), the approved 5-phase structure (`Despertar -> Revelação -> Convergência -> Ascensão -> Destino`, 3 private cards with 1 **Carta Selada**, 2->6 community cards, exact `2+3` composition, reusable powers) is presented as the clean primary experience (**`Jogar Duelo Arcano`** / `/?view=duel`), while all comparative variant knobs and telemetry remain preserved in the explicitly separated **`Laboratório de Variantes (P01)`** (`/?view=lab`) and the stable `v0.5.3` roguelike campaign remains intact.

### 8.1 Permanent Artistic Governance Principles
1. **Cohesive Physical Identity**: every new control, card state, and modal extends the brass, dark-wood, baize-felt, parchment, and jewel-toned palette of `Pixel Arcano Clean` (legacy pixel sprites stay at 1:1; bespoke geometric SVGs and layered CSS textures extend the craft seamlessly).
2. **Purposeful Ornament**: visual accents always encode tactical state — never decorative clutter.
3. **Proportional Ceremony**: signature moments (Sealed Card unseal, phase advances, spell impacts, Showdown 2+3) receive distinct choreography; routine actions remain calm and crisp.
4. **Object-Integrated Feedback**: state lives on cards, alcoves, crystal sockets, and spell plates rather than detached chip walls.
5. **Visual Hierarchy & Calm Composition**: reduce chip noise while elevating material craft, maintaining `<= 2 px` vertical layout stability and clean 4-resolution fit (`1440x900` to `1024x768`).
6. **Uncompromised Readability**: never trade away legibility, contrast, explicit unavailability explanations, `Movimento Reduzido` (`0` animations), or `cognitiveTiming.ts` reading budgets.
7. **Live Motion & Human Validation**: inspect every flow live in motion across speeds and viewports, recognizing human playtesting as the final arbiter of artistic quality.
8. **Non-Dogmatic Pattern Reuse**: use approved highlights (`PriorityHorizonRail`, lighting washes, spell VFX + audio sync) as craft benchmarks rather than rigid templates.

### 8.2 Diegetic Artifact Components Introduced in P01.2
- **Sealed Card Binding & Unseal Ceremony (`SealedCardOverlay.tsx`, `PlayingCard.tsx`, `TableVfxLayer.tsx`)**:
  - Sealed state renders a dark velvet shroud, crossed gilded amethyst straps, corner clasps, a 3-layer octagonal wax seal with rotating micro-rune halo, and an inset `Selada` crest.
  - One phase before opening (`Revelação`), the seal transitions into an imminent golden-seam anticipation glow (`sealed-imminent`).
  - At `Convergência`, a true 3D flip (`perspective(720px)` + outer `sealedCardLift` so `backface-visibility` never leaks mirrored faces) pairs with a radial wax-fracture SVG burst (`sealed_unseal`), synchronized local audio (`card_reveal_major` + `card_flip` + `focus_gain`), centralized `computeReadingBudget` timing (`enterUnreadableMs: 360`), and a transient `Deslacrada` tag before integrating naturally into the hand (zero permanent `3ª ABERTA` badge). Opponent's 3rd card unseals purely visually into a standard hidden card with zero information leak.
- **Illuminated 5-Phase Astrolabe & Felt Alcoves (`PhaseAstrolabeTrack.tsx`, `GameTable.tsx`)**:
  - Replaces plain phase pills and ASCII `*` markers with bespoke per-phase geometric emblems (including a stateful Convergência Seal Crest), lit/unlit brass conduits, progressive 5-phase tabletop vignettes (`atmo-despertar` through `atmo-destino`), and recessed felt card alcoves with brass corner brackets and clean non-truncated labels.
- **Illuminated Grimoire Spell Plates (`PowerCard.tsx`)**:
  - Replaces 5-chip grey phase stacks in the duel dock with recessed circular medallion sockets, faceted crystal cost sockets (emerald strike-through discount when `+Foco` applies; crimson when unaffordable), school eyebrow with reusable cast echo counter (`x1`, `x2`), and a compact single-row **Phase Constellation** (5 or 3 diamonds + range label only when restricted), cutting arena chip clutter by over 90%.
- **Carved Resources & Reliquaries (`GameTable.tsx`)**:
  - Carved obsidian-and-brass **Arcana Crystal Conduit Tray** (`my-arcana` VFX anchor for `Concentrar`'s sapphire-gold channeling ring), opponent Arcana diamond pips (`opp-arcana` anchor), heraldic Scoreboard victory pips, carved **Discard Reliquary** with golden echo accent when private discards exist, `2+3` formula pip **Hand Evaluation Plaque** with strength tiers, elevated floating **Arcane Scry Lens** (`deck-scry-panel`), and single-row crimson **Defensive Reaction Ribbon**.
- **Arcane Showdown 2+3 Tribunal (`ShowdownVerdictModal.tsx`)**:
  - Outcome-toned modal (`tone-victory`, `tone-defeat`, `tone-tie`), carved match score ribbon, authoritative verdict scroll, explicit `2 Priv. + 3 Mesa` ivory token recipe strips for BOTH duelists, crisp `Fora 2+3` stamps without muddying the losing hand, and dual-owner community board pips (`Você`, `Rival`, `Ambos`).

## 9. Duel progression and Arcana recovery in P02

The carved scoreboard has one socket per win needed and uses the active format. The Arcana Conduit shows the opening split inline with its crystals (`Início 2 +3`) and uses its existing surge on recovery. The rival's recovery gain sits alongside their Arcana pips and the Chronicle keeps the full opening split. These figures remain visible until the player acts and have the same layout with reduced motion or muted audio. The Concentrar button shows the active cost in Foco or the full-capacity state. The existing tribunal presents a drawn duel in its tie palette. P02 information inventory.

## 10. Proposed P03 grimoire and spell states

Reuse the scouting dossier and brass-framed preparation altar for three fixed plates, one adaptable plate and two reserves. The combat dock shows only the four active plates in one row. Identify protective and magical card states on the card or felt alcove, and resource forecasts on the Arcana conduit. Transposição moves physical cards. The tribunal traces the natural faces used to evaluate 2+3. Validate keyboard access, integer sprite scale, four target resolutions and up to 2 px of vertical layout movement before promotion. P03.1 UI contract.

## 11. P03.2A opening powers

Investida uses a brass medallion with two cards and an arrow. Its private decision uses three parchment card buttons, with one for keeping the original. Catalisador uses twin sapphire crystals on a brass mount. Its charges live in the Arcana conduit and the discount uses the existing price crystal. The deck scry, card swap and localized spell cues reuse the causal playback and local audio assets. P03.2A information contract.

## 12. P03.3 four active plates

The strategic preparation uses the inset brass panels for the rival dossier and a six-slot altar. Each slot keeps its medallion and label beside its selection. The strategic dock stretches four plates on one row with six-pixel gaps. The portrait panel keeps its height while the observed-power ledger opens on demand. The tribunal includes a foldout with the two reserves and the adaptation restriction. Grimoire rules and legibility criteria.

The P03.2B medallions use a parchment sacrifice, a sapphire reticle and a fractured interference seal. The Marca marker occupies the lower card edge, leaving space for a simultaneous ward. Dissipação connects the caster to the removed effect. Pacto's credit resolves beside the Arcana crystals. P03.2B information contract.

Transposição uses a brass medallion with two parchment cards and opposing arrows. Its suit selector reuses the framed manual choice dialog. A successful swap uses the board-card motion and a localized tag. Ward choices occupy the reserved reaction ribbon. Transposição information contract.

The P03.4 altar includes suggested formations and phase-priced Investida. The two parchment slots use the established private choice panel. The single-line reaction restriction keeps the four-plate dock aligned at the desktop targets. P03.4 playtest.

## 13. Homologated Showdown Adaptation & Goal 02 Roguelike Journey (`Pixel Arcano Clean`)

- **Always-Visible Recessed Adaptation Panel (`grimoire-adaptation-panel`)**: uses recessed brass-and-felt framing inside `ShowdownVerdictModal` with clear emerald keep state (`.keep.selected`) vs gilded swap state (`.selected`) and 32px pixel-art `PowerSigil` medallions.
- **Geometric Relic & Progression Icons (`ArtifactSigil.tsx`, `ArcaneIcons.tsx`)**: preserves the exact 145 PNG pixel-art inventory (`tests/test_pixel_assets.py`) while delivering 12 distinct geometric inline SVG sigils for passive artifacts plus bespoke SVG icons (`FragmentShardIcon`, `UpgradeStarIcon`, `MerchantScaleIcon`, `WagerSealIcon`).
- **In-Duel Object Integration (`PowerCard.tsx`, `GameTable.tsx`)**: upgraded powers show a compact circular burnished-gold seal (`.power-upgrade-seal`) inline beside the card name, and active artifacts render inside compact `18px` inline `.hud-relic-strip` containers without altering `.powers-dock` geometry or triggering vertical layout shift (`<= 2 px`).
- **Journey Screen Suite (`JourneyTopBar`, `JourneyStarterDraft`, `JourneyPrepScreen`, `JourneyRewardScreen`, `JourneyMerchantScreen`, `JourneyEventScreen`, `JourneyEndScreen`)**: built in matching dark-slate, emerald, and burnished-brass panels supporting `1440x900`, `1366x820`, `1280x720`, and `1024x768` viewports with zero horizontal overflow and zero running animations in Reduced Motion.

## 14. Goal 03 — Cartographic Map, Domain Atmospheres & Consolidated Entry (`Pixel Arcano Clean`)

- **Engraved Domain Cartography (`ArcaneMapCanvas.tsx`, `MapNodeSigil.tsx`, `map.css`)**: extends `Pixel Arcano Clean` with three distinct domain atmospheres sharing the exact 145 PNG pixel-art inventory (`tests/test_pixel_assets.py`) while introducing bespoke engraved SVG medallions (`duel`, `elite`, `boss`, `merchant`, `sanctuary`, `event`, `relic`, `preparation`, `mystery`, `challenge`), directional Bézier ley-line chevrons, and an anchored `PlayerMapTokenSvg` crest:
  - **Ato I — Claustro de Esmeralda (`theme-emerald`)**: baize felt (`felt-tile.png`), gothic cloister arches, and an 8-point compass rose watermark.
  - **Ato II — Observatório de Âmbar (`theme-amber`)**: weathered parchment (`parchment-tile.png`), graduated celestial armillary rings, and amber ley-lines.
  - **Ato III — Abismo de Ametista (`theme-amethyst`)**: dark slate (`slate-tile.png`), fractured seal geometry, and amethyst ley-fissures.
- **Event Chamber & Act Transitions (`JourneyEventScreen.tsx`, `JourneyActCompleteScreen.tsx`)**: framed `EventMotifSigil` centerpieces paired with structured `Benefício` / `Contrapartida` panels; celebratory Guardian victory chambers offering seamless multi-act continuation or honored voluntary conclusion.
- **Consolidated Product Menu (`MainMenu.tsx`, `DevArchiveModal.tsx`)**: presents `Expedições`, `Crônicas · A Primeira Travessia`, and `Duelo Independente` alongside 3 utility actions (`Códice`, `Configurações`, `Arquivo & Dev`), preserving Classic Campaign and all experimental laboratories inside `DevArchiveModal`.

## 15. Goal 04 — Guardiões e A Primeira Travessia

O losango incrustado no brasão herda o metal do domínio e muda de preenchimento quando a habilidade é usada. O painel sob demanda sai do fluxo da mesa e reaproveita a moldura de latão. A ativação usa a luz do conduto de Arcana e a faixa focal estabelecida. O mapa e o preparo usam a mesma composição de dossiê para especializações e contrajogo. Os capítulos de Crônicas reusam as molduras e os motivos cartográficos de cada domínio. [Contrato cognitivo](COGNITIVE_UX_GUIDELINES.md#16-goal-04--preparação-habilidades-de-guardião-e-continuidade).

## 16. Goal 05 — Mercador da Jornada

Quando a renovação repetiria as ofertas, a faixa de ações do painel do Mercador usa a tipografia de apoio em contraste pleno para explicar a indisponibilidade no lugar do botão. A ação de seguir viagem mantém sua moldura de latão. [Contrato cognitivo](COGNITIVE_UX_GUIDELINES.md#17-goal-05--renovação-de-estoque).

## 17. Goal 06 & Goal 06.1 — Original Sound Design & Acoustic Quality (`Pixel Arcano Clean` x Domínios do Véu)

The visual aesthetic of `Pixel Arcano Clean` extends into a dual-pillar acoustic architecture separating **physical tabletop materiality** (curated `CC0-1.0`/`CC-BY-3.0` foley for cardstock, hardwood, leather, stone, hearth, and commerce) from **authorial magical synthesis** (offline Csound 6.18 modal resonators, FM harmonics, physical plucks, and full-tail `reverbsc` orchestrated via Python/SciPy with zero runtime dependency and zero silent truncation). Duel phases (`Revelação`, `Convergência`, `Ascensão`, `Destino`/`River`, `Turn`), priority cues (`turn_yours`, `turn_opponent`), the unified two-part `Pacto Arcano` + `pact_recovery` ritual motif, and `guardian_sacrificio` (all coin-free) are tuned strictly in **D Dorian (`D, E, F, G, A, B natural, C`)** matching the measured acoustics of `music_duel.ogg`, while preserving all explicitly approved Goal 06 assets (`ambient_*`, `music_*`, `focus_gain`, `sealed_unseal`, `power_escudo_arcano`) bit-for-bit. Loudness-matched A/B evaluation across three artistic directions (`Ritualística`, `Cristalina`, `Atmosférica`) lives inside the internal **Arcane Audio Lab (`/?view=audiolab`)**. Permanent audio rules live in [Sound Design Guidelines](SOUND_DESIGN_GUIDELINES.md) and segregated licensing lives in [Third-Party Audio Licenses](THIRD_PARTY_AUDIO_LICENSES.md).

---

## Goal 07 — Commercial Artistic Cohesion & Visual Polish

Goal 07 consolidates the `Pixel Arcano Clean` artistic library, tabletop spatial telemetry, and non-duel workbench/ceremony screens to a unified commercial standard without altering rules, economy, AI policies, or backend contracts:

1. **Unified 18-Power Pixel Library (`scripts/generate_pixel_assets.py`)**: All six strategic powers (`investida_arcana`, `pacto_arcano`, `transposicao_arcana`, `catalisador`, `marca_do_destino`, `dissipacao`) share obsidian-inset bevel depth, specular rim highlights, strict interior margin discipline, and bespoke `16x16` mini-grid sprites matching the strongest classic medallions alongside refined classic details (`desorientar`, `silencio`, `escolha_arcana` 16x16, `hud/icon-swords-sm.png`).
2. **SVG Relics & Cartographic Medallions (`ArtifactSigil.tsx`, `MapNodeSigil.tsx`)**: All 12 passive artifact sigils sit within unified obsidian-and-brass octagonal/circular plates, and all 10 map node medallions (`PlayerMapTokenSvg` and `EventMotifSigil` included) feature multi-layer engravings and inner specular trim.
3. **Tabletop Causal VFX & Z-Index Hygiene (`TableVfxLayer.tsx`, `tableChoreography.ts`, `cards.css`, `screens.css`)**:
   - Bespoke inline SVG crest glyphs for all 18 powers and Guardian signatures replace fallback diamonds; `catalisador` routes cleanly to `*-arcana`, `pacto_arcano` secondary origin traces to `discard`, and hostile measured threats render a midpoint directional chevron.
   - Mid-flip 3D community cards never intersect active prompts (`.phase-header-band` z-index `25`, `.reaction-banner`/`.targeting-banner` z-index `26`, `.opponent-zone:has(.guardian-insignia[open])` z-index `30`).
   - Empty community card alcoves (`.alcove-label`) use crisp UI sans-serif tracking without ellipsis truncation at `1280x720` and `1024x768`.
4. **Grimoire Workbench & Shared Chrome (`GrimoireSetup.tsx`, `SettingsModal.tsx`, `DevArchiveModal.tsx`, `base.css`)**: Eliminates browser `<dialog>` white corner bleed (`dialog.modal-card`), removes `<fieldset>` line cuts, pairs the Rival dossier with `ArchetypeEmblem` and `PowerSigil` scouting chips, upgrades all 6 slots into recessed school-coded plaques, standardizes custom brass `.audio-slider` controls, and unifies diagnostic links as chamfered `.btn-secondary` plates.
5. **Localization, Risk Semantics & Ceremony Tiers (`arcaneText.ts`, `Journey*Screen.tsx`, `ShowdownVerdictModal.tsx`)**: `localizeArcaneLabel` normalizes backend labels cleanly in Portuguese; Merchant badges wrap cleanly without card overflow; Starting Core cards surface Arcana costs; Event tiles encode risk polarity (`danger`/`cost`/`mystery`/`safe`); Showdown differentiates hand vs final-match verdicts while fitting `1280x720` and `1024x768` cleanly without inner scrolling.

---

## Goal 07.1 — Full Product Experience Overhaul, Macro UI Redesign & Cohesion Pass

Goal 07.1 bridges the craft gap between the Duel Table and the surrounding product experience (`frontend/src/styles/overhaul.css` + structural component redesigns) without modifying rules, balance, economy, AI policies, or save compatibility:

1. **Unified Tabletop Sanctuary Atmosphere**: Replaces the flat dark-purple meta-game void with dark-wood and domain-reactive emerald/amber/amethyst baize-felt sanctuary chambers (`.sanctuary-chamber-shell`), subtle staggered entrances (`anim-stagger-1..6`), tactile hover elevation, and strict `0` running CSS animations under `Movimento Reduzido`.
2. **Main Menu Portal Overhaul (`MainMenu.tsx`)**: Full-viewport brass-framed sanctuary layout with top utility ribbon (strictly 3 utility actions), asymmetric hero stage featuring 3 expressive Mode Portals (`Expedições`, `Crônicas · A Primeira Travessia`, `Duelo Independente`), interactive candlelit circular card-fan diorama with 4 school seals and mode-reactive ambient lighting, and an engraved bottom campaign ledger fitting `1440x900` through `1024x768` with zero vertical overflow.
3. **Cartographic Map & Architectural 3+1+2 Grimoire Workbenches (`ArcaneMapCanvas.tsx`, `JourneyMapScreen.tsx`, `JourneyPrepScreen.tsx`, `GrimoireSetup.tsx`, `JourneyStarterDraft.tsx`)**: Adds etched Roman layer milestones (`ATO · I..IV · GUARDIÃO`), hover/selection route ley-lighting, visual threat pip meters, a 4-step diamond draft track with a 6-slot Grimoire formation dock, clean non-duplicated `PowerCard` phase badges, and an explicit visual split between **Active Combat Slots (`3 Fixos + 1 Adaptável` on emerald felt)** and **Reserve Bank (`2 Reservas`)** across Journey Prep, Map Drawer, and Independent Grimoire Setup.
4. **Blocking Component Redesigns (`GameTable.tsx`, `ShowdownVerdictModal.tsx`)**:
   - **`Poderes observados` Rival Scouting Ledger**: Fixes stacking context (`.opponent-zone:has(.opponent-power-history[open]) { z-index: 38 }`) so `DESPERTAR` never overlaps the popover; upgrades into a structured `DOSSIÊ OBSERVADO` panel with `X/6` trigger counter, school-coded rows, untruncated power names, right-aligned temporal chips, and unknown-slot footer.
   - **Structured Showdown Verdict Breakdown**: Replaces the cramped prose banner-paragraph with a scannable `REGRA 2+3` seal, direct `VOCÊ vs RIVAL` hand & private-card comparison chips, dedicated `MOTIVO`/`DESEMPATE` line, and on-demand `Regra` disclosure while fitting cleanly without inner scroll across desktop viewports.
5. **Progression Chambers & Localization (`JourneyRewardScreen`, `JourneyEventScreen`, `JourneyMerchantScreen`, `JourneyActCompleteScreen`, `JourneyEndScreen`, `SettingsModal`, `arcaneText.ts`)**: Upgrades Rewards, Events, 4-column balanced Merchant bazaar, and laurel-framed Act Complete/End chambers with KPI strips, live golden-filled audio sliders, and localized starting core labels (`Núcleo da Balança`).

---

## Goal 07.2B — Consolidated Official Direction: Portal do Véu + Duel Table

Following human artistic approval of Proposal B (*Portal do Véu*) in Goal 07.2A, Arcane Poker establishes two official visual quality references across the product:

1. **Portal do Véu (`MainMenu.tsx`, `PortalGateArt.tsx`, `portalMenu.css`)**: Official full-viewport main menu featuring three carved Gothic archways with animated interior worlds, parting translucent veils, cathedral vault ribs, wet obsidian floor light spills, pointer parallax, keyboard clarity, and `0` CSS animations under `Movimento Reduzido`. Historical menu (`LegacyMainMenu.tsx`, with its horizontal left-anchoring root cause fixed) and experimental proposals A/C remain preserved inside the Dev Archive (`/?view=menulab`).
2. **Duel Table (`GameTable.tsx`)**: Preserved emerald-felt, burnished-brass, and tactile-card combat benchmark.

### Consolidation, Iconography & Hardening Highlights
- **Sanctuary Modal Language (`consolidation.css`, `SettingsModal.tsx`, `CodexModal.tsx`, `DevArchiveModal.tsx`)**: Unifies Settings, Codex, and Dev Archive under obsidian-and-brass sanctuary panels with hairline section dividers, live auto-save feedback, full **18-power Codex catalog** (resolving the legacy 12-vs-18 mismatch), progressive disclosure for advanced rules, `Escape` dismissal, and `user-select: none` on controls.
- **Upgraded P03 Strategic Power Medallions (`scripts/generate_pixel_assets.py`)**: Elevates all 6 P03 medallions (`investida_arcana`, `catalisador`, `pacto_arcano`, `marca_do_destino`, `dissipacao`, `transposicao_arcana`) across `48x48`, `32x32`, and centered `16x16` pixel sprites with unmistakable silhouettes (eliminating confusion between `Marca do Destino`/`Oráculo` and `Dissipação`/`Silêncio`).
- **Rival Dossier Clarity (`JourneyRivalSpecialty.tsx`)**: Labels upgrades, Guardian abilities, and counterplay explicitly with compact inline tags (`Aprimoramento`, `Guardião`, `Contrajogo`).
- **Resolved Layout & Flakiness Defects**: Eliminates `1024x768` Showdown vertical overflow (previously `230px`), `1366x820` Merchant vertical overflow (previously `16px`), Observed Powers stacking overlap, and intermittent `sound-design.spec.ts` Test 4 race condition.

## Goal 07.3 — Rival HUD composition

The rival HUD fits status groups and the native-size relic sigils inside the identity column. Whole indicators flow onto another line when space runs out. Guardian rules and observed powers share the same disclosure region below the phase band. The crest art can animate independently of its Guardian button, and switching disclosures leaves the phase geometry intact. In the single-column table, the player's cards and controls can stack, and the status groups can wrap. Browser evidence.

## Goal 08 — Perfil isolado e recuperação

O Portal do Véu mantém os três portais de jogo. `Arquivo & Dev` e a política de diagnóstico dos rivais ficam no perfil local. O mapa no perfil isolado usa os mesmos marcos cartográficos e mantém os valores de sorteio no servidor. O painel existente de conexão usa a moldura e os botões do jogo para retomar a jornada ou o duelo. [Contrato cognitivo](COGNITIVE_UX_GUIDELINES.md#20-goal-08--retomada-após-falha-de-comunicação).

## Goal 09 — Portal web

Conta usa a placa utilitária do Portal e a moldura de latão das superfícies manuais. A primeira conexão e a tentativa seguinte usam o painel existente. A identificação discreta da beta fica na inscrição do rodapé. A página Sobre reúne a recomendação de jogar em computador, a privacidade e os créditos com o brasão e a paleta de madeira e feltro. A prévia social usa a fotografia oficial do Portal. [Contrato cognitivo](COGNITIVE_UX_GUIDELINES.md#21-goal-09--entrada-web-e-conta).

## Goal 09.2 — Encaixe dos textos localizados

Configurações usa a moldura existente e indica a preferência no seletor com nomes dos idiomas na própria língua. Em largura reduzida, os nomes de fases, as cartas comunitárias e os controles podem ocupar linhas adicionais. O dock pode empilhar as placas para manter custos e motivos de indisponibilidade legíveis. Os quatro alvos desktop mantêm a mesa com o dock de combate em uma linha. [Manutenção e pseudolocalização](INTERNATIONALIZATION.md).

Automático é uma opção textual no mesmo seletor compacto. A marca de escolha pertence à preferência e o aviso de catálogo, quando necessário, fica na seção Idioma. Contrato e gate.

Feedback usa o Altar da Mensagem, com coroa gótica reativa, trilho de categorias em latão, área de escrita em obsidiana e recibo selado. A verificação nasce no formulário após a ação do jogador e usa o tamanho compacto também a 320 px. Gate WB-03.

## Goal 09.3 B.1 — Acesso funcional às âncoras

Em larguras móveis, as utilidades quebram linha e os mesmos arcos do Portal passam para um percurso vertical rolável. O enquadramento desktop conserva os três arcos lado a lado. No mapa, as legendas ajustam posição e largura dentro do canvas e preservam as coordenadas dos medalhões. As regras dos poderes equipados usam a moldura existente e uma grade rolável que mantém a arena nas suas dimensões. As sobreposições preservam materiais e fundos, com foco contido pelo diálogo nativo. Comparação e regressões.

## Goal 09.3 C.1 e C.2 — Harmonia Visual e Gramática de 7 Materiais

Com base na direção artística aprovada na Fase B.3, as interfaces intermediárias são unificadas por uma gramática de **7 famílias materiais** (`frontend/src/styles/tokens.css`, `frontend/src/styles/visualHarmony.css`) sem uniformidade monocromática e preservando integralmente as duas âncoras (**Portal do Véu** e **Mesa de Combate**):

1. **Madeira Nogueira (`--vh-wood-*`, `.vh-mat-wood`)**: moldura externa de bancadas, Empório, Mesa do Espólio e Arquivo.
2. **Feltro Esmeralda (`--felt-*`, `.vh-mat-felt`)**: superfícies táticas de formação do grimório (`GrimoireSetup`, `JourneyPrepScreen`, gaveta do mapa, balcão de poderes do Mercador e sumário de formação).
3. **Pergaminho e Marfim (`--vh-parchment-*`, `.vh-mat-parchment`)**: dossiês de rival, decretos selados do Arquivo, livro-razão de serviços do Empório, vale de provisões das Recompensas e crônica de recordes/travessia com tinta escura de alto contraste.
4. **Pedra Basalto (`.vh-mat-stone`)**: câmaras minerais de Altar e crônica sóbria de Derrota.
5. **Veludo Carmesim (`.vh-mat-velvet`)**: relicários de artefatos no Empório e na Mesa do Espólio, além da família de eventos Fenda do Véu.
6. **Lareira e Capela (`.vh-mat-hearth`)**: ambiente acolhedor de Santuários com contraste direto entre escolhas seguras em jade e riscos em carmesim.
7. **Câmara Monumental (`.vh-mat-trophy`)**: Conclusão de Ato com Arco do Selo Partido (`ActSealArchArt`) revelando a iluminação do próximo domínio (`emerald` -> `amber` -> `amethyst`) e Vitória da jornada.

A cenografia arquitetônica (`frontend/src/components/journey/ChamberScenography.tsx`) eleva a ilustração SVG das câmaras ao padrão de molduras góticas, profundidade luminosa e isolamento de IDs do `PortalGateArt`, mantendo `0` animações CSS em execução em Movimento Reduzido e `0` strings fixas fora dos catálogos `pt-BR`, `en` e `es-419`. Ações destrutivas (`WebAccountModal`, `JourneyRestartDialog`) adotam semântica carmesim (`.vh-btn-crimson`), enquanto carregamentos e recuperação de conexão (`ConnectionErrorPanel`, `App.tsx`) usam o painel de umbral do Véu com sprite `candleArcane` em escala inteira. Relatório completo da Fase C.

A C.3 mantém os materiais e as superfícies compartilhadas em `visualHarmony.css`. `journeyHarmony.css` acompanha a importação de `JourneyScreen`, com as câmaras, o mapa e suas regras responsivas. O seletor do Grimório usa o contrato de modalidade da B.1. Revisão C.3.

## Goal 09.3 C.4 — Regra do Showdown e comparação de poderes

A explicação de 2+3 se expande dentro da faixa de veredito, no fluxo rolável do Showdown. O botão Regra permanece ao lado do motivo. A faixa mantém a moldura recortada e o diálogo conserva a composição das mãos e do tabuleiro. A caixa do texto cresce de acordo com a tradução e a largura disponível.

Na escolha inicial de poderes das jornadas, as placas da mesma fileira compartilham trilhas de altura intrínseca para etiqueta de oferta, título e custo, atributos, resumo e regra completa. A placa de maior conteúdo define a altura da fileira. Na coluna única, cada placa ocupa a própria altura. A regra permanece visível e quebra linha quando necessário. O ajuste pertence à grade de ofertas do draft em `journeyHarmony.css`. Na faixa do grimório inicial, nomes longos quebram linha e os medalhões conservam a escala nativa.

## Goal 09.3 C.4.3 — Refinamento Artístico Integral

A Fase C.4.3 estende a gramática de 7 materiais (`visualHarmony.css` para o shell compartilhado e `journeyHarmony.css` carregado sob demanda com `JourneyScreen`) a todas as superfícies primárias fora das duas âncoras preservadas (**Portal do Véu** e **Mesa de Combate**):

- **Utilidades e Foco Arcano Integrado (`PT-01`)**: `SettingsModal` e `CodexModal` operam em câmaras de nogueira e latão com `.vh-brass-clasp`, espaçamento interno regular (`11px 18px`), bandeja rebaixada de faders e foco integrado em ouro polido sobre `[data-dialog-focus]` (sem retângulo branco nativo de largura total).
- **Altar de Início (`PT-04` e `PT-06`)**: Tomos de Núcleo combinam brasão em pergaminho marfim alinhado horizontalmente com corpo em feltro esmeralda; ofertas do Draft Inicial emolduram as regras completas em cartões de pergaminho mantendo integralmente as 5 trilhas `subgrid` da C.4.2.
- **Mesa Cartográfica por Domínio (`PT-05`)**: `JourneyMapScreen` unifica cabeçalho, canvas ampliado e Dossiê de Campo em Pergaminho Marfim sobre uma mesa de nogueira iluminada pelo domínio ativo (`emerald`, `amber`, `amethyst`), com placa de reconhecimento rival em nogueira/obsidiana, CTA sem lacunas vazias e faixa `Grimório 3+1+2` em feltro esmeralda.
- **Pré-Combate e Câmaras Secundárias (`PT-08`)**: `JourneyPrepScreen` equilibra a altura do dossiê e da bancada de feltro (`align-items: stretch`), converte etiquetas `.jrs-tag` (`APRIMORAMENTO`, `GUARDIÃO`, `CONTRAJOGO`) para selos escuros de contraste AAA sobre pergaminho e esculpe encaixes circulares para relíquias; o Mercador enxuto (`C3-06`) alinha colunas pelo topo sem vazios esticados; a Fenda do Véu ganha colunatas góticas partidas e fragmentos facetados; Vitória e Derrota alinham cartões gêmeos e louros cerimoniais. Relatório e matriz C.4.3.

## Goal 09.3 — Controles funcionais e continuidade

Idioma, sugestões e escolhas de poder usam o painel de medalhões existente como referência de modalidade. Rival mantém brasões diretos. Códice e Configurações usam uma moldura estacionária em torno da área rolável. A escolha inicial da C.4.3 conserva a extensão de conteúdo e as trilhas intrínsecas.

O Showdown aproxima as duas composições e dá prioridade ao fator decisivo. Regra permanece na superfície recortada em fluxo. O dourado sinaliza as cartas decisivas indicadas pelo motor. A troca de poderes conserva a peça visível e anima apenas os medalhões nas novas posições. Movimento Reduzido apresenta o estado final imediatamente.

A versão de 48 px define a identidade de cada sigilo. Para 32 px o gerador aplica o mesmo desenho na grade de destino. Em 16 px usa variantes pixeladas próprias com contorno e contraste na escala nativa. A comparação de Transposição Arcana motivou um ajuste apenas na variante de 16 px. Evidência e integração.

## Goal 09.3 C.4.4 — Composição Espacial Adaptativa e Acabamento Final

A rodada final do Goal 09.3 estabelece princípios permanentes de composição adaptativa, cartografia arquitetônica, equilíbrio cromático e acabamento iconográfico reutilizáveis em futuras interfaces:

- **Gramática Espacial Adaptativa (`PT-19` e `PT-15`)**: `tokens.css` e `journeyHarmony.css` definem duas larguras de medida de palco — `--vh-stage-focused` (`1340px / 1440px / 1520px`) e `--vh-stage-wide` (`1480px / 1620px / 1740px`) — que acompanham viewports amplos e ultrawide (`2560x1080` e `3440x1440`) sem esticar cards nem inflar controles. Em `>= 960px`, a barra superior (`.journey-root > .journey-topbar`) alinha suas extremidades à medida `--vh-stage-wide` via flex `space-between`, preservando a quebra responsiva em coluna única no mobile (`390px`). Câmaras e painéis de umbral (`.journey-stage-screen`, `.vh-map-table`, `.vh-threshold-screen`) adotam enquadramento óptico em torno de ~46% do eixo vertical (`justify-content: safe center` com contrapeso inferior proporcional), revertendo ao alinhamento superior em telas baixas (`<= 760px` de altura) ou estreitas (`<= 1120px`).
- **Cartografia Estrutural por Domínio (`PT-17`, `PT-18` e `PT-27`)**: cada Ato possui linguagem arquitetônica própria no canvas SVG (`ArcaneMapCanvas.tsx`) — arcadas góticas e rosa dos ventos no Ato I, astrolábio graduado e órbitas inclinadas no Ato II, fendas cristalinas e monólitos flutuantes no Ato III — combinada a linhas ley de duplo traço, faíscas de exploração (`.map-edge-spark`) e retícula dourada (`.map-node-reticle`) que zeram ou estabilizam sob `Movimento Reduzido`. O Dossiê Lateral em pergaminho usa largura fluida (`clamp(358px, 26vw, 412px)`), caixa de nota para câmaras enxutas, seção rotulada de poderes do rival e separador visual `4+2` na faixa de Grimório.
- **Vitrine Adaptativa do Mercador (`PT-21`)**: `JourneyMerchantScreen` reorganiza automaticamente Poderes (Feltro Esmeralda) e Relíquias (Veludo Carmesim) em prateleiras horizontais empilhadas ao lado do Livro-Razão em Pergaminho (`layout-split`) — ou expande o Livro-Razão em grade horizontal (`layout-single`) quando apenas serviços estão disponíveis — preservando paridade de altura sem espaço morto.
- **Luminância Unificada na Mesa do Espólio (`PT-23`)**: os quatro arquétipos de Recompensas e Relicário compartilham a mesma família escura nogueira-obsidiana com lavagens de acento distintas e pedestal em pergaminho marfim exclusivo para Provisões, eliminando viés visual causado por cartões brancos dominantes.
- **Cenografia de Travessia, Formações Estruturadas e Glifos de Navegação (`PT-29`)**: `ActSealArchArt` representa de forma inequívoca o portal gótico aberto para o horizonte do próximo domínio com o medalhão circular do Guardião partido ao meio; a Conclusão de Ato organiza poderes em rack `3+1+2` com encaixes de relíquias; as Telas Finais apresentam evolução Inicial vs. Final lado a lado com linhas sincronizadas; `FragmentShardIcon` herda `currentColor` (dourado em superfícies escuras e bronze antigo `#7c5210` em pergaminho); e `PlayIcon` / `ChevronsRightIcon` usam glifos arcanos de navegação sem alterar a iconografia de poderes. Relatório final e handoff C.4.4.

## Goal 09.3 — Refinamento Artístico Pós-Homologação (`HF-01` a `HF-12`)

A rodada pós-homologação consolida os acabamentos transversais de superfície, alinhamento estrutural e linguagem de botões nas câmaras da jornada e seletores temáticos sem alterar regras nem âncoras preservadas:

- **Família `ChoicePicker` / `ChoiceDialog` Contextual (`HF-01`, `HF-02`)**: seletores modais adotam variantes proporcionais ao conteúdo (`compact` em `27.5rem` com selos de idioma `PT`/`EN`/`ES` e marca de verificação gravada; `cards` em `47rem` com grade em duas colunas, custo médio real de Arcana e prévia miniatura `4+2` de sigilos; `medallions` em `50rem`), resolvendo o esticamento horizontal indevido herdado de `.vh-medallion-picker-sheet`.
- **Unidade de Placa do Grimório e Preparo para Arraste Total (`HF-03`, `HF-06`)**: `.grimoire-slot-card` e `.journey-slot-card` eliminam a caixa interna esbranquiçada e borda dupla de hover, apresentando placa única com poço circular rebaixado (`.vh-plate-sigil-well` / `.jsc-sigil-well`), marca sutil de empunhadura (`.vh-card-grip-mark`) e estados de arraste/destino promovidos ao card inteiro via `:has(...)`, mantendo intocada a autoridade funcional de `useGrimoireArrangement.ts` para a próxima etapa do Codex.
- **Alinhamento Estrutural Exato (`HF-04`, `HF-07`, `HF-08`, `HF-09`, `HF-12`)**: Mapa + Dossiê Lateral (`.map-workspace-grid`), Mercador (`.vh-merch-showcase-col` vs. `.vh-merch-zone-services`) e Telas Finais (`.vh-ceremony-material-split` em `50/50`) operam com `0 px` de desvio entre extremidades; Eventos e Santuários travam as 5 faixas dos cartões irmãos via CSS `subgrid` (`0 px` em título, descrição, caixa de contrapartida e altura) em `pt-BR`, `en` e `es-419`.
- **Família Unificada de Botões Metálicos e Selos Arcanos de Risco (`HF-07`, `HF-08`, `HF-09`)**: `.btn.vh-btn-emerald` e `.btn.vh-btn-crimson` compartilham a mesma geometria chanfrada em 8 pontos, duplo chanfro metálico, tipografia serifada e sombra de contato em pergaminho de `.btn-primary`; `ChoiceRiskSeal` substitui bolinhas coloridas por selos octogonais gravados (`safe`, `cost`, `danger`, `mystery`).
- **Umbral Contextual e Página de Grimório de Viagem (`HF-05`, `HF-11`)**: a recuperação de conexão na Jornada remove a barra superior órfã redundante mantendo todas as ações de retomada e saída; a conclusão de ato transforma o painel direito em Página de Grimório de Viagem com `DomainWatermarkCrest`, lei real do próximo domínio e colunas de ganho/vitalidade sem dados inventados.
- **Propostas Isoladas de Showdown (`HF-10`)**: três propostas totalmente renderizadas (`Proposta A — Horizontal`, `Proposta B — Vertical` e `Proposta C — Livre`) residem exclusivamente sob `frontend/qa/showdown/` (`0 bytes` no bundle de produção) para decisão do proprietário antes de qualquer substituição do `ShowdownVerdictModal.tsx`. Relatório pós-homologação.

## Goal 09.3 — Consolidação funcional pós-homologação

A placa do Grimório inteira recebe o gesto do mouse nas três superfícies de formação. Uma cópia visual da peça segue o ponteiro e os estados de origem e destino pertencem à placa. A troca usa o movimento de sigilos previsto para o arranjo confirmado.

O Showdown incorpora a Proposta C com rival em cima, mesa ao centro e jogador abaixo. O pergaminho e a adaptação dividem a ala direita de nogueira. Os marcadores de cada combinação pertencem ao tabuleiro e acompanham o seletor de foco. Nas larguras compactas as duas alas empilham.

Na conclusão de ato, os centros dos botões seguem os centros das colunas do feltro e do pergaminho. A ação dourada mantém a ênfase e o corte compacto preserva as ações no fluxo. Relatório e evidências.

## Goal 09.3 — HF-13 / HF-13.1: Convergência da Família de Botões Semânticos e Espaçamento dos Cards de Escolha

A micro-rodada HF-13 + HF-13.1 deriva `.btn.vh-btn-emerald` e `.btn.vh-btn-crimson` (além do alias legado `.btn.btn-danger`) diretamente da **matriz estrutural e artística de `.btn-primary`** (preservado intacto como referência dourada, mantendo inalterado o inventário de 145 PNGs em `frontend/src/assets/pixel/`):

- **Mesma Matriz 9-Slice 48x48 (`scripts/generate_semantic_button_frames.py` -> `frontend/src/assets/frames/frame-btn-{emerald,crimson}{,-hover}.png`)**: reaproveita diretamente `make_chamfered_frame(size=48, chamfer=4, double_bevel=False)` de `scripts/generate_pixel_assets.py` com `border: 7px solid transparent` e `border-image: url(...) 7 fill / 7px / 0px stretch`, garantindo quinas chanfradas em 45 graus idênticas às do dourado, mesma espessura de bisel, sulco interno gravado, filete interno translúcido (`alpha=190/225`), pinos especulares de quina e gradiente acetinado sem ornamentos laterais dissonantes, com paridade exata de altura e tipografia (`33 px` em `.btn-sm`, `39 px` padrão, `44 px` em `.btn-lg`, `Crimson Pro 700`).
- **Diferenciação Cromática Controlada (`visualHarmony.css`)**:
  - **Esmeralda (`.vh-btn-emerald`)**: paleta jade e prata verdigris (`#278562 -> #134a36`, destaque `#c6fae2`, contorno `#051912`), sombra de contato quente sobre pergaminho (`.vh-mat-parchment`) e foco de teclado de alto contraste.
  - **Carmesim (`.vh-btn-crimson`, `.btn-danger`)**: paleta rubi e granada polida (`#a62b3f -> #5e1322`, destaque `#ffd4d0`, contorno `#1c050a`), integrada às câmaras escuras, diálogos destrutivos e pergaminho.
- **Respiro Interno em Eventos e Santuários (`journeyHarmony.css`)**: remove a sobrescrita `gap: 0` no `subgrid` dos cards de escolha (restaurando `row-gap: 8px`) e aplica `padding-top: 8px` em `.etc-foot`, ampliando a separação entre `.event-tradeoff-ledger` e o CTA inferior de `0 px` para `16 px` nas grades de 3 colunas (`15 px` no Arquivo em pergaminho), preservando `0 px` de desvio horizontal entre títulos, descrições, blocos de benefício/contrapartida e botões em `pt-BR`, `en` e `es-419`.
- **Estúdio Isolado em QA Lab (`frontend/qa/buttons/`)**: permite inspeção lado a lado de Dourado, Esmeralda e Carmesim em todos os 5 estados, 5 superfícies materiais e 3 escalas (`/?buttons=1`), com `0` bytes no bundle de produção (`check-no-qa.mjs`) e `0` animações em execução sob `Movimento Reduzido`.


## Recuperação de progresso salvo

A Jornada usa o painel de entrada existente, com retorno ao menu ao lado da ação carmesim de substituição. O Grimório mantém a formação e o dossiê visíveis, com o aviso persistente junto à ação carmesim. A mesma composição permanece disponível nos três modos de movimento. Configurações e o rodapé do portal mostram indisponibilidade junto ao dado afetado.

## Goal 09.5 — Retorno ordinário da prioridade

O fim de um Passar que devolve a vez em Normal na direção Spotlight coordena o pulso no trilho com o retorno dos controles. A leitura da ordem da fase usa o rastreador persistente. O encerramento assume a mesma posição de mesa que as demais decisões ordinárias, com a hierarquia, os materiais e as transições causais do duelo.

## Goal 09.6 — Altar do Selo e fólios institucionais

Conta usa o Altar do Selo aprovado em C1. Sobre e Créditos seguem a revisão C2.2 e Licenças adota o Catálogo Editorial com Leitura Contextual. O brasão detalhado original de 64 px identifica as superfícies na aba do navegador. A Barra Utilitária Unificada reúne Códice, Configurações, Conta e Feedback no topo do Portal. Composições de referência.

O HTML web referencia os favicons aprovados pelo hash dos bytes de cada arquivo. As rotas históricas do ícone continuam disponíveis e pedem revalidação. As entradas institucionais e o Portal publicam a mesma lista de formatos e tamanhos desde a leitura do HTML.

O aviso de Feedback usa a leitura institucional existente, com links em latão e texto estático em uma coluna. O Altar da Mensagem e a seção de privacidade de Sobre encaminham à âncora do idioma ativo. O aviso usa o mesmo conjunto de favicons, fica disponível sem JavaScript e não tem animações próprias.

Sobre usa o destino institucional na mesma linha de contato do fólio. O HTML sem JavaScript exibe o endereço por extenso no bloco Feedback.

## Documentos e decisões institucionais

Sobre encaminha aos Termos e à Política de Privacidade na coluna de leitura institucional. O consentimento destacado do Feedback usa a área de escrita do Altar da Mensagem e controles nativos com rótulos. A confirmação solicitada pela API legada usa o mesmo formulário. Os documentos e escolhas são estáticos.

## Acabamento visual da v0.7.0

O umbral combina o sprite original da vela em escala 1:1 com a chama SVG da variante Chama Serena. A geometria mantém a fase durante mudanças de estado e interpola as quatro paletas. Os castiçais usam a disposição simétrica nos flancos com o ajuste vertical aprovado. Cera, pavio, fumaça e restauração são apresentação de valores fornecidos pelo consumidor. As mesas atuais exibem as velas cheias sem numeração. O perfil de Movimento Reduzido usa a mesma geometria e cor sem o ciclo de animação.

O selo de cera, a luz do conduto, a balança do Mercador e os motivos das câmaras e mapas são renderizados nos componentes que possuem esses objetos. O espólio responde à inspeção com luz no pedestal, a formação usa o feltro para marcar a troca e o acabamento de brasa acompanha os controles. A travessia usa a entrada de 310 ms da Rodada 3. Os ciclos ambientes em Rápida usam 62% da duração de Normal. As peças conservam sua forma legível em Movimento Reduzido. [Contrato cognitivo](COGNITIVE_UX_GUIDELINES.md#acabamento-visual-da-v070).

Quando a API anterior exige a declaração de idade, o Altar reutiliza a caixa nativa, a linha de consentimento e o foco de teclado do formulário. A combinação com a API atual mantém a linha adicional recolhida.

## Onboarding de Crônicas

O prólogo reutiliza o painel de umbral, o cabeçalho de jornada e a mesa. A referência de combinações fica na área rolável das regras do Códice. A faixa de orientação das câmaras usa a moldura recuada e os botões de dispensa existentes. [Gate cognitivo de Crônicas](COGNITIVE_UX_GUIDELINES.md#onboarding-de-crônicas).

O fólio de treino divide a ala da Crônica do Duelo no desktop e vem antes da mesa na grade estreita. As âncoras reais recebem contorno estático de latão.

## Correções da auditoria v0.7.0

A área focal da mesa centraliza reação e seleção no mesmo eixo da mesa. Em telas estreitas, os controles passam para novas linhas e o acabamento chanfrado fica separado da área de foco e de acionamento. [Comportamento das faixas](COGNITIVE_UX_GUIDELINES.md#correções-da-auditoria-v070).

## Refinamento v0.7.1

A Cartilha do Códice separa as composições de mesa e usa um fecho de latão para a leitura sob demanda. O relicário de descartes usa ábaco numérico e cartas em miniatura. Cantoneiras e faixa externa preservam o canto de valor. No veredito estreito, o pergaminho precede o espelho de feltro e a confirmação. A legenda do tabuleiro 2+3 identifica os dois duelistas. Uma carta compartilhada recebe as duas marcas, uma acima e outra abaixo da carta. O selo de início pertence ao arco de Crônicas quando o perfil é elegível. [Acontecimentos no Astrolábio](COGNITIVE_UX_GUIDELINES.md#acontecimentos-no-astrolábio).

## Câmaras narrativas da v0.7.1

O Arquivo preserva o fólio em pergaminho ao lado das arandelas nos pilares e do códice em perspectiva. O Altar usa a mesma paleta do domínio para o monólito, o selo e as runas. A Fenda distingue fissura, pacto e relicário. O Santuário coloca a Forja, a Fonte e o Relicário sob seus objetos cenográficos. A Forja usa âmbar na moldura e mantém o selo verde de segurança. A Taverna e o Colecionador usam lanternas e frascos do Empório. [Foco e leitura nas câmaras](COGNITIVE_UX_GUIDELINES.md#cenografia-das-câmaras-narrativas).

## Miniaturas de cartas

Os descartes usam cartas de 28 × 39 px, com valor no canto e naipe central em sprite nativo de 12 px. O Showdown reduz a insígnia central, a marca de canto e a marca-d'água à medida que a carta compacta perde largura. A insígnia central ocupa 40% dessa largura, até 24 px. As cartas normais mantêm suas proporções. As marcas de autoria da prova 2+3 ficam na moldura.

## Preparo econômico da v0.8.0

Os serviços reaproveitam o livro-razão do preparo e as fichas de contrato. O preço fica junto da ação no próprio cartão de serviço. O Dossiê conserva a previsão de estoque nas rotas elegíveis e a indicação da Reserva antes do confronto. [Comportamento e leitura](COGNITIVE_UX_GUIDELINES.md#preparo-econômico-da-v080).

Contratos concedem prêmios por objetivos, sem custo de adesão em Fragmentos. Pular encerra o espólio pelo valor anunciado. Em encontros elegíveis a partir do Ato II, a Reserva de Adaptação ocupa uma opção de espólio e pode acrescentar Foco às trocas do poder adaptável no próximo duelo. A Cartilha do Códice reúne essas regras em um fecho próprio.
