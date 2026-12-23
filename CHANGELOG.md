# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.8.0] · Local homologation candidate

### Changed

- Journey rivals use calibrated R4 tactics after the introductory acts, with observed counterplay, distinct styles, and increasingly specialized Echo encounters.
- Optional contracts have no stake. Their bonuses require a tactical objective or a real disadvantage at the table.
- Expeditions unlock advanced acquisitions by route. Skipping spoils preserves liquidity, and preparation offers specialization, reforging, and optional late Vault exchanges.

## [0.7.3] · Compatibility candidate

### Fixed

- Saved Journeys resume with their rules, resources and pending choices during a compatible version change.

## [0.7.2]

### Fixed

- Discard details and the mobile Showdown scale suit symbols to fit the miniature cards and keep their ranks clear.

## [0.7.1]

### Changed

- The Codex gains an illustrated rules folio. Free Duel makes the win target and phases per hand clear. New players can see an invitation to Chronicles, and the introduction keeps its progress in one place.
- The phase controls step through complete events. The table gains a discard ledger, heraldic card markers and a disclosure for the rival's style.
- The Showdown leads with the verdict on mobile and uses two ownership markers to trace each shared card.
- The Archive, Altar, Rift and Sanctuary gain new scenery. The Sanctuary places the free Forge first, followed by the Fountain and Reliquary.

### Fixed

- The public Codex loads all 18 strategic powers before visitor entry and offers a retry if the catalog fails.
- The table keeps selection and defensive reactions reachable on narrow screens, and its priority display follows action availability.
- After a lost action response, the game checks the saved table before offering another action.

## [0.7.0]

### Added

- A guided Chronicles introduction now teaches hand composition, a first power, Codex consultation and the Showdown on the actual table, with opt-in, resume and skip controls.
- Optional guidance points to the relevant controls in the Core, 3+1+2 Draft, Map, Preparation, Rewards, Reliquary, Emporium, Events and Sanctuaries.
- The Codex illustrates hand ranking, suits, 2+3 hand composition and combat resources with game assets. Interactive comparisons use examples verified against the evaluator.

### Changed

- Integrated all twelve approved visual refinements. The threshold candle follows confirmed connection states and the two flank candles accompany the tabletop without a decision clock.
- Moved the Terms and Privacy Policy links into About and simplified web entry. Feedback preserves explicit international transfer consent and supports the temporary age confirmation requested by older API versions.
- Refined the guided Chronicles introduction into an integrated dark-fantasy onboarding experience featuring a Chronicles Threshold invitation and completion chamber (with unified topbar options and non-redundant headings), adaptive tabletop instruction scrolls anchored inside the duel arena, SVG brass beacon connectors, diegetic brass highlights, a topbar diamond progress track, a structured sanctuary options dialog, and harmonized Showdown mentor notes.

### Fixed

- Fixed post-prologue chamber guides failing to appear after restarting the Chronicles introduction or upgrading from earlier onboarding builds: restarting now clears `dismissed` chamber flags and `codexVisited`, legacy pre-v2 `localStorage` entries migrate cleanly (while preserving explicit `disabled` opt-out), and `ChamberGuideOverlay` resets step state and re-anchors across real chamber sub-renders.
- Corrected the guided onboarding explanation of `Concentrar` and `Foco` across PT-BR, EN, and ES-419 to match engine rules: `Concentrar` grants +1 Arcana without requiring Focus, and concentrating while holding Focus discards Focus unless a modifier preserves it.
- Fixed card indicator overlap when targeting or applying `Escudo` onto a newly unsealed (`Deslacrada`) card by suppressing transient bottom event tags during active target selection, offsetting stacked top badges, and preventing double rim borders.

## [0.6.2]

### Changed

- Staging uses reusable synthetic accounts to test hosted builds, renew sessions and reset journey progress.
- Release operators can inspect the deployed version and check schema compatibility, recovery and Feedback health without changing production.

## [0.6.1]

### Fixed

- About uses the official institutional address with and without JavaScript.
- The web edition asks players to declare that they are 18 or older before accepting the versioned Terms. The Terms and separate Privacy Policy are available in Portuguese, English and Spanish.
- Feedback uses a distinct consent step for international transfer when qualified for opening. Intake starts closed, reports expire after 180 days and optional contact stays disabled.

### Changed

- Journeys offer optional challenges with fixed bonuses and no Shard stake. In-progress contracts retain their duel and promised net reward, and previously paid stakes are restored when the save is updated.
- The web demo shows its provisional Brazilian age rating. The Terms retain the adult-only access policy.
- The versioned feedback consent and linked notice explain global edge processing, the US hosting region, and provider support operations in Portuguese, English and Spanish.
- The hosted feedback form has a separate production switch. Submissions and the optional contact field remain closed by default.

## [0.6.0]

### Added

- Added a private feedback flow for bugs, suggestions and opinions, with guest verification and a receipt. Intake starts closed. Goal 09.6 B1.
- Added the feedback privacy notice in Portuguese, English and Spanish, with the institutional email and direct access from Feedback and About.
- Added Credits and a contextual HTML license reader with direct links to complete legal documents and their original files. Goal 09.6.

### Changed

- Game, Account, and About share the browser language preference. Settings offers Automatic and remembers explicit choices through catalog failures, with English as the fallback. Goal 09.6 Phase A.
- The Portal loads the English game catalog on demand for other languages and offers a retry if the catalogs fail to load.
- Account uses the Altar do Selo. About and Credits use the approved institutional folios.
- Feedback uses the Altar da Mensagem. Its Portal link is in the upper utility bar beside Account.
- Every web entry uses the original detailed Arcane Poker crest as its favicon. Icon URLs change only when the corresponding image changes, so returning tabs can pick up the current crest even after an older version was cached.

## [0.5.5]

Performance & Runtime Optimization (Goal 09.5).

### Changed

- O Portal reaproveita a validação de prévias de snapshots idênticos no mesmo processo. A configuração de transação PostgreSQL usa duas trocas a menos.
- Em Passar de rotina no modo Normal, a mesa devolve o controle na transferência da prioridade ao trilho persistente, com leitura e efeitos anteriores preservados.

### Limitações conhecidas

- A primeira entrada ainda pode aguardar a retomada da API hospedada. A fluidez fora das sessões observadas depende das condições de navegação e hospedagem.

## [0.5.4] - 2026-12-11

Engineering Excellence (Goal 09.4).

### Added

- A versão do produto tem uma fonte única e projeções verificáveis. Os manifestos de novos builds e a API distinguem a versão do produto das versões de regras.
- A API e o proxy correlacionam requisições e registram tempos por estágio. A CI mede cobertura de linhas e ramos na execução existente com PostgreSQL descartável.
- O processo de release registra o par Pages/API verificado, permite retomar operações interrompidas e pode reconstruir o fallback a partir de um artefato privado conferido. A distribuição de código seleciona os arquivos públicos, registra digests e prepara o SBOM e a atestação.

### Security

- A leitura de checkpoints clássicos usa o modo restrito do PyTorch e preserva a compatibilidade com os valores históricos de arquétipo.
- A exclusão de conta usa uma transação com executor dedicado, bloqueia gravações concorrentes do titular entre instâncias e permite recuperar o resultado após perda de resposta ou reinicialização.

### Fixed

- O Duelo Independente retoma saves históricos do Grimório. Uma partida ilegível pode ser substituída após confirmação, com as outras modalidades acessíveis.
- O serviço separa limites de entrada para visitantes e jogadores autenticados. O proxy preserva a indicação de sobrecarga e o prazo de nova tentativa. A exclusão de conta devolve a conexão ao banco antes da chamada ao provedor de identidade.

## [0.5.3-goal09.3] - 2026-12-06

### Goal 09.3 — Publicado em 2026-12-06

- A beta web publicou a harmonia visual e funcional do Goal 09.3, incluindo o arraste integral do Grimório, a leitura 2+3 no Showdown e o acabamento HF-13.1.
- A página Sobre serve a licença PolyForm Noncommercial 1.0.0, o aviso histórico MIT e os créditos de terceiros. A distribuição source-available corresponde ao snapshot `0.5.3-source.3`. [Sobre](https://arcanepoker.pages.dev/about) · [Snapshot público](https://github.com/Gyliardson/arcane-poker-source/commit/5fcf0d4871b1bc9fdd20477b5a7c3d8ed6015da9).

### Goal 09.3 — HF-13.1

- Os botões esmeralda e carmesim derivam da matriz chanfrada dourada. As cores indicam ação primária, opção favorável ou escolha de risco, conforme o contexto.
- Os cards de Eventos e Santuários separam benefícios e contrapartidas da confirmação. [Design System](docs/DESIGN_SYSTEM.md).

### Goal 09.3 — Consolidação pós-homologação

- O Grimório aceita arraste por toda a placa no duelo independente, no preparo e na gaveta do mapa.
- A Proposta C integra o Showdown real com as combinações e o motivo autorizados pelo motor.
- Os botões da conclusão de ato seguem os eixos dos painéis em desktop.

### Goal 09.3 — Post-homologation artistic refinement (`HF-01` to `HF-12`)

- Refined `ChoicePicker` / `ChoiceDialog` (`HF-01`, `HF-02`) with context-fit modal proportions (`compact` 440px language sheet with engraved `PT`/`EN`/`ES` crests; `cards` 2-column suggested formation picker with real average Arcana cost and `4+2` miniature `PowerSigil` preview strip) while preserving full keyboard, touch, modality, and i18n contracts.
- Unified Grimoire Power Cards (`HF-03`, visual preparation for `HF-06`) across `GrimoireSetup`, `JourneyPrepScreen`, and the `JourneyMapScreen` drawer, eliminating the card-inside-card whitish inner box and double hover frame in favor of a single cohesive plate with recessed circular sigil well, subtle grip mark, and whole-card drag/drop target states ready for Codex's upcoming full-card drag-and-drop stage.
- Harmonized vertical edges (`0 px` top/bottom delta) between the Exploration Map canvas and Lateral Dossier (`HF-04`), between Merchant Powers+Relics shelves and Services Parchment across `standard`, `lean`, and post-purchase stocks (`HF-07`), and centered Victory/Defeat/Withdrawal onto a symmetric 50/50 split with row-aligned opening/final grimoire columns (`HF-12`).
- Removed the redundant orphan `Menu principal` topbar on Journey connection recovery (`HF-05`) and aligned loading/error thresholds onto a cohesive centered chamber preserving all retry and exit actions.
- Replaced generic risk dots in Events and Shrines (`HF-08`, `HF-09`) with bespoke octagonal arcane seals (`ChoiceRiskSeal`), unified chamfered double-beveled metallic craftsmanship across gold, emerald, and crimson CTA buttons (`HF-07`, `HF-08`, `HF-09`), and locked sibling choice card tracks via CSS `subgrid` across `pt-BR`, `en`, and `es-419`.
- Elevated the Act Complete next-domain parchment (`HF-11`) into a Travel Grimoire Page featuring `DomainWatermarkCrest`, editorial title/subtitle hierarchy, real next-domain law, and color-coded fragment/vitality callouts with zero invented data, fitting cleanly within `1366x820`.
- Built three fully rendered, interactive, QA-only Showdown proposals (`HF-10`: Proposal A — Horizontal, Proposal B — Vertical, Proposal C — Livre) under `frontend/qa/showdown/` sharing identical deterministic scenarios (`canonical`, `tiebreaker`, `final_victory`, `tie`), illuminated `2+3` Rule parchment disclosure, and `0` running animations under Reduced Motion without modifying `ShowdownVerdictModal.tsx` or production bundles. Post-homologation report.

### Goal 09.3 — Final functional refinement

- Added themed selection dialogs, keyboard navigation and independent Codex scrolling.
- Added medallion drag and drop to the Grimoire alongside its existing selection controls.
- Put the evaluator's deciding factor and both hands' used cards together in the Showdown, with the optional Grimoire choice before the detailed board.
- Refined recovery messages, the 16 px Arcane Transposition sigil and historical audio licensing notices.

### Goal 09.3 C.4.4 — Final artistic refinement

- Introduced a transversal adaptive spatial grammar (`PT-19`, `PT-15`) with fluid focused/wide stage tracks (`--vh-stage-focused`, `--vh-stage-wide`), stage-aligned topbar on desktop/ultrawide (`>= 960px`) preserving mobile wrap (`390x844`), optical vertical framing (~46% axis) across Journey chambers and the Cartographer's Atlas, and topbar-compensated centering for `ConnectionErrorPanel`.
- Elevated Exploration Maps (`PT-17`, `PT-18`, `PT-27`) with structurally distinct non-color domain architecture (Act I Gothic cloister arches & 8-point compass rose, Act II graduated brass astrolabe & inclined orbits, Act III jagged obsidian chasms & floating monoliths), double-stroke ley-lines with Reduced-Motion-safe exploration sparks and selection reticle, and a scannable fluid-width Parchment Dossier with framed chamber notes, labeled rival powers, and a `4+2` Grimoire separator.
- Upgraded the Merchant (`PT-21`) into an adaptive showcase layout (`layout-split` horizontal Felt/Velvet shelves beside Parchment Ledger, or `layout-single` multi-column services ledger) eliminating vertical imbalance across lean, standard, and services-only stocks without inflating cards.
- Unified Rewards and Reliquary (`PT-23`) into an equal-luminance walnut-obsidian Spoils Table family with a burnished-amber wash and inlaid vellum crystal pedestal for Provisions, removing visual bias against the other archetypes.
- Redesigned `ActSealArchArt` (`PT-29`) into a clear Gothic portal opening onto the next domain's horizon behind a cleanly parted circular Guardian Seal with a cracked crown, structured Act Complete into a `3+1+2` Grimoire Rack with circular relic sockets, reorganized Victory/Defeat/Withdrawal into a row-aligned side-by-side Initial vs. Final evolution ledger, switched `FragmentShardIcon` to surface-aware `currentColor` (antique bronze on parchment), and replaced generic triangle/`>>` CTA glyphs with cohesive arcane navigation icons (`PlayIcon`, `ChevronsRightIcon`). Final report and Codex handoff.

### Goal 09.3 C.4.3 — Comprehensive artistic refinement

- Refined Settings and Codex (`PT-01`) with balanced internal padding, recessed audio fader tray, walnut-and-brass sanctuary framing, and an integrated burnished-gold keyboard focus ring on `[data-dialog-focus]` headings.
- Elevated Starter Core selection (`PT-06`) and Initial Power Draft (`PT-04`) into paired Ivory Parchment crests/rules folios and Emerald Felt sockets while preserving 100% of the C.4.2 5-track `subgrid` alignment and mobile non-clipping contracts across `pt-BR`, `en`, and `es-419`.
- Redesigned the Exploration Map (`PT-05`) across all three domains (Emerald Cloister, Amber Observatory, Amethyst Abyss) and Chronicles into a domain-lit walnut Cartographer's Table with a larger map canvas, Warm Ivory Parchment Field Dossier, high-contrast walnut rival specimen card, zero empty CTA gap, and recessed Emerald Felt 3+1+2 Grimoire strip; fixed QA Lab direct act-2/act-3 map scenario relocation.
- Balanced Pre-Combat Preparation (`PT-08`) column geometry across Standard, Elite, and Guardian encounters, upgraded `.jrs-tag` (`APRIMORAMENTO`, `GUARDIÃO`, `CONTRAJOGO`) on parchment to high-contrast dark ink seals, sculpted brass relic sockets, removed dead vertical stretch in lean Merchant stock (`C3-06`), enriched Fractured Veil Rift SVG scenography, and aligned Victory/Defeat ceremony banners and cards. Coverage matrix and handoff.

### Goal 09.3 C.4.1 and C.4.2 — Interactive QA and playtest fixes

- Added a disposable local QA Lab with scenario entry, legal autoplay, checkpoints and a Windows launcher.
- Kept Showdown rules readable within the active verdict and aligned initial spell offers using content-driven tracks.
- Clarified the source-available licensing scope, preserved historic MIT and third-party notices, and added distribution checks. Playtest handoff.

### Goal 09.3 C.3 — Independent review

- Made the Grimoire medallion picker a modal with contextual focus restoration and one shared slot exchange.
- Kept compact reward choices and the merchant balance within their chambers, restored the candle sprite's native proportions and loaded journey styles with the journey.
- Preserved error-text contrast on parchment and restored touch access to the close buttons in compact Settings and Codex dialogs.
- Recorded the independent review and per-ID evidence coverage.

### Goal 09.3 C.1 e C.2 — Visual Harmony & Game UX Implementation

- Introduced the 7-material visual grammar (`tokens.css`, `visualHarmony.css`) and Portal-grade architectural SVG scenography (`ChamberScenography.tsx`) while preserving the Portal do Véu and Duel Table anchors intact.
- Redesigned Grimoire Setup and Journey Duel Preparation into paired Parchment Rival Dossiers and Emerald Felt workbenches, adding a click-to-open Visual Medallion Picker synced with accessible native controls.
- Rebuilt the Merchant as a 3-zone Arcane Emporium (Emerald Felt powers, Crushed Crimson Velvet relics, Warm Ivory Parchment services ledger) with a recessed hooded Merchant alcove portrait and localized section headers (`pt-BR`, `en`, `es-419`).
- Differentiated all 13 engine narrative events into 4 spatial and material families (Library Archive 46/54 desk, Basalt Altar corridor, Chapel Hearth & Spring Sanctuary, Fractured Veil Rift).
- Reworked Rewards into "A Mesa do Espólio" (4 physical object archetypes covering power, forged upgrade anvil, velvet reliquary, and parchment provisions voucher), Act Completion with a domain-reactive Shattered Seal Arch, and emotionally distinct Victory, Voluntary Return, and Defeat chronicles.
- Harmonized Account/Visitor modal (with semantic crimson destructive confirmation), Journey Restart confirmation, Veil Threshold loading and connection recovery panels, Settings, Codex, Dev Archive, and Classic Campaign screens with zero running CSS animations in Reduced Motion. Implementation report.

### Goal 09.3 C.0 — Integration readiness

- Kept recoverable action errors accessible inside blocking duel decisions and the journey map drawer.
- Added a reproducible review of the sealed visual baseline and a technical handoff for the artistic implementation.

### Goal 09.3 B.1 — Functional UX and accessibility

- Made the Portal’s modes and utilities reachable by touch in a narrow viewport and kept route captions inside the map.
- Applied native modality, keyboard focus containment and contextual focus restoration to settings, the Codex, account, the map drawer and duel overlays. Moved the equipped-power rules into a scrollable consultation.
- Added a localized confirmation before restarting a journey and exposed selected contracts and reaction context to assistive technology. Evidence and verification.

### Goal 09.2 — Editorial quality and localization

- Added Brazilian Portuguese, English, and Latin American Spanish catalogs, browser language detection, and an in-game language preference. [Localization and maintenance](docs/INTERNATIONALIZATION.md).
- Revised interface, combat, rules, and journey copy. Corrected the strategic duel phase order and Sealed Card opening in the Codex. [Editorial guide](docs/EDITORIAL_GUIDE.md).
- Added locale-neutral message keys to authorized game views and error responses. Catalog checks track coverage, ICU arguments, and source revisions. Integration evidence.

### Goal 09.1 — Production stabilization

- Emit web fonts as same-origin files under the existing Content Security Policy. Initialize Web Audio from a trusted browser gesture. Production verification.

### Goal 09 — Web beta preparation

- Added a web runtime with Supabase identity, transactional PostgreSQL saves and conditional game commands. The local JSON runtime remains available.
- Added the Portal account panel, a bounded connection screen, privacy and credits, and an HTTPS API proxy for Cloudflare Pages. The optional Google link preserves the visitor's own progress.
- Bounded web entry across browser tabs and session recovery, added timing for the first API request, and documented the desktop recommendation in the beta information page.
- Added a Render Free Blueprint and documented restricted deployment, quotas, deletion, backups and rollback. Web release status.

### Goal 08 — Production readiness

- Added an isolated profile for Expeditions, Chronicles and Independent Duel, with private preferences, progress and records. Development tools stay in the local profile.
- Added revision checks, versioned atomic snapshots, write-failure recovery and idempotent terminal records. The existing connection panel resumes the confirmed game state after an interrupted response.
- Split the frontend bundle by screen, included distribution notices and pinned the minimal runtime. NumPy and PyTorch remain available through the optional training profile. Configuration and release handoff.

### Goal 07.3 — Frontend stabilization

- Kept rival relics, statuses and power indicators within the rival HUD in crowded duels. Guardian rules and observed powers share a keyboard-accessible panel below the phase band.
- Applied preference changes immediately, saved them in the order entered, and restored the last confirmed state on a failed save.
- Extended Chromium coverage for real hit testing, dynamic resize, a smaller viewport equivalent to browser zoom, and a delayed settings response. Audit report.

### Goal 07.1 — Full Product Experience Overhaul, Macro UI Redesign & Cohesion Pass

- Overhauled the global meta-game atmosphere (`frontend/src/styles/overhaul.css`) to bring every non-duel screen into the candlelit dark-wood, emerald/amber/amethyst baize-felt, and cast-brass tabletop identity of the Duel Arena, with staggered entrance choreography (`anim-stagger-1..6`), tactile hover/selection feedback, and strict `0` running CSS animations under `Movimento Reduzido`.
- Redesigned `MainMenu.tsx` from a floating box into a full-viewport brass-framed sanctuary portal with a top 3-button utility ribbon, 3 expressive Mode Portal cards (`Expedições`, `Crônicas`, `Duelo Independente`), interactive candlelit astrolabe card diorama with 4 school seals, hover-reactive ambient illumination, and an engraved bottom campaign ledger fitting all 4 desktop resolutions with `0px` vertical overflow.
- Elevated `ArcaneMapCanvas.tsx` and `JourneyMapScreen.tsx` with integrated Act Roman crest ribbon, etched layer milestones (`ATO · I..IV · GUARDIÃO`), hover/selection ley-line route highlighting, visual 4-pip threat meter, and clickable Grimoire preview.
- Rebuilt `JourneyStarterDraft.tsx`, `JourneyPrepScreen.tsx`, `GrimoireSetup.tsx`, and `PowerCard.tsx` with a 4-step diamond draft track, 6-slot Grimoire formation dock, explicit **Active Combat (`3 Fixos + 1 Adaptável` on felt) vs Reserve Bank (`2 Reservas`)** architectural split, live average active Arcana curve, engraved empty relic sockets (`0/4`), and elimination of duplicate phase lists and truncated slot summaries.
- Resolved both Goal 07.1 blocking defects:
  - **`Poderes observados` (`GameTable.tsx`)**: elevated open popover stacking context above `.phase-header-band` (`z-index: 38/44`, zero `DESPERTAR` overlap) and redesigned into a structured `DOSSIÊ OBSERVADO` ledger with `X/6` counter, school-coded full-name rows, right-aligned temporal badges, and unknown-slot footer.
  - **Showdown Verdict Explanation (`ShowdownVerdictModal.tsx`)**: replaced the single cramped prose banner with a scannable `REGRA 2+3` seal, direct `VOCÊ vs RIVAL` hand/card comparison chips, separated `MOTIVO`/`DESEMPATE` verdict line, and on-demand `Regra` details fitting cleanly without inner scroll.
- Redesigned `JourneyRewardScreen`, `JourneyEventScreen`, `JourneyMerchantScreen` (balanced 4-column bazaar grid with `0px` overflow), `JourneyActCompleteScreen`, `JourneyEndScreen` (KPI strips + localized `core_id` via `arcaneText.ts`), and added live brass track fills to `SettingsModal.tsx` audio sliders.
- Captured reproducible Before/After proof (`scripts/capture_goal07_1_audit.mjs`, `scripts/build_goal07_1_comparisons.py`, 14 comparison boards + motion video/frames in `reports/goal07_1/`) and verified `202/202` pytest, clean `npm run build` (226 modules), and `41/41` Playwright E2E checks.

### Goal 07 — Product Experience, Artistic Identity & Visual Polish

- Consolidated 9 approved-with-caveat / unrated optional Goal 06.2 audio assets as provisional production defaults (`scripts/consolidate_goal07_audio.py`, preserving `showdown_lose__v062_csound_alt.ogg`, all 10 Goal 06.1 picks, 8 definitive cues, and 5 beds bit-exact).
- Built reproducible visual audit & asset comparison pipelines (`scripts/capture_goal07_audit.mjs`, `scripts/build_goal07_asset_sheets.py`, `scripts/build_goal07_comparisons.py`) spanning `1440x900`, `1366x820`, `1280x720`, `1024x768`, and `Reduced Motion`.
- Redesigned all 6 strategic power medallions (`investida_arcana`, `pacto_arcano`, `transposicao_arcana`, `catalisador`, `marca_do_destino`, `dissipacao`) across `48px`/`32px`/`16px`, refined classic medallions (`desorientar`, `silencio`, `escolha_arcana` 16x16, `icon-swords-sm.png`), and upgraded all 12 `ArtifactSigil` SVG relics and 10 cartographic `MapNodeSigil` medallions.
- Enhanced 5-phase duel table clarity and causal feedback: non-truncating `.alcove-label` UI typography, z-index stacking fixes (preventing mid-flip 3D cards and `.phase-header-band` from overlapping `.reaction-banner` or opened Guardian insignia rules), bespoke `TableVfxLayer` glyphs for all powers + Guardians, causal `catalisador`/`pacto_arcano`/`guardian_ability` VFX arcs, directional midpoint threat chevrons, and localized `'mark' | 'dispel' | 'transpose' | 'pact'` card animations.
- Elevated non-duel workbenches, progression screens, and ceremonies: transparent `<dialog>` 9-slice framing, redesigned `GrimoireSetup` workbench with `ArchetypeEmblem` rival dossier and recessed school-coded slots, custom brass `.audio-slider` controls in `SettingsModal`, harmonized buttons in `DevArchiveModal`, `arcaneText.ts` Portuguese label normalization, wrapped Merchant badges without overflow, Arcana cost crystals on Starting Core cards, risk-toned Event choice cards, Showdown hand vs final verdict tiers fitting cleanly at `1280x720`/`1024x768` without inner scrolling, and semantic Victory/Withdrawal/Defeat Expedition end tones.
- Verified `202/202` pytest, clean `npm run build` (225 modules), `41/41` Playwright E2E across all 12 specs, `37/37` zero-error `after` screens, living multilingual docs, and packaged `ArcanePoker-Goal07-ProductExperiencePolish.zip` into Downloads.

### Goal 06.2 — Complete Sonic Identity & Human Feedback Consolidation

- Preserved the owner's structured Goal 06.1 feedback untouched (`docs/feedback/arcane_poker_audio_feedback_v061_original.json`), consolidated and SHA-256-locked all **10 approved Goal 06.1 picks** in `docs/AUDIO_APPROVED_SELECTIONS.json` (promoting `phase_convergencia`, `phase_river`, `power_pacto_arcano`, and `pact_recovery` to `crystalline` by byte-copy), and built a full 91-asset remediation inventory (`reports/goal06_2/INVENTARIO_REMEDIACAO.md` & `.json`).
- Expanded the zero-truncation **Csound 6.18 + Python/SciPy** D-Dorian production pipeline across the catalog (Checkpoints 02–05), remediating **59 canonical assets** (`22` powers/resources/reactions, `14` cards/sealed/pass/grimoire/UI micro-interactions, `12` guardians/showdown/journey outcomes, `11` exploration/commerce/sanctuary/relics/forge) while preserving **all 22 locked Goal 06 assets bit-for-bit** (including 8 definitively approved foley/music/menu assets, 6 approved-with-caveat canonical assets accompanied by optional alternatives, 5 unrated ambient/music beds, and 3 unrated missing cues with optional candidates).
- Broke the Goal 06 `Jingle_Achievement_00.wav` reuse across `showdown_win`, `act_transition`, and `journey_voluntary_end`; explicitly remediated the `24.45 dB` cutoff cliff on `showdown_lose` via optional `v062_fix_tail` (`4.4 dB` cliff) while keeping the approved canonical file untouched; kept authentic commerce materiality for `merchant_enter/buy/sell` and real physical foley for cards/grimoire without unnecessary re-synthesis.
- Built an experimental, strictly non-promoted **Dynamic Menu Ambience** layer (`frontend/src/audio/DynamicAmbientLayer.ts` + 6 subtle one-shot details in `assets/audio_goal06_1_review/dynamic_menu/`) for A/B comparison against the preserved `ambient_menu.ogg`, plus authored the future adaptive music & real-context roadmap (`reports/goal06_2/PLANO_MUSICA_ADAPTATIVA.md`).
- Upgraded **Arcane Audio Lab (`/?view=audiolab`, v0.6.2)**: fixed the legacy `preferredVariant: 'ritualistic'` default bug, added JSON feedback import with schema/ID validation, separated historical Goal 06.1 notes from pending v062 evaluation, added 9 quick filters, real playback context cards with actual game screenshots (including honest legacy alias disclosure for `ambient_arcane_table` and standby note for `ui_hover`), one-click audition over `music_duel.ogg`, and 9 contextual gameplay simulators.
- Completed 91-asset acoustic validation, comparative waveform/RMS/spectrogram plots (`reports/goal06_2/plots/`), extended pytest + Playwright E2E regression suites, synchronized gameplay A/V captures, and an organized Downloads evaluation package.

### Goal 06.1 — Original Sound Design & Acoustic Quality Remediation

- Audited all 91 Goal 06 audio assets and proved exact pipeline truncations (`71/84` non-loop assets sliced pre-resample in `_load_src`, `13/84` truncated silently in `_mix_into`, `53/84` clipped by `_room_glue`'s 140 ms pad vs. 257 ms max reflection tap) plus verified the actual acoustic keys of approved music (`music_duel.ogg` in **D Dorian** `96.1%` diatonic with B natural; `music_exploration.ogg` in **C Natural Minor / Eb Major**).
- Built a zero-truncation offline production engine (`scripts/arcane_sound_engine.py`, `scripts/build_goal06_1_audio.py`) combining **Csound 6.18** physical modal/FM/pluck/`reverbsc` synthesis with Python/SciPy dynamic mixing and full FFT chamber convolution (zero runtime dependency).
- Redesigned 10 priority cues strictly in **D Dorian** with natural full-tail releases (reducing 30 ms abrupt energy cliffs from `22–29 dB` to `3.2–9.0 dB`): coherent 5-phase progression (`phase_revelacao`, `phase_convergencia`, `phase_ascensao`, `phase_river` [Destino], plus classic `phase_turn`), brief non-fatiguing priority cues (`turn_yours`, `turn_opponent`), and a coin-free unified ritual motif for `power_pacto_arcano`, `pact_recovery`, and `guardian_sacrificio`.
- Produced 3 artistically distinct candidate directions (`ritualistic` provisional default, `crystalline`, `atmospheric`) with 16-bit 44.1 kHz WAV reference masters and loudness-matched OGG review sets while preserving all **81 untouched/approved Goal 06 assets bit-for-bit** (`SHA-256` verified, including all ambiences, music tracks, `focus_gain`, `sealed_unseal`, and `power_escudo_arcano`).
- Built **Arcane Audio Lab (`/?view=audiolab`, `.\start-dev.ps1 -AudioLab`)** with 91-asset browsing/filtering/search, loudness-matched A/B playback (Current vs. Archived Goal 06 vs. 3 Candidates), independent Ambience/Music bed mixing, 5-Phase / Priority / Pacto sequence simulators, persistent owner ratings, and structured JSON feedback export.
- Upgraded `docs/AUDIO_PROVENANCE_MANIFEST.json` (`schema_version 1.1`), `docs/THIRD_PARTY_AUDIO_LICENSES.md`, `docs/SOUND_DESIGN_GUIDELINES.md`, `AGENTS.md`, `docs/DESIGN_SYSTEM.md`, comparative waveform/RMS/spectrogram plots (`reports/goal06_1/plots/`), and comprehensive Goal 06.1 technical & human-evaluation reports (`reports/goal06_1/`).

### Goal 06 — Professional Sound Design

- Replaced the 39 pure-DSP v0.5.0 sounds with 91 layered, room-glued, Vorbis-encoded OGG assets (`manifest.json`) grounded in 21 curated `CC0-1.0` and `CC-BY-3.0` foley/instrument libraries (`docs/AUDIO_PROVENANCE_MANIFEST.json`, `docs/THIRD_PARTY_AUDIO_LICENSES.md`) plus complementary D-Dorian/D-Minor harmonic layers generated cleanly via `scripts/build_sound_design.py`, while archiving historical v0.5.0 assets in `assets/audio_legacy_v050/`.
- Delivered distinct sonic identities across all 18 Arcane Powers, all 6 Guardians (`StepEventDTO.guardian_ability_id`), the 5 duel phases, `Carta Selada` unseal ceremony, Showdown verdict/reveal, and the full Roguelike Expedition/Chronicle progression (Map, Travel, Merchant, Sanctuary, Events, Relics, Upgrades, Wagers, Act Transitions, Victory/Defeat).
- Upgraded `AudioEngine.ts` with a dual-bus dynamics compressor + brickwall limiter (`-1.2 dBFS`), priority voice stealing (`MAX_CONCURRENT_SFX = 16`), round-robin high-frequency foley pools preserving canonical telemetry, seamless crossfaded multi-domain ambiences (`ambient_menu`, `ambient_emerald`, `ambient_amber`, `ambient_amethyst`), an independent optional `music_volume` channel (`music_exploration`, `music_duel`) persisted in `UserSettings` & `SettingsModal`, and removal of UI+SFX click collisions on direct duel actions.
- Codified permanent sound design governance in `docs/SOUND_DESIGN_GUIDELINES.md`, cross-linked in `AGENTS.md`, `DESIGN_SYSTEM.md`, and `COGNITIVE_UX_GUIDELINES.md`, alongside automated integrity (`tests/test_audio_assets.py`), Playwright runtime (`frontend/e2e/sound-design.spec.ts`), and before/after synchronized A/V validation (`reports/goal06/VALIDACAO_E_METRICAS.md`).

### Goal 05 — Strategic Intelligence and Ecosystem Balance

- Added a local, masked PPO environment for complete strategic MD5 duels, with authorized observations, reserve choices, versioned checkpoints and reproducible CPU resume.
- Compared the strategic pilot with the Goal 04 heuristics, random and passive opponents, and strategic checkpoints across an independent 8-policy round-robin matrix. The pilot remains available in the development CLI while Journeys use the eight heuristic styles with fallback protection.
- Added orthogonal competence levels (`iniciante`, `tatico`, `veterano`) preserving all eight decision styles, softening the introductory Claustro curve in Chronicles and scaling Act progression in Expeditions.
- The Journey Merchant preserves currency and free rerolls when a refresh would reveal no different offer. The reason appears in the merchant's action area.

### Goal 04 — Guardians, Chronicles & Endless Challenges

- Eight rival decision styles use authorized cards, Arcana, score and observed powers to adjust casting, defense and reserve swaps. Nine elites combine upgrades and artifacts with visible preparation advice.
- Six Guardians have bounded signatures with distinct triggers and counterplay. The opponent crest shows whether the signature is available this hand.
- Expedition domains rotate encounter conditions and veteran formations after the opening cycle. Routes stay procedurally extensible and retain voluntary conclusions.
- The First Crossing now spans the Claustro, Observatório and Abismo, with four MD5 duels on the shortest winning route. Earlier Chronicle saves retain their original ending.
- New journey saves enable the private top-or-bottom choice in Precise Transmutation. The primary launcher checks the menu, journey and laboratory routes before opening the browser.

### Goal 03 — Arcane Exploration, Procedural Worlds, Chronicle I & Navigation Consolidation

- **Authoritative Branching Map Engine & Procedural World Generation (`map_models.py`, `map_generator.py`, `enemies.py`)**:
  - Evolved `JourneyNode` and `JourneyStage` (`MAP`, `ACT_COMPLETE`, `VOLUNTARY_END`) with 10 node kinds (`duel`, `elite`, `boss`, `merchant`, `sanctuary`, `event`, `relic`, `preparation`, `mystery`, `challenge`), strict backend-enforced path connectivity, anti-spoiler visibility sanitization, and non-revisitable completed nodes.
  - Added deterministic per-seed 5-layer planar DAG generation (`generate_procedural_act_map`) across unbounded Acts rotating three themed Domains (**Claustro de Esmeralda**, **Observatório de Âmbar**, **Abismo de Ametista**) with `[2, 3]` mandatory combats per route, plus the hand-crafted 9-node **Crônica I: A Primeira Travessia** (`build_chronicle_act_map`).
- **Strategic Event Catalog, Multi-Act Expedition Continuity & Personal Records (`events.py`, `rewards.py`, `records.py`, `journey_manager.py`, `journey_routes.py`)**:
  - Implemented 10 curated strategic Events (map reveal, path shortcuts, ethereal layer bridges, voluntary sacrifices, conditional bounties, artifact swaps, and rival pressure tradeoffs) alongside Sanctuary, Preparation Altar, Relic Chamber, and Chronicle I Archive encounters.
  - Isolated concurrent saves for **Expedições** (`active_expedition.json`), **Crônicas** (`active_chronicle.json`), and **Campanha Clássica** (`active_run.json`), added seamless Act N -> Act N+1 progression preserving the player's build, and created idempotent local Personal Records (`expedition_records.json`) separating voluntary Act-clear exits from defeats.
- **Cartographic `Pixel Arcano Clean` UI & Menu Consolidation (`ArcaneMapCanvas.tsx`, `MapNodeSigil.tsx`, `JourneyMapScreen.tsx`, `MainMenu.tsx`, `DevArchiveModal.tsx`)**:
  - Built an atmospheric brass-framed cartographic map canvas with domain-specific engraved SVG watermarks, 10 bespoke node medallions, directional ley-line chevrons, animated travel token, keyboard Arrow/Enter navigation, `Movimento Reduzido` (`0` animations), and a docked Cartographer's Dossier + inline Grimoire & Relics drawer.
  - Consolidated the Main Menu around **Expedições**, **Crônicas**, and **Duelo Independente**, grouping Classic Campaign and diagnostic labs into **Arquivo & Dev** (`DevArchiveModal`).
- **Isolated `Transmutação Precisa` Pilot (`actions.py`, `variants.py`, `lab/engine.py`, `GameTable.tsx`)**:
  - Added an isolated, default-off (`transmutacao_precisa_scry_pilot = False`) candidate refinement allowing `Transmutação Precisa` to keep or send the observed top-deck card to the bottom during spell resolution (`docs/TRANSMUTACAO_PRECISA_INVESTIGATION.md`).

### Goal 02 — P03 Homologation & Experimental Roguelike Progression/Economy (P04/P05)

- **P03 Strategic Duel Homologated (`backend/arcane_poker/lab/`, `MainMenu.tsx`, `StrategicLabScreen.tsx`, `ShowdownVerdictModal.tsx`)**:
  - Promoted the 6-slot (`3+1+2`) Strategic Duel with all 18 powers, Investida V2, MD5, 5 phases, Sealed Card, `2+3`, persistent Arcana, and reusable `Concentrar` to the primary clean experience (`Jogar Duelo Estratégico` / `/?view=grimoire`), separating diagnostic selectors/seeds into `/?view=grimoire-lab` while preserving Classic Campaign and historical P02/lab saves.
  - Replaced the 2-hand adaptation cooldown with optional free per-hand adaptation after any completed hand (including ties), preserving historical `lab-p03:4` compatibility for legacy sessions.
  - Redesigned Showdown adaptation discovery with an always-visible recessed `grimoire-adaptation-panel` (replacing the collapsed `<details>` foldout) that stages reserve picks without advancing immediately.
- **P04 Roguelike Build Progression, Artifacts & Upgrades (`backend/arcane_poker/progression/`)**:
  - Added 8 coherent 3-power Starting Cores and a deterministic 4-step guided initial grimoire draft (`starter.py`).
  - Added 12 distinctive Passive Artifacts (`artifacts.py`, max 4 equipped, zero duplicates, global 7 Arcana cap) compiled into deterministic per-seat `SeatBuildModifiers` (`modifiers.py`) and integrated cleanly across `LabMatchEngine`.
  - Added strategic upgrades across all 18 active powers (including 2-path branching specializations on 6 flagship powers) plus 4 permanent Build Capacity Upgrades (`upgrades.py`).
- **P05 Multi-Axis Rewards, Expanded Collection & Monetary Economy (`inventory.py`, `rewards.py`, `economy.py`, `merchant.py`, `journey_manager.py`, `journey_routes.py`, `JourneyScreen.tsx`)**:
  - Decoupled expanded run power collection (max 12) from the active 6-slot duel grimoire with out-of-duel swapping, selling, 4-axis post-duel rewards, bounded anti-waste rerolls (max 2), and safe skipping (`+15 Fragmentos`).
  - Introduced `Fragmentos Arcanos` run currency distinct from in-duel `Arcana`, transparent optional Risk Contracts, between-acts Sanctuary choices, atomic Merchant buy/sell/reroll operations, and a playable 7-node experimental journey (`/?view=journey`).

### P03.4 integrated playtest candidate

- The Strategic Duel offers eight suggested formations, a reproducible open-seed mode and 18 powers in a six-slot grimoire.
- Added Investida V2 at 1 Arcana in Despertar and 2 in Revelação, with a mandatory replacement and an authorized top-deck prediction. The original Investida and isolated prices for Oráculo and Âncora remain selectable.
- Updated rival decisions for preparation, observed threats, physical swaps, resource carryover and reserve adaptation. Added paired telemetry and a playtest guide.
- Synchronized the Sealed Card indicator, corrected the Escolha Arcana cast count and kept the four-power dock stable during defense.

### P03.2C experimental

- Added Transposição Arcana to complete the 18-power catalog. It swaps physical cards of the same rank during Convergência or Ascensão and costs 3 Arcana once per hand.
- The defense prompt offers the applicable wards for one payment. The public result shows the new community card, and each player retains the predictions and reads supported by their own information.

### P03.2B experimental

- Added Pacto Arcano, Marca do Destino and Dissipação to the Strategic Duel. The new rules profile tracks the scheduled Arcana credit, pending marks and individual removable effects in replay.
- Added power medallions, card and Arcana indicators, and a manual effect selector. Previous grimoire saves retain their recorded catalog.

### P03.3 experimental

- Added the Strategic Duel with a versioned six-power grimoire, four active slots, two reserves and optional adaptation between hands.
- Added private confirmations, a two-hand lock after a swap, deterministic recovery and a rival dossier with observed-power history.
- The Power Lab now lets players replace a power directly in its slot. The P02 duel, classic campaign and historical lab saves retain separate entry points.

### P03.2A experimental

- Added a versioned Power Lab with playable Investida Arcana and Catalisador, a P02 control and isolated cost conditions.
- Added viewer-scoped threat announcements, private pending choices and an explicit open-reproduction mode. The experimental save keeps its rules and resumes pending decisions.
- Kept the P02 duel and Classic Campaign on their existing rules and save files. Added paired simulations and a physical-card specification for Transposição Arcana.

### Strategic Power Design P03.1 (experimental) - 2026-11-25

- Documented the twelve powers in the five-phase duel, a proposed eighteen-power catalog, and the approved six-power grimoire with three fixed, one adaptable and two reserve slots.
- Added reproducible P02 baselines for resource use, casting opportunities and defensive reactions by matchup. The experimental proposals are specified for review and the playable rules remain P02. Review package.

### Duel Structure & Arcana Economy P02 (experimental) - 2026-11-25

- The primary Arcane Duel uses MD5. Tied hands give no wins. The duel ends drawn after eight hands if neither side reaches three wins.
- Both sides start a duel with 4 Arcana, carry their remainder into the next hand and recover up to 3 within a capacity of 5. Concentrar is reusable and spends any active Foco in the recommended profile.
- The main duel and variant lab have independent saves. Historical lab sessions keep their original settings. Reloading a newly dealt hand restores its opening balance and opponent RNG.
- The lab compares MD3 and MD5, Arcana reset and carryover, and three concentration rules. The scoreboard and Arcana Conduit show the active format and effective recovery. The opponent policy accounts for future balances and risk of elimination.

### Artistic Evolution P01.2 (experimental) - 2026-11-24

#### Added
- **Consolidated Primary 5-Phase Duel Experience & Separated Variant Lab (`App.tsx`, `MainMenu.tsx`, `StrategicLabScreen.tsx`)**:
  - Elevated the human-approved 5-phase structure (`Despertar -> Revelação -> Convergência -> Ascensão -> Destino`, 3 private cards with 1 Sealed Card opening at Convergência, 2->6 community cards, exact `2+3`, reusable powers, preserved reaction windows) to the clean primary CTA **`Jogar Duelo Arcano`** (`/?view=duel`), with a clean player-facing topbar (`Grimório`, `Regras`, `Novo Duelo`, mute, `Opções`) and zero hypothesis-comparison clutter.
  - Preserved the stable `v0.5.3` campaign (`Campanha Clássica`, saves, rules) untouched and separated all P01/P01.1 comparative variants, toggles, scenarios, and telemetry into **`Laboratório de Variantes (P01)`** (`/?view=lab`).
- **Diegetic Sealed Card Artifact & 3D Unseal Ceremony (`SealedCardOverlay.tsx`, `PlayingCard.tsx`, `TableVfxLayer.tsx`, `animations.css`)**:
  - Crafted velvet binding shroud, crossed gilded amethyst straps, corner clasps, 3-layer octagonal wax seal with rotating micro-rune halo, inset `Selada` crest, and golden-seam imminent glow in `Revelação`.
  - Added true 3D unseal flip (`perspective(720px)` + outer `sealedCardLift` preventing mirrored backface leakage) with radial wax-fracture SVG burst (`sealed_unseal`), synced local audio, `computeReadingBudget` timing, and transient `Deslacrada` tag replacing the permanent `3ª ABERTA` pill.
- **Illuminated Phase Astrolabe, Grimoire Spell Plates, Carved Resources & Showdown 2+3 Tribunal (`PhaseAstrolabeTrack.tsx`, `PowerCard.tsx`, `ShowdownVerdictModal.tsx`, `GameTable.tsx`)**:
  - Replaced plain phase pills and ASCII `*` markers with bespoke geometric phase emblems, lit/unlit brass conduits, progressive 5-phase tabletop vignettes (`atmo-despertar`..`atmo-destino`), and recessed felt card alcoves with non-truncated labels.
  - Redesigned duel dock powers as Illuminated Grimoire Spell Plates with medallion sockets, faceted crystal cost sockets (emerald Focus strike-through discount / ruby unaffordable), reusable cast echoes (`x1`, `x2`), and compact single-row **Phase Constellations** (-92% arena chip clutter).
  - Added carved obsidian-and-brass **Arcana Crystal Conduit Tray** (`my-arcana` VFX anchor for `Concentrar` channeling ring), opponent Arcana diamond pips, heraldic Scoreboard victory pips, carved **Discard Reliquary**, `2+3` formula pip **Hand Evaluation Plaque**, elevated **Arcane Scry Lens**, single-row crimson **Defensive Reaction Ribbon**, and **Showdown 2+3 Tribunal** with explicit `2 Priv. + 3 Mesa` recipes and dual-owner community board pips (`Você` / `Rival` / `Ambos`).
- **Permanent Artistic Governance, Future Game Design Roadmap & E2E Coverage (`AGENTS.md`, `docs/DESIGN_SYSTEM.md`, `docs/GAME_DESIGN_GUIDELINES.md`, `docs/COGNITIVE_UX_GUIDELINES.md`, `docs/ARTISTIC_EVOLUTION_P012.md`, `frontend/e2e/artistic-evolution.spec.ts`)**:
  - Incorporated permanent artistic governance principles into `AGENTS.md` and `docs/DESIGN_SYSTEM.md`, registered future roguelike Arcana economy progression and experimental variants as alternate modes in `docs/GAME_DESIGN_GUIDELINES.md` (without fixing numeric values), and added Playwright E2E regression tests (`artistic-evolution.spec.ts`).

### Strategic Lab P01.1 (experimental) - 2026-11-24

- Hybrid variants allow repeat casts by default. Individual and global limits can be restored independently in the lab. Original retains the v0.5.3 limits.
- Added the Concentrar, Presságio and Transmutação scenario and a paired benchmark with a pass-only reference for each deal.
- The Windows launcher reserves the port and verifies the local lab before opening the browser. The frontend can reconnect and read the active session after a connection failure.

## [0.5.3] - 2026-11-24

### Added
- **Centralized Cognitive Reading-Time Budget & Permanent Reading-Pace Settings (`frontend/src/config/cognitiveTiming.ts`, `tableChoreography.ts`, `GameTable.tsx`, `SettingsModal.tsx`)**:
  - Replaced scattered temporary-text dwell timings with a single centralized model (`computeReadingBudget`) factoring message length, semantic complexity, player familiarity, visual animation competition, eye-gaze shift, persistent fallbacks, and self-initiation — explicitly excluding entrance settling (`enterUnreadableMs`) and exit dissipation (`action_close`) from steady legible time while keeping card/VFX kinematics decoupled in `pacingConfig.ts`.
  - Added three permanent reading-pace settings in `Configurações -> Ritmo de Leitura` (persisted via `localStorage` without overwriting player preference): **`Moderada`** (`15.5 cps` base), **`Confortável`** (`13.0 cps` base), and **`Deliberada`** (`10.8 cps` base), alongside preserved `Rápida` (`48.0 cps`) and `Movimento Reduzido` modes.
  - Added player pacing agency controls following Xbox Accessibility Guideline 116: **`Pausar`/`Retomar`** (`P`), **`Passo >`** (`ArrowRight`/`N` when paused), and **`Avançar >>`** (`Space`), plus runtime exposure telemetry (`window.__arcaneCognitiveTelemetry`).
- **Permanent Cognitive UX Governance & Regression Prevention (`AGENTS.md`, `docs/COGNITIVE_UX_GUIDELINES.md`, `tests/test_cognitive_ux_governance.py`, `frontend/e2e/cognitive-ux.spec.ts`)**:
  - Created auto-discovered root governance file `AGENTS.md` and living guideline manual `docs/COGNITIVE_UX_GUIDELINES.md` (cross-linked with `docs/DESIGN_SYSTEM.md`) grounded in verifiable reading/perception literature (Brysbaert 2019, Rayner & Reichle 2010, Szarkowska & Gerber-Morón 2018, Netflix PT-BR Timed Text Style Guide, Zacks et al. 2007, NN/g, Mayer, XAG 116) and distinguishing permanent principles from adaptable numeric parameters.
  - Added 5 static governance tests (`tests/test_cognitive_ux_governance.py`) and 3 Chromium E2E cognitive UX tests (`frontend/e2e/cognitive-ux.spec.ts`) validating single priority ownership, zero forbidden internal jargon or diagnostic lab UI, `<= 2 px` vertical layout shift, monotonic `Moderada < Confortável < Deliberada` settings with reload persistence, pause/step/skip agency, static Reduced Motion persistence, and 4 supported resolutions.
  - Published full video diagnosis, information inventory (`A–G`), redundancy matrix, before/after text audit, and instrumented metrics in `docs/COGNITIVE_UX_V053.md`.

### Changed
- **Single-Source Regional Information Architecture (`GameTable.tsx`, `TableTransitionLayer.tsx`, `SpellCastCallout.tsx`, `stepEventFormatters.ts`)**:
  - Elevated the owner-approved brass **`PriorityHorizonRail`** to the sole canonical priority text indicator across `Normal`, `Rápida`, and `Movimento Reduzido` (rendering statically with `0` running CSS animations in Reduced Motion).
  - Removed redundant competing indicators (`opp-active-beacon` `AGINDO`, duplicate `my-active-beacon` `Sua Vez`, `turn-status-chip` `Ação atual:` / `Transição da Mesa` / `Nova ação`, `opp-action-bubble`, `deck-notice-pill`, and duplicate lower callout echo).
  - Replaced unreadable sub-fixation chained-action flashes (`VESPERA ENCADEIA AÇÃO · 2ª ação na fase`, `167 ms` in `v0.5.2`) with a calm non-verbal crest/horizon pulse (`opp_chain_step`), and refined all temporary callouts into concise natural Portuguese sentences (e.g., `Vespera usou Presságio.`, `Você usou Olho Arcano. / Revelou 7♣`, `Turn: 6♠`).

### Fixed
- **Zero Horizontal Programmatic Scroll & Zero Vertical Layout Shift (`screens.css`, `PowerCard.tsx`)**: changed `.poker-arena` from `overflow: hidden` to `overflow: clip` to prevent programmatic horizontal scroll drift during off-screen card deals, fixed `.phase-status-strip` `min-height: 26px`, stabilized `.powers-dock .power-card.compact` heights across idle/playback transitions (`<= 2 px` shift while keeping `dockBottom <= 720` on `1280x720`), and resolved player `Olho Arcano` card-reveal detail (`ev.new_card`).

### Unchanged (Preserved Constraints)
- Kept `RULES_VERSION = "1.1.0"`, all 12 powers, rules, costs, RNG, opponent AI, PPO training/checkpoints, `data/` saves, `Pixel Arcano Clean` art direction, approved animations/VFX, and all 39 local OGG audio assets intact with zero backend delays.

## [0.5.2] - 2026-11-24

### Added
- **Perceptual Visual Transitions, Action Boundaries & Diegetic Tabletop Staging (`TableTransitionLayer.tsx`, `pacingConfig.ts`, `tableChoreography.ts`, `GameTable.tsx`)**:
  - Added three comparative transition architectures (`dir_a_discreet`, `dir_b_heraldic`, `dir_c_spotlight_stage`) benchmarked against `v051_baseline` across deterministic Chromium captures, adopting **`dir_c_spotlight_stage`** as the default `v0.5.2` presentation.
  - Added GPU-interpolated tabletop lighting washes (`.arena-lighting-rig` replacing non-animatable `background-image` snaps), progressive Flop/Turn/River/Showdown edge vignettes, subtle inactive-zone receding focus veils (`.stage-focus-veil`), and a diegetic brass **Priority Horizon Rail** (`PriorityHorizonRail`) anchored strictly along `.player-zone`'s top divider seam across all supported resolutions (`1440x900` to `1024x768`).
  - Added explicit **Visual Action Closure & Dissipation** (`action_close` with `anim-callout-exit` and `.vfx-beam-exiting`) followed by calm neutral tabletop exhale (`neutral_rest`), plus automatic cleanup of stale opponent callouts/bubbles when priority settles on the player.
  - Added **Macro Phase Ceremonies Without Spoilers** (`phase_intro` -> `phase_reveal` for `Turn` and `River` with golden empty-slot anticipation `.slot-anticipating`; `showdown_intro` -> `showdown_reveal` flipping hidden opponent hole cards before displaying any verdict text or score jump).
  - Added distinct **Consecutive Opponent Action Cadence** (`opp_chain_step`) so chained opponent actions (e.g., `Presságio` -> `Silêncio`) separate cleanly without falsely re-announcing a new opponent turn or re-playing `turn_opponent.ogg`, and guarded instant-prep `Presságio` against spurious `Sua Vez` re-announcements.
  - Added Playwright E2E regression suite (`quality-and-powers.spec.ts` test 7) verifying clean resting table after opponent sequences, consecutive-action audio/visual separation, non-spoiling Turn/Showdown ceremonies, instant-prep `Presságio` priority preservation, and zero dock clipping at `1366x820` and `1280x720`.
  - Documented diagnosis, cognitive references, A/B/C experiments, and selection rationale in `docs/TRANSITIONS_V052.md`.

### Fixed
- **Zero Dock Clipping & Layout Stabilization (`screens.css`, `GameTable.tsx`)**: reserved fixed-height `.focal-stage-lane` and `.pass-hint-note` placeholder space, kept `Avançar >>` stably pinned in `.phase-status-strip`, and prevented `.player-hand-bar` from wrapping onto two rows when `Foco Ativo` and `Silenciado` badges appear simultaneously (`0` dock clips across all desktop viewports including `1280x720`).

### Unchanged (Preserved Constraints)
- Kept `RULES_VERSION = "1.1.0"`, game rules, costs, powers, RNG, opponent AI, PPO checkpoints, `data/` saves, `Pixel Arcano Clean` art direction, speed modes (`Normal`, `Rápida`, `Movimento Reduzido`), Space/button skip, and all 39 local OGG audio assets intact.

## [0.5.1] - 2026-11-24

### Added
- **Centralized Temporal Pacing Architecture (`frontend/src/config/pacingConfig.ts`)**:
  - Centralized all sequence beat timings (`PacingBeatsConfig`) and CSS motion tokens (`MotionCssTokens` mapped via `getTableMotionCssVars`) across `Normal`, `Rápida`, and `Movimento Reduzido`, allowing sustainable single-source calibration across presets (`alt_a_dwell_only`, `alt_b_choreographed`, `alt_c_deliberate`).
- **Selective Opponent Anticipation, Causal Impact Segmentation & Breathing Intervals (`tableChoreography.ts`, `TableVfxLayer.tsx`, `GameTable.tsx`)**:
  - Segmented enemy spell sequences (`opp_intent` crest charge -> `spell_launch` aiming sightline prior to card/board state mutation -> `spell_impact` resolve beam & consequence dwell -> inter-action `breath` pauses -> `handoff_pause` + golden sweep).
  - Connected opponent turn-entry audio (`turn_opponent.ogg`) cleanly to `opp_intent` (with safe volume attenuation) and `power_started.ogg` to defensive reaction announcements.
  - Added neutral easing curve (`cubic-bezier(0.16, 1, 0.3, 1)`), SVG `pathLength={100}` normalized beam draw, inline `Avançar >>` playback skip visibility across neutral/anticipation beats (`0` visibility flicker), and `docs/PACING_V051.md` diagnosing `v0.5.0` vs `A/B/C/v0.5.1`.
  - Added Playwright E2E temporal regression (`quality-and-powers.spec.ts` test 6) verifying rival anticipation ordering, safe `Space` skip without dropping reaction windows, post-flip Showdown audio timing, neutral Showdown turn chip state, and `Rápida` speed parity.

### Fixed
- **Premature Showdown Audio Bug (`GameTable.tsx`)**: eliminated eager synchronous execution of `showdown_win`/`showdown_lose` on the first HTTP arrival render (`useLayoutEffect` + `processedSeqState`), ensuring Showdown audio verdicts fire only after hidden opponent cards physically flip face-up (`+1531 ms` to `+1553 ms` post-`card_flip` vs `-923 ms` to `-1150 ms` early in `v0.5.0`).
- **Showdown Neutral Turn Highlight & Instant Action Callout Flicker (`GameTable.tsx`)**: prevented `showdown` and `hand_start` events from spuriously highlighting `zone-active-opp` / `opp-turn` during pre-reveal, and cleared stale `eventPill` callouts on new player clicks.
- **Fast-Mode VFX Timing Scaling (`animations.css`, `TableVfxLayer.tsx`)**: replaced hardcoded beam cleanup timers (`950 ms` / `420 ms`) and hardcoded CSS animation delays (`120 ms` / `140 ms`) with `MotionCssTokens`-scaled variables so `Rápida` mode preserves full trajectory arrival.

### Unchanged (Preserved Constraints)
- Kept `RULES_VERSION = "1.1.0"`, game rules, action economy, RNG, 12-power balance, opponent AI strategic behavior, PPO checkpoints, `data/` saves, approved `Pixel Arcano Clean` art direction, and all 39 local OGG audio assets intact.

## [0.5.0] - 2026-11-24

### Added
- **Table-Integrated Spatial Choreography & `TableVfxLayer` (`frontend/src/components/TableVfxLayer.tsx`, `SpellCastCallout.tsx`, `utils/tableChoreography.ts`)**:
  - Replaced the cluttered multi-pill `.causal-summary-strip` ("second Chronicle") in `Normal` and `Rápida` modes with direct spatial tabletop storytelling (**Origin -> Spell Crest -> Arcane Vector -> Localized Target Impact -> Control Transfer**), while preserving concise accessible summaries in `Movimento Reduzido` with zero running CSS animations.
  - Added dynamic SVG arcane trajectories anchored to real tabletop elements (`opp-crest`, `my-hero`, `opp-card-*`, `my-card-*`, `comm-card-*`, `deck`, `discard`, `opp-powers`) including bespoke conduits per power (sapphire scrying sightline & iris for `Olho Arcano`, golden alchemy arc for `Transmutação`/`Escolha Arcana`, sweeping destiny wave for `Reescrever Destino`, reverse sepia ribbon from discard for `Eco do Passado`, celestial deck orbit for `Presságio`/`Oráculo`, jagged amethyst bolt for `Desorientar`, crossed-seal suppression wave for `Silêncio`, dual-medallion prismatic refraction for `Espelho`, emerald/gold mid-air intercept barriers for defensive reactions, and live crimson threat tether during reaction windows).
  - Added active-region tabletop illumination (`.arena-focus-opp` / `.zone-active-opp` vs `.arena-focus-me` / `.zone-active-me` / `.arena-focus-reaction`), a subtle golden control-handoff sheen when priority returns to the player, silenced-dock visual containment (`.dock-silenced`), miniature parchment spectral top-deck previews for `Presságio`/`Oráculo` (`deck-scry-mini-card`), and dramatic **pre-Showdown live table reveal** (opponent hole cards flip face-up in place on the felt with winning-5 golden shimmer before opening the Showdown Verdict overlay).
- **Complete Local Sound Design & Web Audio System (`scripts/generate_audio_assets.py`, `frontend/public/audio/`, `frontend/src/audio/AudioEngine.ts`)**:
  - Synthesized and mastered **39 original stereo local OGG Vorbis audio assets** (`frontend/public/audio/manifest.json`, 100% original procedural DSP — physical cardstock/felt foley, Karplus-Strong plucked strings, inharmonic modal bells/metals, stereo room reverb, and a seamless 28s D-Dorian tabletop ambience loop; MIT licensed, zero external runtime dependencies).
  - Built `ArcaneAudioEngine` with autoplay gesture unlock, separate SFX and Ambient buses, `DynamicsCompressorNode` anti-clipping protection, voice polyphony cap, organic pitch micro-variation, tab-visibility ducking, and strict synchronization to `PlaybackQueue` visual beats (never firing on raw HTTP arrival).
  - Added persistent audio settings (`master_volume`, `sfx_volume`, `ambient_volume`, `muted`) across backend `UserSettings` (`store.py`, `schemas.py`, `session.py`, `app.py`), `SettingsModal` (sliders + mute + test button), and 1-click mute toggle in `RunTopBar`.
- **Verification & Documentation (`tests/test_audio_assets.py`, `docs/GAME_FEEL_V050.md`)**:
  - Added automated audio asset integrity tests (all 39 OGG headers, stereo 44.1kHz metadata, non-clipping peak bounds, 12-power coverage) and Playwright v0.5.0 Game Feel + Audio E2E tests.
  - Recorded owner strategic-depth direction (evolving future rules toward *Buckshot Roulette* / *Balatro*-inspired arcane agency with poker as resolution) as a dedicated future phase without altering `RULES_VERSION = "1.1.0"`.

### Fixed
- **Chronicle & Dock Future Spoiler Elimination**: synchronized `Crônica do Duelo` entries to `activePlaybackStep.log_seq` and withheld future power availability updates while earlier playback beats are resolving on screen.
- **Visual Hygiene & Timing Calibration**: cleared stale card tags cleanly across phase transitions, removed redundant double spy badges (`Vista` + `Espionada`) in favor of an optical sapphire scan sweep, calibrated `getStepDwellMs` so opponent spells (`1280 ms` Normal / `435 ms` Fast) and blocks (`1380 ms`) are naturally readable while trivial self-passes remain brisk (`220 ms`), and prevented premature `Ação atual: Você` flips during enemy casts.

## [0.4.0] - 2026-11-24

### Added
- **Action Economy `Preparo Instantâneo` (`RULES_VERSION = "1.1.0"` — `DG-01`)**:
  - Updated `Presságio` (`consumes_phase_action = False`) so activating it no longer consumes the player's normal phase action or automatically yields turn priority (`MatchEngine.step` & `PowerSpec`), enabling immediate strategic follow-ups (e.g., comboing into `Transmutação` with the newly gained `+1 Foco` and top-deck knowledge in the same phase).
  - Enforced symmetrical limits per phase via `PlayerHandState.prep_powers_this_phase` (max `1` instant prep) and `normal_powers_this_phase` (max `1` normal power), preserving `Silêncio`, `max_powers_per_hand`, and loop prevention (`Espelho` mirroring `Presságio` inherits `consumes_phase_action = False` once cleanly without recursion).
- **Ordered, Sanitized Causal `step_events` Architecture (`backend/arcane_poker/api/events.py` — `DG-03`)**:
  - `GameSessionManager` now emits ordered, viewer-sanitized `StepEventDTO[]` sequences inside every transition HTTP response (`/api/run/equip`, `/api/match/action`, `/api/match/next-hand`), strictly filtered through viewer authorization with zero hidden opponent card, deck order, or internal choice leakage.
  - `GET /api/run/current` returns `step_events: []` for clean browser reload (`F5`) recovery without replaying stale notifications.
- **Table-Integrated Choreography & `PlaybackQueue` (`frontend/src/components/GameTable.tsx`, `frontend/src/utils/stepEventFormatters.ts`)**:
  - Replaced single-log text diffing with a deterministic step-by-step `PlaybackQueue` synchronized to each event's intermediate `StepSnapshotDTO` across `Normal`, `Rápida`, and `Movimento Reduzido` speeds (with subtle `Avançar >>` skip control, pre-showdown comprehension dwell, complete cleanup across hand boundaries, and full causal event summary preserved when motion is disabled).
  - Integrated causal cues directly onto table surfaces: opponent Arcana floating deltas, highlighted `.just-cast` enemy power tags, `ALTERADA`/`TRANSMUTADA`/`TROCADA`/`ESCOLHA ARCANA` indicators on hidden opponent hole cards, `Vista` badge when player cards are known by opponent (`known_by_opponent_slots`), red `.under-threat` glow and reaction origin (`Espelho`) naming on defensive reaction banners, physical deck-anchored private predictions (`Próxima:` / `Privado`), and per-power phase-flow hints (`Instantâneo · Mantém vez`, `Fecha -> Turn/River/Showdown`, `Foco 1/1` cap alerts, and dock rule toggle).
- **Semantic Compatibility & Legacy Guardrails (`ACH-011` / `ACH-012`)**:
  - Added `validate_checkpoint_compatibility()` and `IncompatibleCheckpointError` (`ml/model.py`, `ml/registry.py`, `ml/ppo.py`) validating `obs_dim`, `action_dim`, `rules_version`, and `trained_powers`; incompatible pre-`1.1.0` checkpoints are quarantined cleanly with transparent `HeuristicPolicy` fallback and surfaced in `AiLabScreen` and `SettingsModal`.
  - Added non-destructive legacy `active_run.json` detection (`legacy_run_notice` on `MainMenu`) and `POST /api/run/migrate-legacy`, backing up saved runs under `data/legacy_backups/` (`store.py`) without ever mutating legacy data files unprompted.

### Fixed
- **`Oráculo` Prediction Invalidation (`ACH-002`)**: swapping the top two deck cards now invalidates stale opponent `known_deck_positions` at the modified cursor positions without leaking whether an opponent held a prediction.
- **Clarity & Telemetry Bugs (`ACH-003`–`ACH-009`, `REG-01`)**: fixed inverted genitive target wording in `Olho Arcano`/`Desorientar` logs (`do Adversário` vs `do Jogador`), prevented misleading `+1 Foco` messages when `Foco Arcano` is already capped at `1/1`, preserved `cost_paid` telemetry across `REACT_PASS` resolution, refined `Silêncio` disabled reasons, and enforced explicit `max_powers_per_phase` checks in `get_power_availability()`.

### Verified Metrics (`v0.4.0` / `v1.1.0`)
- **Monte Carlo (`Presságio`, `1.000` matches / `2.232` casts)**: `100.0%` (`2.232/2.232`) retained priority & live deck-prediction decision utility (`0` zero-utility transitions vs `0.0%` in `v0.3.1`), plus `741` immediate follow-up power casts in the same phase (`195` direct deck manipulations).
- **Step Event Audit (`300` matches / `5.689` steps / `8.077` events)**: `0` dropped opponent power events, `0` dropped phase advances, and `0` hidden opponent card leaks.
- **Test Suites**: **35/35** Python `pytest` checks and **6/6** Playwright Chromium E2E checks passed against an isolated `ARCANE_DATA_DIR`.

## [0.3.1] - 2026-11-24

### Added
- **Purpose-built 1:1 native pixel-art variants** expanding `scripts/generate_pixel_assets.py` and `frontend/src/assets/pixel/` from 73 to **127 deterministic PNG sprites**:
  - Compact & medium power medallions (`powers/*-md.png` at 32x32, `powers/*-sm.png` at 16x16), compact archetype shields (`archetypes/*-sm.png` at 42x48), compact/large card backs & deck stacks (`68x96`, `88x124`, `76x108`), suit variants (`24x24`, `12x12`, `10x10`), compact court watermarks (`32x32`), 1:1 `frame-card-face.png` (`48x48`), HUD small icons (`16x16`, `14x14`, `32x32`), `384x384` felt compass rose, `192x192` Chronicle compass, and upgraded `560x196` `sanctuary-altar.png` scene illustration.
- **Official backend showdown explanation** (`explain_hand_comparison` in `backend/arcane_poker/engine/evaluator.py`, exposed via `HandResult.to_dict().comparison_explanation`) explaining category superiority, same-category kicker rank tiebreakers, wheel straights (`A-5`), and real ties directly from evaluated `HandEvaluation` results without duplicating poker logic in the frontend.
- **Comprehensive quality & 12-power regression suites**:
  - `tests/test_pixel_assets.py` verifying PNG headers, RGBA integrity, non-empty sprite bounding boxes, chamfer corners, seamless texture opacity, and exact inventory count (`127`).
  - `tests/test_evaluator.py` coverage for `explain_hand_comparison` across category wins, pair/two-pair kicker tiebreakers, full house secondary pairs, wheel straights, and real ties.
  - `frontend/e2e/quality-and-powers.spec.ts` covering `1440x900`, `1366x820`, `1280x720`, and `1024x768` responsiveness, 1:1 sprite rendering, keyboard navigation, accessible non-hover/non-color status indicators, real runtime CSS animations (`Normal`, `Rápida`, `Movimento Reduzido`), double-click protection, and deterministic E2E execution of all 12 powers, defensive reactions, `Foco Arcano`, `Silêncio`, Sanctuary events, and 6/6 full-grimoire replacement.

### Fixed
- **9-slice metallic frame fidelity**: calibrated Manhattan-weighted diagonal chamfer thickness and matched every CSS `border-width` 1:1 to its `border-image-slice` (`16`, `12`, `9`, `7`, `6 14`, `14`), eliminating bevel seams, clipped corners, and edge stud interruptions across panels, buttons, power cards, and modals.
- **Chamfer-safe card rendering & shadows**: replaced rectangular CSS `box-shadow` with `filter: drop-shadow(...)` on chamfered card faces and switched card fronts to `<picture>` media switching for native crispness at both standard and compact `1280x720` heights.
- **Main Menu & modal layout consistency**: fixed `Configurações` wrapping onto a second line across desktop breakpoints (`1440x900`, `1366x820`, `1280x720`, `1024x768`), widened `SettingsModal` policy controls onto a single row, and balanced `Escolha Arcana` and `Eco do Passado` modals into symmetric two-column comparison panels.
- **Duel clarity & accessibility**: distinguished phase opener (`Abriu a fase:`) from current actor (`Ação atual:`), made `Passar Vez` vs phase-advancing transitions (`Passar → Turn`, `Passar → River`, `Ir ao Showdown`) explicit, converted the discard pile inspector from hover-only to a click/Escape-accessible popover, fixed nested ARIA button ambiguity on `DraftScreen`, and upgraded muted/disabled UI contrast.
- **Animation stability**: switched opponent hidden-card reveal (`Olho Arcano` / Showdown) to an in-place 3D flip (`flipInPlace`) without deck-slide translation, removed state-key DOM remount flicker, kept `.arcana-delta-float` inside `.poker-arena` bounds, and honored `prefers-reduced-motion` transition suppression.

### Changed
- Added mandatory 4-language portfolio documentation (`README.md`, `README.pt-BR.md`, `README.ja.md`, `README.es.md`) and updated `docs/DESIGN_SYSTEM.md`, `docs/PROJECT_STATUS.md`, and `docs/screenshots/`.

## [0.3.0] - 2026-11-23

### Added
- Original **Pixel Arcano Clean** sprite & material asset library (`frontend/src/assets/pixel/` — 73 deterministic PNG assets generated via `scripts/generate_pixel_assets.py` and typed in `frontend/src/assets/pixelAssets.ts`):
  - Seamless tileable textures (`felt-tile.png`, `wood-tile.png`, `slate-tile.png`, `parchment-tile.png`).
  - 9-slice chamfered metallic frames for cast-brass duel arena rim, gold chronicle/modal panels, heraldic plaques, burnished gold/slate/arcane buttons, 4 magic-school power card frames, and pointed hexagonal phase banners.
  - Sculpted pixel-art playing cards (`card-back.png` ornate purple/gold compass star, `card-deck-stack.png` 5-layer physical deck, `card-face.png` aged parchment with 4-corner gold filigree, shaded suits, and royal J/Q/K watermarks).
  - Bespoke 48x48 illustrated circular pixel-art medallions for all 12 arcane powers and 56x64 heraldic brass shields for all 4 archetypes plus the Boss.
  - Atmospheric pixel-art HUD & scene sprites (`brand-crest.png`, faceted Arcana crystals, crimson hearts, boss skull, golden laurels, left arcane candle, etched felt compass sigil, Chronicle compass rose, and `sanctuary-altar.png` between-acts event vignette).
- Offline bundled typography via `@fontsource/cinzel`, `@fontsource/crimson-pro`, `@fontsource/inter`, and `@fontsource/jetbrains-mono` (zero external network requests at runtime).
- Comprehensive design system specification in `docs/DESIGN_SYSTEM.md` and real rendered screenshots in `docs/screenshots/`.
- Automated Playwright sprite-health verification checking zero broken images alongside 1280x720 containment and zero-emoji DOM checks.

### Changed
- Rebuilt `GameTable`, `PlayingCard`, `PowerCard`, `PowerSigil`, `ArcaneIcons`, and `RunTopBar` around the 9-slice metallic frame system, physical deck stack, laurel-flanked scoreboard, hand evaluation rank context (e.g. `Um Par (10)`), and Chronicle power medallions.
- Rebuilt every non-combat screen with a dedicated functional composition: illuminated felt card-fan `MainMenu`, vertical tome `DraftScreen` with progressive rule disclosure, felt Active Combat Altar `EquipScreen`, laurel pedestal `RewardScreen`, pixel-art Sanctuary `EventScreen`, felt-strip `Showdown` verdict, `RunEndScreen`, `CodexModal`, `SettingsModal`, and `AiLabScreen`.
- Upgraded animation choreography (`animations.css` + `GameTable.tsx`): opening hand deals hole cards physically from deck, sequentially slides & 3D-flips Flop/Turn/River cards from arcane back to face, triggers school-colored arcane sigil bursts, ward snaps, enemy shield pulses, and floating Arcana deltas while honoring fast & reduced-motion modes.

## [0.2.0] - 2026-11-23

### Changed
- Complete frontend visual redesign adopting the **Pixel Arcano Clean** art direction (`tokens.css`, `animations.css`, `base.css`, `cards.css`, `screens.css`).
- Replaced all interface emojis and glyph fallbacks with bespoke SVG icons (`ArcaneIcons.tsx`), custom card suit pips, faceted Arcana crystals, and archetype shield emblems.
- Rebuilt `RunTopBar` with a single-line progression diamond track, boss node icon, crimson heart indicators, and responsive layout preventing wrapping at 1280x720 and 1366x820.
- Redesigned `GameTable` with symmetrical deck stack and discard slot, centered community board, live hand evaluation plaque, burnished gold primary actions, category-framed power cards, and unobtrusive `Crônica do Duelo` sidebar.
- Added state-synchronized animations (hole card deal, flop/turn/river card flip reveal, magical card alteration highlight, Arcana crystal delta indicator, and valid target highlighting) respecting reduced-motion settings.
- Unified styling across `MainMenu`, `DraftScreen`, `EquipScreen`, `RewardScreen`, `EventScreen`, `CodexModal`, `SettingsModal`, `AiLabScreen`, and `RunEndScreen`.
- Expanded Playwright E2E assertions to verify 1280x720 viewport containment, reduced-motion toggles, Concentrate flow, and zero-emoji DOM output.

## [0.1.0] - 2026-11-23

### Added
- Authoritative 52-card poker engine, 12 arcane powers, roguelike run progression, Maskable PPO training/evaluation pipeline, FastAPI server, React frontend, and test suite.
