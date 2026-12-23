# Arcane Poker — Cognitive UX, Reading Time & Information Architecture Guidelines

No perfil web, bloquear a reprodução automática do áudio até um gesto preserva toda a leitura e as decisões visuais desde a primeira tela. Os eventos causais continuam sincronizados assim que o navegador libera o canal sonoro. Verificação do Goal 09.1.

**Status:** Living Engineering & Design Standard (established in `v0.5.3`)  
**Companion Documents:** [`AGENTS.md`](../AGENTS.md) | [`docs/DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md)  
**Scope:** Applies permanently to **ALL** current and future features of Arcane Poker — combat table, powers, opponents, bosses, modifiers, menus, draft, rewards, events, tutorials, modals, notifications, animations, and audio cues.

---

## 1. Purpose & Separation of Permanent Principles vs. Experimental Parameters

Playtesting in `v0.5.0`–`v0.5.2` demonstrated a foundational lesson: improving animations, trajectories, and visual boundaries is **not enough** if temporary texts disappear faster than human eyes can locate, fixate, read, and comprehend them, or if multiple regions announce the same state simultaneously.

To ensure this knowledge outlives individual sessions, models, or refactors, this document strictly separates two layers:

| Layer | Nature | Examples | Change Policy |
| :--- | :--- | :--- | :--- |
| **Permanent Principles** | Invariant engineering & cognitive UX rules derived from human perception science | Single source of truth per region; centralized reading-time budget; excluding enter/exit fades from legible time; decoupling visual kinematics from reading exposure; zero internal jargon; never forcing fast reading for decisions; human validation before freezing pace | Must **never** be silently weakened to simplify implementation or pass tests |
| **Experimental Parameters** | Context-dependent calibration values specific to Arcane Poker | Reading-rate baselines (`10.8–15.5 cps`), orientation margins (`400–740 ms`), category min/max bounds, experimental profiles (`Moderada` / `Confortável` / `Deliberada`) | Explicitly documented as experimental; refined empirically via human playtesting and telemetry |

> **Critical Rule:** Scientific reading studies and subtitle style guides inform our boundaries and failure modes, but they are **NOT universal gameplay specifications**. Gameplay divides visual attention across cards, spatial trajectories, HUD deltas, and strategic planning. Parameters must always be adapted to context, semantic complexity, strategic weight, and verified by real human players.

---

## 2. Scientific Foundation & Verifiable References

Every cognitive design decision in Arcane Poker traces to verifiable empirical literature, accessibility standards, and gameplay telemetry:

| Topic | Reference | Key Empirical Finding / Guideline | How Arcane Poker Applies It |
| :--- | :--- | :--- | :--- |
| **Adult Reading Rate** | Brysbaert, M. (2019). *How many words do we read per minute? A review and meta-analysis of reading rate.* Journal of Memory and Language, 109, 104047. [ScienceDirect](https://www.sciencedirect.com/science/article/abs/pii/S0749596X19300786) | Meta-analysis of 190 studies (18,573 adults): silent reading of continuous non-fiction averages **238 wpm** (typical range **175–300 wpm**; ~19–22 cps *only when already fixated on static text without competing tasks*). | Establishes an absolute physiological ceiling: exposing 60-char messages for ~867 ms (~70 cps) exceeds human reading capacity by 3–4x. |
| **Eye Movements, Fixations & Saccades** | Rayner, K. & Reichle, E. D. (2010). *Models of the Reading Process / Eye Movements in Reading.* [PMC2906818](https://pmc.ncbi.nlm.nih.gov/articles/PMC2906818/) | Average skilled reading fixation lasts **200–250 ms** (up to 500 ms on complex/unfamiliar words); ballistic saccades take **20–35 ms** with visual suppression; detecting a newly appearing element and executing an orienting saccade adds ~150–250 ms latency. | Explains why a 233–400 ms banner (~167–267 ms legible) allows **0–1 fixations** — making reading physically impossible. Drives our `orientationBaseMs` + `gazeShiftBonusMs` margins. |
| **Dynamic Subtitle Reading** | Szarkowska, A. & Gerber-Morón, O. (2018). *Viewers can keep up with fast subtitles: Evidence from eye movements.* PLOS ONE. [PMC6007935](https://pmc.ncbi.nlm.nih.gov/articles/PMC6007935/) | Viewers tracked passive film subtitles at 12, 16, and 20 cps in a fixed bottom location; slower rates (12 cps) caused re-reading only in passive familiar-language film viewing. | Shows passive video upper bounds do **not** transfer blindly to tactical games where gaze must jump between cards, trajectories, and decisions — motivating conservative **12–15 cps experimental gameplay targets** plus pause/skip control. |
| **PT-BR Timed Text Limits** | Netflix Partner Help — *Portuguese (Brazil) Timed Text Style Guide*. [Netflix Style Guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/215600497-Portuguese-Brazil-Timed-Text-Style-Guide) | Caps Portuguese (Brazil) reading speed at **17 cps** (adults) and **13 cps** (children), with an absolute minimum display duration of **5/6 second (~833 ms)** even for a single word. | Provides a Portuguese-specific sanity threshold: even brief single-concept priority announcements require `>= 800 ms` of steady legible visibility. |
| **Event Segmentation & Working Memory** | Zacks, J. M. et al. (2007). *Event perception: a mind-brain perspective.* Psychological Bulletin, 133(2), 273–293. [PubMed 17338600](https://pubmed.ncbi.nlm.nih.gov/17338600/) | Human cognition chunks continuous experience into discrete events at **event boundaries**, where working memory flushes completed models and encodes the next. | Justifies explicit visual closure (`action_close`) and brief calm neutral rest (`neutral_rest`) separating distinct events, rather than running back-to-back flashes. |
| **Cognitive Load & Recognition** | Nielsen Norman Group (NN/g). *Minimize Cognitive Load to Maximize Usability.* [NN/g Article](https://www.nngroup.com/articles/minimize-cognitive-load/) | Working memory is severely limited; interfaces must eliminate **extraneous load**, avoid the **split-attention effect**, prefer **recognition over recall**, and use **progressive disclosure**. | Eliminates duplicate turn pills across regions; keeps persistent tactical badges on cards, private deck cards, and full Chronicle; moves detailed rules behind `Ver Regras` and `Códice`. |
| **Multimedia Redundancy & Contiguity** | Mayer, R. E. (2021). *Principles for Reducing Extraneous Processing in Multimedia Learning.* Cambridge University Press. [DOI 10.1017/9781108894333.019](https://doi.org/10.1017/9781108894333.019) | **Coherence** (cut extraneous/internal material), **Signaling** (guide gaze), **Redundancy** (avoid duplicating identical verbal info across channels), **Spatial Contiguity** (place labels next to targets), **Temporal Contiguity** (sync audio and visuals). | Grounds our multimodal division of labor: beam + card tag show the target spatially; HUD delta shows Arcana/Focus; Horizon Rail shows priority; callout delivers ONE concise natural sentence. |
| **Game Time-Limit Accessibility** | Microsoft — *Xbox Accessibility Guideline 116: Time Limits*. [Microsoft Learn XAG 116](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/116) | Players must never be forced to read rapidly or respond under unavoidable time pressure; allow pausing, extending, or manually advancing timed UI presentations. | Drives our Pause/Resume (`P`), manual Step (`Passo >` / `→`), Skip (`Espaço`), timer-free reaction/choice modals, and non-expiring summaries in `Movimento Reduzido`. |

---

## 3. The 8 Mandatory Questions for Every New Information Element

Before adding **any** text, badge, toast, banner, tooltip, indicator, or animation to Arcane Poker (whether a new power, boss mechanic, tutorial hint, reward tag, or menu warning), answer and document:

1. **What does the player need to know?** State the exact player-facing meaning in natural Portuguese (never engine/implementation internals).
2. **Why do they need to know it?** Verify it affects tactical decisions, causal understanding, or emotional feedback. If not, omit it.
3. **When do they need to know it?** Deliver at the exact causal moment (Temporal Contiguity) with zero spoilers of future reveals or outcomes.
4. **Where will their visual attention be at that moment?** Place localized feedback at the target (Spatial Contiguity) or in the single predictable focal stage so eyes do not hunt across the screen.
5. **How much steady legible time do they need to perceive and comprehend it?** Compute duration via `computeReadingBudget()` in `cognitiveTiming.ts`, excluding enter/exit fades. If the required time feels sluggish, shorten the copy or make the state persistent.
6. **Is this information already communicated by another element?** Audit all 8 table regions before rendering. Never duplicate the same state textually in two places simultaneously.
7. **Does it need to remain available for future decisions?** If the player would otherwise need to memorize it (Recognition over Recall), persist it in HUD, card badge, deck preview, or Chronicle.
8. **How does it behave across `Normal`, `Rápida`, and `Movimento Reduzido` (plus muted audio)?** Ensure clarity without sound, crispness in Fast mode, and non-accelerated persistent readability in Reduced Motion.

---

## 4. Information Architecture & Single-Source Regional Ownership

```mermaid
flowchart TD
    subgraph TableIA["Single-Source Tabletop Information Architecture (v0.5.3)"]
        R1["Horizontal Divider (PriorityHorizonRail)\nSOLE textual owner of current priority / turn"]
        R2["Phase Track (FLOP -> TURN -> RIVER)\nCurrent phase + quiet Phase Order tracker (1o -> 2o)"]
        R3["Fixed Focal Stage Lane (SpellCastCallout)\nONE predictable slot for active event sentence"]
        R4["Cards & Deck Surfaces\nSpatial beams, localized tags, persistent wards & private top-deck"]
        R5["HUD Plaques (Top & Bottom)\nPersistent Arcana, Powers x/2, Focus, Silenced, Hand Eval, Discards"]
        R6["Action Buttons & Power Dock\nAvailable actions, flow hints & visible unavailability reasons"]
        R7["Chronicle Sidebar (Cronica do Duelo)\nSynchronized complete history (Recognition over Recall)"]
        R8["Codex & On-Demand Rules\nProgressive disclosure of complete power rules"]
    end

    R1 -. "Spotlight + brass chevron" .-> R3
    R2 -. "Phase & opener context" .-> R4
    R3 -. "Natural sentence synced with VFX/Audio" .-> R4
    R4 -. "Persistent state deltas" .-> R5
    R5 -. "Resource legality" .-> R6
    R3 -. "Full historical record" .-> R7
    R6 -. "On-demand rules toggle" .-> R8

    classDef prio fill:#143a2e,stroke:#f0cf7b,color:#fff3c4;
    classDef focal fill:#2a164a,stroke:#c77dff,color:#f5e6ff;
    classDef persist fill:#102236,stroke:#5bd6ff,color:#dff7ff;
    classDef ref fill:#181a28,stroke:#c99f49,color:#f5ebd2;
    class R1 prio;
    class R2,R3 focal;
    class R4,R5,R6 persist;
    class R7,R8 ref;
```

### Canonical Information Classification (Categories A–G)
- **A. Persistent Game State**: score, hand number, phase stepper, current priority divider, Arcana, Powers `x/2`, deck count, discards counter.
- **B. Temporary Event Information**: single natural-language callout in `.focal-stage-lane`, macro phase ceremonies (`TURN`, `RIVER`, `SHOWDOWN`), priority transfer bloom on `PriorityHorizonRail`.
- **C. Localized Visual Feedback**: SVG spell trajectories (`TableVfxLayer`), 3D card flips, floating Arcana deltas (`+1`/`-1`), deck scry shimmer, localized card change tags (`Transmutada`, `Reescrita`, `Desorientada`, `Recuperada`, `Bloqueada`, `Prevista`).
- **D. Strategic Persistent Decision Info**: card badges (`Escudo`, `Âncora`, `Revelada`, `Vista`, `Sob Ameaça`), private miniature deck predictions (`deck-scry-panel`), opponent known/used powers, `Foco Ativo`, `Silenciado`, `Sua melhor mão atual`, Phase Order (`1º ... -> 2º ...`), power flow/unavailability notes.
- **E. Historical Record**: `Crônica do Duelo` (synchronized strictly to `log_seq`, never spoiling future beats).
- **F. Contextual Help & Progressive Disclosure**: `Ver Regras` dock toggle, `Descartes` popover, `Códice`, accessible tooltips.
- **G. Unnecessary Redundancy (PROHIBITED)**: duplicate priority beacons (`AGINDO`, duplicate `Sua Vez`), `Ação atual` chip duplicating the Horizon Rail, opponent action bubbles duplicating the focal callout, deck text pills duplicating the focal callout, internal choreography labels (`Transição da Mesa`, `Nova ação`, `Prioridade transferida`, `2ª ação na fase`).

---

## 5. Reading-Time & Comprehension Budget Architecture

### 5.1 Centralized Engine (`frontend/src/config/cognitiveTiming.ts`)
All temporary textual beats MUST compute duration through `computeReadingBudget(spec, profile, speed)`:

```text
effectiveCps = baseCps / (complexityDivisor * competitionDivisor)
rawReadMs    = (charCount / effectiveCps) * 1000
marginMs     = orientationBaseMs + gazeShiftBonusMs + competitionBonusMs
estimatedMs  = (rawReadMs + marginMs) * familiarityFactor * persistenceFactor * selfFactor
legibleMs    = clamp(max(categoryMinMs, estimatedMs), categoryMinMs, categoryMaxMs)
nominalMs    = enterUnreadableMs + legibleMs
```

Key architectural invariants:
1. **Enter/Exit Overhead Exclusion:** `enterUnreadableMs` (entrance slide/opacity settling or concurrent 3D card flip) is added **on top of** `legibleMs`. Exit fade (`action_close`) runs **after** `legibleMs` finishes. Neither enter nor exit fades ever steal steady reading time.
2. **Kinematics vs. Reading Decoupling:** `MotionCssTokens` (`pacingConfig.ts`) governs physical animation speed (card deals, 3D flips, beam travel), whereas `CognitiveReadingProfile` (`cognitiveTiming.ts`) governs text legibility dwell. Slowing reading time never makes card animations feel sluggish; snappy card flips never truncate text legibility.
3. **Copy Simplification Before Dwell Inflation:** If a message hits `categoryMaxMs` or feels slow, **tighten the wording or shift secondary facts into persistent HUD/card/Chronicle elements** instead of extending wait times.

### 5.2 Calibrated Reading-Pace Profiles (`Ritmo de Leitura`)
Following direct human playtesting approval in `v0.5.3`, Arcane Poker preserves three permanent reading-pace settings in `Configurações -> Ritmo de Leitura` (`Moderada`, `Confortável`, `Deliberada`) sharing the exact same single-source visual architecture, while their underlying numeric parameters remain documented as adaptable **Experimental Parameters**:

| Permanent Setting (`Ritmo de Leitura`) | ID | Base CPS | Orientation Margin | Priority Bloom (Legible) | Spell Cast (Legible) | Strategic Detail (Legible) | Phase Ceremony (Legible) | Closure + Rest |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Moderada** | `moderate` | `15.5 cps` | `400 ms` | `800–1150 ms` | `1650–2250 ms` | `2100–2900 ms` | `1200–1550 ms` | `360 ms` |
| **Confortável** | `comfortable` | `13.0 cps` | `560 ms` | `1000–1350 ms` | `2050–2800 ms` | `2600–3600 ms` | `1500–1950 ms` | `460 ms` |
| **Deliberada** | `deliberate` | `10.8 cps` | `740 ms` | `1250–1650 ms` | `2550–3450 ms` | `3200–4300 ms` | `1850–2400 ms` | `590 ms` |

Player selection persists automatically in `localStorage` (`arcane_poker_reading_profile`). Temporary diagnostic sidebar controls used during A/B/C evaluation were removed upon `v0.5.3` consolidation.

---

## 6. Good vs. Bad Practice Examples

### Example 1: Opponent Casting an Instant-Prep Power (`Presságio`)
- **BAD (v0.5.2 — 6 competing regions, 84 chars, ~70–97 cps):**
  - Top-left: `[AGINDO]`
  - Phase strip: `[• Ação atual: Vespera]`
  - Center callout: `VESPERA Presságio` / `Baralho · Instantâneo · mantém vez · +1 Foco`
  - Over deck: `[Vespera observou o topo]`
  - Horizon rail: `^ VEZ DE VESPERA`
  - Followed by 233 ms flash: `VESPERA ENCADEIA AÇÃO · 2ª ação na fase` + `AGINDO · 2ª AÇÃO` + `Vespera · Nova ação`
- **GOOD (v0.5.3 — 1 natural primary sentence + multimodal spatial cues):**
  - Focal callout (`.focal-stage-lane`): **`Vespera usou Presságio.`** (steady legible ~2.1–2.4 s in Profile B)
  - Spatial VFX: cyan beam arcs from Vespera's crest to the deck with celestial rings
  - HUD: Vespera's Arcana shows `3/5 -1`, Powers `1/2`, and persistent `+Foco` badge
  - Horizon rail: calmly maintains `^ Vez de Vespera` (visually signaling priority was retained)
  - Consecutive action boundary: smooth fade closure + calm non-verbal crest pulse before the next action (zero unreadable text flash)
  - Chronicle: records full mechanical details persistently for review at any time

### Example 2: Designing a Future Feature (e.g., New Boss Mechanic or Tutorial Hint)
- **BAD:** Spawning a corner toast (`"Chefe ativou Maldição!"`) while simultaneously flashing a banner (`"Transição do Chefe"`), pulsing a floating badge (`"AMALDIÇOADO!"`), and auto-dismissing the rule explanation after `1200 ms`.
- **GOOD:** Announce once in `.focal-stage-lane` in natural Portuguese (`"Arquimago ativou Selo do Vazio."`), show the visual effect spatially on the affected slot/zone, persist a concise rule icon/badge on the affected element with accessible on-demand explanation, budget its exposure via `computeReadingBudget()`, and record full details in the Chronicle.

---

## 7. Accessibility, Player Control & Multimodal Design

1. **Multimodal Synergy Without Redundancy:** Lighting washes (`.arena-lighting-rig`), sound signatures (`AudioEngine`), spatial trajectories (`TableVfxLayer`), and concise text work together so each channel reinforces comprehension without duplicating sentences. Game state must remain 100% understandable with audio muted.
2. **Player Pacing Agency:** During any multi-event playback sequence, players can:
   - **Pause / Resume (`P` or `Pausar`/`Retomar`)**: freeze the current beat indefinitely at full opacity to read comfortably.
   - **Step Forward (`→`, `N`, or `Passo >` when paused)**: advance one meaningful readable event at a time.
   - **Fast-Forward (`Espaço` or `Avançar >>`)**: complete the current sequence immediately without skipping defensive reaction windows or Chronicle logs.
3. **Reduced Motion (`Movimento Reduzido`):** Disables all CSS animations (`0` running animations), preserves `PriorityHorizonRail` statically, and keeps the last turn's readable summary (`causal-summary-strip` + callout) **persistently visible without auto-dismiss** until the player takes their next action. Reduced Motion never rushes reading.
4. **Zero Timed Decisions:** Defensive reactions, `Escolha Arcana`, `Oráculo`, `Eco do Passado`, and `Showdown` verdict overlays remain open until the player acts.

---

## 8. Automated Regression Prevention & Human Validation Protocol

### Strategic Lab P01.1

Active casting rules appear in the setup controls and the on-demand variant rules. During play, the dock exposes the current legal actions and the reason a power is unavailable. The HUD counts casts, and the Chronicle records each cast in sequence. An opponent's known power retains its normal appearance when eligible for reuse. Each of these surfaces persists for as long as the decision or reference is available in Normal, Rápida and Movimento Reduzido, including with audio muted. Connection failures appear in a persistent panel at the point of interruption with an explicit retry. Casting events use the existing playback and reading budgets.

### Automated Checks (Required on Every PR/Change)
- **Static Governance (`tests/test_cognitive_ux_governance.py`)**: verifies `AGENTS.md` integrity and size limit, `COGNITIVE_UX_GUIDELINES.md` cross-links, centralized `cognitiveTiming.ts` usage, and absence of prohibited internal jargon or duplicate turn beacons in tabletop components.
- **Live Telemetry & E2E (`frontend/e2e/cognitive-ux.spec.ts`)**: consumes `window.__arcaneCognitiveTelemetry` to verify:
  - Exactly **1** primary priority indicator on the table at all times (`concurrentPriorityCount <= 1`).
  - Zero overlapping competing temporary text notifications (`deck-notice-pill`, `opp-action-bubble`, `turn-status-chip`, `opp-active-beacon`, `my-active-beacon` absent).
  - Effective legible duration (excluding enter/exit fades) meets category floors and stays within experimental CPS ceilings.
  - Monotonic profile differentiation (`moderate < comfortable < deliberate`).
  - Functional Pause (`P`), Step (`Passo >`), Skip (`Espaço`), Reduced Motion persistence, zero layout shift, zero spoilers, and zero dock clipping across all 4 viewports.

### Mandatory Human Validation Criteria
Automated checks catch structural regressions, **never subjective comfort**. Before finalizing any temporal or UX change:
1. Record and inspect real gameplay videos on representative deterministic seeds (including chained rival actions, phase transitions, defensive reactions, and Showdown).
2. Let a human playtester experience the live interface and choose among candidate pacing directions without relying solely on benchmarks.
3. Feed new playtesting findings back into this document, `cognitiveTiming.ts`, and the regression suite.

---

## 9. P01.2 Artistic Evolution Compliance Addendum

- **Sealed Card Unseal Ceremony (`tableChoreography.ts` & `cognitiveTiming.ts`)**: the private reveal at `Convergência` routes strictly through `computeReadingBudget` with `enterUnreadableMs: 360` excluding the 3D flip/wax-fracture phase from legible reading time; after settling, the transient `Deslacrada` tag clears naturally and the legacy permanent `3ª ABERTA` pill was retired.
- **Dock Chip Declutter & Zero Vertical Shift**: replacing 5-chip grey phase stacks on compact spell cards with a 1-row `Phase Constellation` reduced arena badge/chip count from `24` to `1–3` (over 90% noise reduction) while preserving explicit unavailability explanations and `<= 2 px` vertical layout stability across both 3-phase Classic and 5-phase Main Duel modes (`screens.css`).
- **Showdown 2+3 Traceability (`ShowdownVerdictModal.tsx`)**: explicit `2 Priv. + 3 Mesa` recipe strips and dual-owner community board pips (`Você` / `Rival` / `Ambos`) turn exact `2+3` hand evaluation into immediate recognition rather than mental arithmetic, remaining 100% user-dismissed without auto-timers.

## 10. P02 match economy

The scoreboard owns the current format, wins and hand number. Each Arcana meter shows the opening balance split from the authorized hand-start snapshot, retaining it until the player's first decision. The Chronicle keeps the historical calculation at the same `log_seq`. The same text persists under Normal, Rápida and Movimento Reduzido, including with audio muted. Recovery has no timed reading state. The action button shows its active Foco cost or full-capacity restriction before interaction. The on-demand rules describe the active format, economy, concentration and draw policy, including historical rules when a lab save is resumed. The Showdown verdict handles a drawn match with manual dismissal. P02 pre-implementation information inventory.

## 11. Strategic grimoire and persistent power effects

The proposed P03 profiles apply the eight-question gate to opponent scouting, pre-duel formation, between-hand choices, persistent spell effects and physical card swaps. Keep formations and swap decisions in their decision panel. Keep cost and availability on the action dock, readable durations on their objects, and current priority on the Horizon Rail. Show when and how the player learned a rival power without implying that it is available now. Choices remain manual and keyboard-operable in all playback modes. Showdown keeps the physical 2+3 recipe used for that result. P03.1 information inventory and acceptance cases.

## 12. P03.2A opening powers

The setup labels open reproduction before dealing the cards. Investida locks the private target before revealing two choices to the caster. The modal uses explicit buttons, including keeping the original, in every presentation mode. The deck lens retains authorized predictions and the Arcana conduit carries the current Catalyst charges. The cost remains on the power plate. A compatible hostile cast uses one public announcement and an authorized defensive decision. The Chronicle records the resolved action. See the pre-implementation information inventory.

## 13. P03.3 strategic grimoire

The preparation altar displays the six slots and the scouting dossier before the deal. Each labeled selector can replace its power or exchange places with another equipped power. The formation persists from the last confirmed start. The four active plates occupy one dock row. During play the rival dossier records scouting and the last hand in which each power was seen, following the authorized playback snapshot. The optional Showdown panel provides the two reserves and the next eligible hand. The adjacent Next Hand button keeps the current formation. Setup, scouting and adaptation remain user-controlled in all speeds and when muted. Eight-question inventory.

Pacto uses the Arcana conduit for the pending credit and the discard well for the sacrificed face. Marca stays on the affected card until it learns the new occupant or expires. Dissipação opens a manual selector with the name and location of each eligible effect. Information inventory.

Transposição uses a manual suit selection after targeting the community card. Playback announces the requested face and shows a successful swap on the board. Its defense options are visible to the defender. The phase astrolabe reflects the Sealed Card opening from the authorized snapshot at the point in playback. Transposição information inventory.

## 14. P03.4 integrated playtest

The preparation altar offers saved slots, suggested formations and a named pilot profile. The Investida V2 plate follows the cost for the displayed phase. Its private choice names the committed card and exposes exactly two replacement options. The preparation and choices stay manual in Normal, Rápida and Movimento Reduzido. The HUD counts Escolha once from its announcement through resolution. During defense, compact unavailability text keeps the existing dock geometry. P03.4 information inventory.

## 10. Homologated Showdown Adaptation Discovery & Roguelike Journey UX (Goal 02 · P03 / P04 / P05)

- **Always-Visible Showdown Adaptation (`ShowdownVerdictModal.tsx`)**: the optional adaptable power swap between hands MUST NOT be hidden inside a collapsed `<details>` foldout. It renders directly inside the recessed `grimoire-adaptation-panel` with a 3-choice radio group (`Adaptável Atual · Manter`, `Reserva 1`, `Reserva 2`), clear free/optional framing (`Troca gratuita e opcional · Disponível após cada mão concluída`), explicit fixed-power boundary, and non-advancing staging (selecting a reserve updates the CTA to `Trocar por <Poder> e Próxima Mão` without advancing until clicked).
- **Single-Source Roguelike Progression Regions (`JourneyScreen.tsx`, `GameTable.tsx`)**:
  - `JourneyTopBar` owns run-level vitality (`Vidas`), distinct currency (`Fragmentos Arcanos`), free rerolls, and the 7-node trajectory indicator without polluting the duel `PriorityHorizonRail`.
  - In-duel relic and upgrade awareness stays object-integrated (`hud-relic-strip` inline 15px SVG sigils in HUD substatus rows + `power-upgrade-seal` on upgraded `PowerCard` plates) to maintain `<= 2 px` vertical layout stability.
  - All non-combat decisions (`JourneyStarterDraft`, `JourneyPrepScreen`, `JourneyRewardScreen`, `JourneyMerchantScreen`, `JourneyEventScreen`) remain strictly manual with zero timers, explicit affordability/exhaustion reasons, safe skip guarantees, and zero running CSS animations under `Movimento Reduzido`.

## 15. Goal 03 — Cartographic Map, Events & Navigation Consolidation Compliance

Applying the 8 Mandatory Questions to the branching exploration map (`JourneyMapScreen.tsx`, `ArcaneMapCanvas.tsx`), Event Chamber (`JourneyEventScreen.tsx`), and Act Complete transition (`JourneyActCompleteScreen.tsx`):
- **Single-Source Map Clarity Without Hover Dependency:** `ArcaneMapCanvas` displays spatial relationships (traversed gold roads, active glowing ley-lines with directional chevrons, veiled Mystery fog, wax-seal completions, and anchored `PlayerMapTokenSvg`), while the docked **Cartographer's Dossier** (`map-node-inspector`) auto-focuses the first available node on arrival so risk level, reward perspective, route personality, and scouted enemy data are immediately readable without hovering.
- **Anti-Spoiler & Fairness:** Veiled `MYSTERY` nodes and distant unvisited combat nodes never leak hidden rival formations or outcomes before authorized travel or cartographic reveal events; every Event choice explicitly displays both its `Benefício` and `Contrapartida` before confirmation.
- **Full Keyboard & Reduced Motion Support:** Map nodes support `Tab`, `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`, and `Enter`; under `Movimento Reduzido`, animated ley-lines and pulse rings halt (`0` running CSS animations) while directional SVG chevrons and high-contrast borders keep route direction and availability unmistakable, and pawn travel completes instantaneously without artificial delay.
- **Zero-Timer Decisions & Modal Separation:** Navigation to `Arquivo & Dev` (`DevArchiveModal`) removes developer laboratories from the primary player menu while keeping all historical modes accessible. See `docs/GOAL03_EXPLORATION_DESIGN.md`.

## 16. Goal 04 — Preparação, habilidades de guardião e continuidade

O dossiê do mapa apresenta a perspectiva de recompensa, a especialização reconhecida, a condição do encontro e o contrajogo antes da escolha. A preparação mantém a informação disponível ao ajustar o grimório. O brasão do rival indica se sua habilidade pode ser ativada na mão e abre a regra por clique ou teclado. A ativação usa uma única frase na faixa focal com orçamento central e histórico sincronizado. As transições de Crônicas mantêm o texto disponível até o avanço manual. A escolha da Transmutação Precisa aparece apenas para o conjurador e permanece aberta até a confirmação. Essas superfícies conservam o significado em Normal, Rápida e Movimento Reduzido e com áudio mudo. Inventário de informação.

## 17. Goal 05 — Renovação de estoque

O Mercador exibe uma frase estática no espaço do botão de renovação quando o próximo estoque repetiria as ofertas atuais. A frase permanece legível durante a visita, inclusive com movimento reduzido e áudio mudo. O saldo continua na área habitual do Mercador. A disponibilidade é recalculada após compras ou vendas, e a prévia do servidor preserva o saldo e as ofertas futuras. Inventário de informação.

## 18. Goal 06 — Áudio espacial, não-dependência e contraste cognitivo

O áudio atua exclusivamente como canal complementar não-bloqueante sincronizado a `StepEventDTO[]` e às transições de Domínio/Jornada (`Claustro de Esmeralda`, `Observatório de Âmbar`, `Abismo de Ametista`), mantendo leitura plena com áudio mudo (`muted`), música em `0%` ou `Movimento Reduzido`. Ações diretas (`Passar`, `Concentrar`, conjurações imediatas) eliminam cliques redundantes antes do som causal, e trocas de tela cancelam timeouts pendentes sem revelar cartas ocultas. [Diretrizes permanentes de Sound Design](SOUND_DESIGN_GUIDELINES.md).

## 19. Goal 07.3 — Consulta ao rival e confirmação de preferências

O HUD rival mantém Arcana, conjurações, estados e relíquias legíveis na própria coluna. Quando necessário, os grupos ocupam linhas adicionais dentro do HUD. A consulta escolhida pelo jogador ocupa uma única região abaixo da faixa de fases e dos avisos ativos. `Escape` fecha a consulta e devolve o foco ao seu botão. As consultas permanecem disponíveis em Normal, Rápida e Movimento Reduzido, inclusive com áudio mudo.

Em Configurações, o controle e a prévia respondem ao gesto. O indicador mostra o andamento da gravação e mantém a confirmação ou falha disponível até a próxima interação com a faixa de feedback ou o fechamento do painel. Auditoria e inventário de informação.

## 20. Goal 08 — Retomada após falha de comunicação

Jornadas e Duelo Independente apresentam a falha no painel existente, com uma escolha persistente para tentar novamente ou retornar ao menu. A tentativa lê o estado confirmado pelo servidor antes de liberar novas ações. O histórico do duelo permite consultar o que aconteceu enquanto a resposta estava indisponível. O painel permanece legível até a próxima interação em Normal, Rápida e Movimento Reduzido, inclusive com áudio mudo. Inventário de informação.

## 21. Goal 09 — Entrada web e conta

A conexão inicial ocupa a superfície de entrada até carregar ou apresentar uma nova tentativa. O texto identifica a espera sem percentual estimado. O prazo da tentativa inclui a espera por outra aba e a recuperação de sessão. Quando a tentativa termina sem carregar, o botão `Tentar novamente` permanece disponível. A página Sobre recomenda jogar em computador antes de apresentar os detalhes de privacidade. Conta concentra a identidade, a confirmação de saída e exclusão e o acesso a privacidade e créditos. O primeiro portal pode pedir uma verificação de visitante. Essas decisões permanecem disponíveis até a ação do jogador, com o mesmo texto em Normal, Rápida, Movimento Reduzido e com áudio mudo. Depois de falha de um comando de jogo, a recuperação mantém a leitura do estado confirmado. Inventário de informação.

## 22. Goal 09.2 — Texto em diferentes idiomas

Uma mesma região mantém a responsabilidade por estado, ação ou evento em todos os idiomas. O cálculo de leitura recebe o texto localizado para o evento autorizado. O histórico reapresenta as mensagens a partir das chaves públicas na sequência existente. Decisões aguardam o jogador. O seletor de idioma fica em Configurações e a mesa continua aberta ao trocar. Verifique o texto em uso nos três ritmos, com áudio mudo e nos tamanhos suportados. [Guia editorial](EDITORIAL_GUIDE.md), [manutenção dos catálogos](INTERNATIONALIZATION.md).

Em Automático, o seletor indica a preferência ativa. Uma falha de catálogo usa inglês, preserva a escolha e apresenta um aviso persistente em Configurações, junto ao controle. O idioma aplicado orienta o título e a leitura assistiva da página. Gate WB-08.

Se os catálogos de partida estiverem indisponíveis, o painel de entrada oferece uma nova tentativa. Durante uma partida aberta, o seletor conserva o idioma legível e mantém o aviso junto ao controle.

A barra superior do Portal reúne a entrada de Feedback com as outras utilidades. O Altar da Mensagem mantém rótulos, privacidade e contexto junto aos campos. As falhas ficam na região de resultado até a próxima ação e o recibo permanece até o jogador sair ou iniciar outro relato. O rascunho e a identidade da tentativa persistem na aba durante a recuperação. O pulso de espera fica estático com Movimento Reduzido. A leitura independe de áudio. Gate WB-03.

## 23. Goal 09.3 B.1 — Modalidade e leitura sob demanda

Sobreposições de consulta e decisão usam modalidade nativa do navegador. O nome vem do título do painel. O fundo fica inerte, o foco de teclado entra na camada e Tab e Shift+Tab circulam pelos controles alcançáveis. Uma consulta devolve o foco ao acionador quando fecha. A decisão obrigatória, como o Showdown ou a escolha de carta, espera uma ação válida. Escape fecha somente contextos que admitem cancelamento. Quando uma decisão avança a mão e o controle anterior fica indisponível, a mesa volta a receber foco.

A consulta de regras dos poderes equipados ganha uma superfície rolável própria. O dock segue como fonte para custo e disponibilidade. A confirmação de recomeço comunica a perda de progresso antes do envio, com foco inicial em Cancelar. O contrato selecionado é anunciado no próprio botão. Os estados permanecem disponíveis nos três ritmos e com áudio mudo. Gate e evidências.

Uma rejeição recuperável de comando durante uma decisão bloqueante exibe o aviso localizado dentro do diálogo ativo, junto às ações. O jogador continua na mesma decisão e pode tentar de novo. Para uma resposta perdida, a recuperação consulta a sessão persistida. Handoff da Fase C.0.

No seletor de medalhões do Grimório, a camada superior nomeia a posição e expõe o poder atual. O foco permanece nessa escolha e volta à mesma placa ao fechar. A confirmação da formação continua no formulário. Revisão C.3.

## 24. Goal 09.3 C.4 — Consulta ao veredito e escolha inicial de poderes

O Showdown mantém a faixa de comparação como ponto de consulta à regra 2+3. A explicação detalha a composição quando o jogador abre Regra. O texto segue a faixa e permanece legível até o fechamento ou o avanço. A consulta preserva as duas composições de cartas que demonstram o resultado. O botão informa o estado expandido. Enter ou Espaço alterna a consulta e Escape a recolhe com foco no botão. A decisão do Showdown continua aguardando uma ação válida.

As ofertas de poderes alinham nome, custo, condições, resumo e regra entre placas vizinhas para facilitar a comparação antes da escolha. Em largura reduzida, a leitura segue uma placa por vez. As informações ficam disponíveis até a escolha da oferta por clique, toque ou teclado. Os dois fluxos conservam o mesmo comportamento em Normal, Rápida e Movimento Reduzido, inclusive com áudio mudo.

## 25. Refinamento funcional final do Goal 09.3

Os seletores de escolha textual e de medalhões abrem um diálogo nativo aninhado. A opção atual fica anunciada, as setas percorrem opções e o fechamento restaura o foco ao acionador. O Escape pertence ao diálogo superior. O Códice ancora ações, abas e filtros no invólucro e dá uma região própria de rolagem ao conteúdo.

No Grimório, toda a superfície da placa aceita arraste com mouse. Os destinos válidos são marcados durante o gesto e a placa acompanha o ponteiro. Cancelar preserva a formação. Os caminhos de toque, teclado e clique permanecem disponíveis. No preparo e na gaveta, o movimento dos medalhões usa a formação que o servidor confirmou.

No Showdown, as cinco cartas de cada combinação acompanham a razão declarada pelo motor. O destaque marca a diferença decisiva quando ela pertence às cartas usadas. Regra continua no fluxo rolável. O tabuleiro conserva a orientação do duelo. O foco das combinações fica na mesma arena e a adaptação permanece junto ao veredito. As informações continuam legíveis até o avanço em todos os ritmos, inclusive com áudio mudo. Revisão funcional.

## Goal 09.3 — Convivência de foco, leitura e composição

O palco adaptativo enquadra a cena. Controles e decisões permanecem nos objetos e regiões que recebem o foco. O Dossiê conserva pistas autorizadas durante a escolha do destino. O Grimório confirma a nova formação nas próprias placas. O Showdown conserva o motivo, as cartas e a consulta à Regra até o avanço manual. O painel de conexão conserva o motivo e a ação de retomada. Esses estados permanecem disponíveis em Normal, Rápida e Movimento Reduzido, inclusive com áudio mudo. Roteiro integrado.

## 26. Goal 09.3 — Refinamento Pós-Homologação (`HF-01` a `HF-12`)

A revisão pós-homologação preserva integralmente o modelo de foco, leitura e modalidade em `Normal`, `Rápida`, `Movimento Reduzido` (`0` animações em execução) e áudio mudo:

- **Seletores (`HF-01`, `HF-02`)**: o fechamento com `Escape`, a navegação por setas, o anúncio da opção ativa e a restauração de foco ao acionador permanecem intactos nas novas variantes `compact` (Idioma) e `cards` (Formação Sugerida com prévia real `4+2`).
- **Recuperação de Conexão (`HF-05`)**: elimina a duplicação de navegação superior (`Menu principal` órfão) mantendo o motivo do erro, `Tentar novamente` e `Voltar ao menu` centralizados em foco único.
- **Comparabilidade em Eventos, Santuários e Próxima Travessia (`HF-08`, `HF-09`, `HF-11`)**: `ChoiceRiskSeal` soma forma geométrica única à cor para distinguir escolhas sem risco, com custo, com risco e misteriosas (sem depender apenas de cor); `subgrid` alinha títulos, benefícios e contrapartidas nos três idiomas; e a Página de Grimório de Viagem exibe exclusivamente dados reais já autorizados pelo motor para o próximo domínio.
- **Hierarquia Cognitiva do Showdown (`HF-10`)**: as três propostas isoladas em QA Lab (`A — Horizontal`, `B — Vertical`, `C — Livre`) eliminam duplicação de cartas e restabelecem a sequência conceitual natural (vencedor e placar -> combinações -> cartas físicas `2+3` e fator decisivo -> oportunidade estratégica de adaptação -> continuação manual) com consulta iluminada à Regra `2+3` e `0` animações sob `Movimento Reduzido`. Relatório pós-homologação.

## 26. Goal 09.3 — Consolidação HF

As superfícies abaixo permanecem legíveis com áudio mudo. A tabela registra o gate de informação para os elementos afetados.

| Informação | O que e por quê | Momento e atenção | Leitura, redundância e permanência | Perfis |
| --- | --- | --- | --- | --- |
| Formação | A instrução explica como trocar posições. A placa deslocada e os destinos marcados permitem soltar com confiança. | Antes da troca, a instrução fica na bancada. Durante o gesto, a placa acompanha o ponto de contato e o destino é marcado no próprio card. | A instrução permanece na bancada. Os destaques duram até a soltura ou o cancelamento. O arranjo resultante fica nos próprios slots. | Normal e Rápida animam os sigilos após a confirmação. Movimento Reduzido mostra diretamente as posições resultantes. |
| Resultado e fator decisivo | O pergaminho reúne resultado, placar, motivo e consulta manual à regra para explicar a decisão do motor. | Depois da apresentação da última ação, na ala direita. | O pergaminho permanece até a ação do jogador. A regra abre ali mesmo. | Leitura e confirmação manuais nos três perfis. |
| Combinações | Nas faixas de rival, mesa e jogador, os destaques mostram as cartas que compõem a mão. O foco isola as duas privadas e as três comunitárias de cada lado. | Na inspeção do resultado, a composição mantém a topologia da Mesa. | Os marcadores pertencem às cartas e variam com o foco. O jogador pode alternar a consulta durante todo o veredito. | A mesma seleção funciona com e sem movimento. |
| Adaptação e continuidade | O jogador vê quando pode manter o poder atual, escolher uma reserva ou concluir o duelo. | Após o resultado, junto ao pergaminho e ao botão de confirmação. | A escolha fica selecionada até confirmação ou revisão. A formação confirmada segue disponível na mesa seguinte. | As opções permanecem manuais nos três perfis. |
| Fim do ato | Ação primária dourada avança. A outra ação registra a retirada. | Após o Guardião, cada botão segue o eixo do painel correspondente em desktop. | As duas ações continuam disponíveis até confirmação. | O alinhamento e a hierarquia independem da animação de entrada. |
| Botões semânticos e cards de escolha (HF-13.1) | Dourado (custo/primário), Esmeralda (seguro/serviço) e Carmesim (risco/destrutivo) compartilham a mesma matriz chanfrada 9-slice (`48x48`, `7px`) e paridade de escala (`33/39/44 px`) com diferenciação cromática de alto contraste, separando o bloco de benefício/contrapartida do CTA por `15–16 px`. | No Mercador, Eventos narrativos, Santuários e confirmações destrutivas, exatamente no ponto de decisão manual. | Elimina colagem visual (`0 px -> 16 px`) entre leitura de risco e confirmação, mantendo unidade de família, foco de teclado de alto contraste sobre escuro e pergaminho e decisões manuais sem temporizadores. | Mesma leitura, foco e contraste em `Normal`, `Rápida`, `Movimento Reduzido` (`0` animações/transições) e áudio mudo nos três idiomas (`pt-BR`, `en`, `es-419`). |


## 27. Recuperação de progresso salvo

| Informação | Necessidade, momento e foco | Legibilidade, permanência e modalidades |
| --- | --- | --- |
| Motivo da falha e consequência da substituição | O jogador precisa entender por que não pode retomar e o que perde ao substituir. O texto aparece na entrada da modalidade, no painel da Jornada ou junto ao botão do Grimório, antes de qualquer escrita. É a única explicação do estado salvo nessa superfície. | Permanece pelo tempo que o jogador precisar. Sair preserva o save. A decisão e o texto são iguais em Normal, Rápida e Movimento Reduzido, mesmo com áudio mudo. |
| Preferências ou recordes indisponíveis | O jogador precisa saber por que vê valores padrão nas Configurações ou por que os recordes estão ausentes no portal. Cada aviso aparece no local em que seus dados seriam consultados. | O aviso permanece enquanto o estado persistir. Não depende de som, animação ou mensagem temporária. |
| Sobrecarga ou indisponibilidade | O jogador consulta o painel de conexão quando uma operação não puder prosseguir. A próxima tentativa carrega o estado confirmado antes de oferecer um novo comando. | O painel conserva motivo e ações sem prazo de leitura nos três modos. |

## Goal 09.5 — Devolução da vez depois de Passar

Em Normal na direção Spotlight, quando Passar devolve uma decisão ordinária ao jogador, a mesa conclui os eventos legíveis e habilita os controles junto da devolução da prioridade. A vez e a ordem da fase ficam disponíveis no trilho e no rastreador existentes. O pulso e o som de devolução seguem o evento causal. As janelas de reação, as escolhas de cartas e o Showdown conservam sua apresentação e confirmação manual. Rápida e Movimento Reduzido conservam seu fluxo.

## Goal 09.6 — Conta e navegação institucional

Na v0.6.1, o destino institucional permanece no bloco Feedback de Sobre, disponível com e sem JavaScript. O aviso explica o uso dos relatos e oferece orientação a menores na leitura estática já vinculada ao formulário.

O Altar do Selo apresenta o vínculo atual e as ações disponíveis no momento em que o jogador abre Conta ou confirma a entrada em uma modalidade. A identidade e seus canais ficam no diálogo, e a modalidade escolhida aparece na entrada associada ao Portal. A exclusão de conta exige decisão explícita e mantém o foco inicial na ação segura. Os caminhos de Sobre, Créditos e Licenças ficam disponíveis na própria navegação, com o documento completo acessível pelo seu destino. O jogador controla o tempo de leitura dessas superfícies. As decisões e informações permanecem disponíveis em Normal, Rápida e Movimento Reduzido, inclusive com áudio mudo. Verificação e roteiro de homologação.

No Altar da Mensagem, o link junto à nota de privacidade abre o aviso completo no idioma ativo antes do envio. Sobre oferece o mesmo destino para consulta posterior. O aviso reúne dados, finalidade, retenção e canais de direitos em texto estático, com navegação por teclado, âncoras e tempo de leitura livre nos três modos, mesmo com áudio mudo e JavaScript desativado.

## Termos, privacidade e Feedback

Sobre reúne os links para os Termos e para a Política de Privacidade. A política de uso adulto permanece nos documentos. A entrada web abre o Portal diretamente. O Altar da Mensagem mantém a escolha expressa sobre a transferência internacional quando o envio a exige. Durante a troca de versões, a confirmação de idade aparece apenas após pedido da API legada, preserva o rascunho e aguarda novo envio manual. O foco vai para a primeira escolha pendente. A leitura fica disponível em Normal, Rápida e Movimento Reduzido com áudio mudo.

## Acabamento visual da v0.7.0

A chama do umbral complementa a mensagem existente. Violeta e ciano acompanham o carregamento, âmbar e dourado sinalizam a inicialização detectada, safira e prata acompanham a reconexão e carmesim sinaliza a falha confirmada. A mensagem conserva sua região acessível e as ações de recuperação permanecem disponíveis. Movimento Reduzido mantém a cor estática. A informação independe de áudio.

Os castiçais da mesa acompanham a atividade das alas. A faixa de prioridade continua responsável pelo texto da vez. As partidas atuais conservam a cera cheia e o tempo de decisão existente. A apresentação aceita valores confirmados de um cronômetro externo quando um modo futuro os fornecer.

As cartas vencedoras brilham apenas quando sua composição está em foco. O valor de Arcana e o custo continuam nos controles já visíveis. No Empório, a confirmação se fixa na oferta comprada e o saldo reage à atualização confirmada. Arrastar uma placa marca a origem e os destinos no próprio Grimório. A cenografia continua complementar nos três modos, inclusive com áudio mudo.

Durante uma troca de API, o Altar mostra a declaração de maioridade somente se a API antiga a exigir. A opção aparece junto ao consentimento do relato, antes do envio, com foco na primeira decisão pendente. A escolha aguarda a pessoa nos três ritmos, inclusive com áudio mudo. Durante a retomada, o mesmo rascunho e a mesma tentativa permanecem na aba. O estado de envio continua na região de resultado do Altar.

## Onboarding de Crônicas

O painel de prática apresenta a meta e a ação experimental antes da distribuição. A mesa e o Showdown preservam as regiões e os orçamentos estabelecidos de leitura. As orientações após o prólogo têm uma região de apoio nas câmaras e dispensa manual. A consulta do Códice permanece modal e devolve o foco à ação de abertura.

A introdução guiada usa um fólio persistente. A meta, a composição e a ação esperada aparecem antes de habilitar o controle. O contorno fica no objeto real. O texto de consequência só aparece após a apresentação do evento confirmado.

A prática aparece quando o cliente e o servidor a oferecem. Se a API anterior responder que a referência de combinações está ausente, a consulta mantém as regras disponíveis no mesmo Códice. Uma falha transitória conserva a ação de tentar novamente na própria seção. A consulta e o retorno ao acionador continuam manuais nos três ritmos, inclusive com áudio mudo.

## Correções da auditoria v0.7.0

A faixa de prioridade distingue uma ação disponível, a resolução em andamento e uma escolha obrigatória. Reação e seleção usam a área focal de decisão. Na falha de uma resposta de jogada, a recuperação consulta o estado confirmado antes de liberar outra ação. [Composição das faixas](DESIGN_SYSTEM.md#correções-da-auditoria-v070).

## Acontecimentos no Astrolábio

A ponte apresenta a ordem e reúne a leitura agrupada durante a reprodução. O passo manual usa os acontecimentos perceptivos para saltar micro-batidas internas. A fila automática, o orçamento de leitura, a Crônica e as janelas de decisão continuam vinculados aos eventos autorizados. O prólogo indica o passo exclusivamente no topo. [Refinamento v0.7.1](DESIGN_SYSTEM.md#refinamento-v071).

## Cenografia das câmaras narrativas

A luz reage ao cartão inspecionado. A decisão continua no cartão, com benefício, contrapartida, disponibilidade e foco nativo. No Santuário, a ordem da leitura e do teclado é Forja, Fonte e Relicário. A Forja mantém sua classificação segura e o texto de custo. O movimento ambiente cessa em Movimento Reduzido e a decisão independe de áudio. [Cenografia das câmaras](DESIGN_SYSTEM.md#câmaras-narrativas-da-v071).

## Miniaturas de cartas

Valor e naipe permitem reconhecer os descartes consultados e conferir as combinações no Showdown. A leitura acontece na própria carta e dura enquanto a consulta ou o veredito está aberto. Nos descartes, o valor no canto e o naipe central bastam para identificar a carta. No Showdown, as marcas de autoria continuam disponíveis junto de cada combinação. A consulta permanece manual em Normal, Rápida e Movimento Reduzido, inclusive com áudio mudo. [Proporções das miniaturas](DESIGN_SYSTEM.md#miniaturas-de-cartas).

## Preparo econômico da v0.8.0

O prêmio e a contrapartida ficam na ficha do contrato. As opções de serviço mantêm efeito, preço e disponibilidade na seção expansível do preparo. A Reserva pendente aparece antes do duelo em que produz efeito. Pular mantém seu ganho no controle de espólio. As dicas das câmaras indicam como comparar as opções quando a escolha está visível. A síntese no Códice fica disponível sob demanda. Essas escolhas esperam pela ação do jogador em todos os modos. [Preparo, contratos e espólio](DESIGN_SYSTEM.md#preparo-econômico-da-v080).
