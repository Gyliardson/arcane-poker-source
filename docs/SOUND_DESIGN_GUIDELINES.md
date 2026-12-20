# Arcane Poker — Permanent Sound Design Guidelines (`Pixel Arcano Clean`)

> **Living Governance Document (updated in Goal 06.1):** Every audio asset, synthesis recipe, mix bus adjustment, ambience/music scene, and gameplay sound hook in **Arcane Poker** MUST comply with these principles alongside [`docs/DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) and [`docs/COGNITIVE_UX_GUIDELINES.md`](COGNITIVE_UX_GUIDELINES.md). Zero emojis or emotes are permitted anywhere in audio documentation, comments, or identifiers.

---

## 1. Coherent Sound Identity: Physical Materiality vs. Authorial Magic

Distinguish strictly between **physical tabletop materiality** and **authorial magical identity**:

- **Physical Tabletop Materiality (Recorded Foley Preferred):** Use legitimate curated recordings (`CC0-1.0` / `CC-BY-3.0`) for physical world objects: cardstock slides/flips/shuffles, paper/parchment, turned hardwood, leather, iron chains, stone masonry, hearth fire, natural ambiences, and genuine coins/commerce (`merchant_*`, `fragments_gain`). Do not reinvent authentic physical foley unnecessarily.
- **Authorial Magical Identity (Original Procedural Synthesis Prioritized):** Prioritize original offline synthesis (Csound 6.18 physical modal resonators `mode`, expressive FM `foscili`, physical plucked waveguides `wgpluck2`, resonant air formants, diffused `reverbsc`) for phase transitions, priority cues, arcane powers, Focus/Arcana, rituals, preparations, Guardian signatures, and arcane ceremonies.
  - External recordings may serve strictly as **auxiliary tactile anchors** (e.g., subtle parchment brush or tabletop seat) — never as a dominant pre-baked stock magic clip with a bell or EQ layered on top.
  - Avoid superficial synthesis (bare static sine waves, dry single notes, generic square waves, electronic beeps, unstructured white noise, arbitrary arpeggios, reverb-masking, or functionless layer stacking).
- **Semantic Distinction Between Arcana and Money (MANDATORY):** **Arcana** is magical energy; **Fragmentos Arcanos** and the **Merchant** represent commerce. Never use coins, cash registers, or monetary chimes for `power_pacto_arcano`, `pact_recovery`, `guardian_sacrificio`, `arcana_gain`, `arcana_spend`, or `concentrate_cast`.
- **Verified Acoustic Harmonic Palette (Never Conflate Modes):**
  - **D Dorian (`D, E, F, G, A, B natural, C`)** and **D Natural Minor (`D, E, F, G, A, Bb, C`)** are **distinct pitch sets** (B natural vs Bb) and MUST NEVER be treated as interchangeable.
  - **Measured Acoustic Reality of Approved Music (Preserved Untouched):**
    - `music_duel.ogg` (`song21_0.mp3`): verified **`96.1%` diatonic fit in D Dorian** (anchors `A 26.5%`, `G 25.1%`, `D 19.1%`, `E 7.7%`, `C 7.1%`, `B natural 7.0%`, virtually zero `Bb = 0.5%`). All duel ceremonies, phases, priority cues, powers, and Pacto Arcano motifs MUST harmonize with **D Dorian** (`D–E–F–G–A–B–C`), avoiding accidental `Bb` clashes against `music_duel.ogg`.
    - `music_exploration.ogg` (`echoes_of_the_past.wav`): verified **`80.4%` diatonic fit in C Natural Minor / Eb Major** (`C, D, Eb, F, G, Ab, Bb`; `B natural = 0.3%`), sharing the neutral pivot tones `C, D, F, G` with D Dorian.
  - Never alter approved music tracks merely to match documentation; adapt new compositions to the measured acoustic key of the approved beds.
- **No Commercial Game Cloning:** Never imitate or sample commercial game audio.

---

## 2. Zero Silent Truncation & Acoustic Envelope Hygiene (Goal 06.1 Permanent Rule)

- **Prohibition of Relevant Silent Truncation:**
  - NEVER slice external recordings via pre-resample `dur_s` followed by a short 16 ms fade while audible signal/resonance remains. Always account for post-resample length (`scripts/arcane_sound_engine.py`).
  - NEVER silently discard layer tails overflowing a fixed destination buffer. Dynamically size mix buffers from `max(offset + len(layer))` (`mix_layers_dynamic`).
  - NEVER pad convolution or reflection reverb shorter than its impulse response or longest tap (`apply_chamber_reverb_full` via full `scipy.signal.fftconvolve` or Csound `reverbsc` with explicit tail duration).
- **Musical Release vs. Safety Anti-Click Fade:**
  - Every gesture MUST complete its natural Attack -> Development -> Resolution -> Acoustic Tail BEFORE file termination.
  - Safety edge ramps (`~4 ms` in, `~35 ms` out) exist solely to prevent zero-crossing clicks after decay is complete — never to chop an active musical swell or chime at peak energy.
  - Any deliberate artistic trim (e.g., isolating one primary card tap from a multi-event recording) MUST be explicitly documented and shaped with a smooth exponential musical release (`natural_release_s >= 80 ms`).
- **Offline Production Isolation:** Game runtime consumes strictly pre-rendered local `.ogg` files via Web Audio API. Csound, Python/SciPy, and FFmpeg remain strictly offline build-time tools with zero runtime dependency.

---

## 3. Contrast, Silence, Dynamic Restraint & Frequency-Complexity Coherence

Enforce a 4-tier loudness hierarchy and match sonic complexity to event frequency:

| Tier | Role | Target True Peak | Target Active RMS | Restraint & Frequency Rule |
| :---: | :--- | :---: | :---: | :--- |
| **Tier 1** | Ambience & Optional Music Loops (`ambient_*`, `music_*`) | `-12.5` to `-10.5 dBTP` | `-32.5` to `-23.5 dBFS` | Smooth non-fatiguing beds; never exceed SFX; menu remains peaceful without intrusive beat. |
| **Tier 2** | UI, Micro-Tactile Cards, Priority (`turn_yours`, `turn_opponent`), Pass | `-11.0` to `-4.0 dBTP` | `-26.0` to `-18.5 dBFS` | High-frequency events stay brief (`< 0.55s`), discreet, understated, and low-fatigue; clearly distinct from phase ceremonies. |
| **Tier 3** | Resources, Powers (`power_*`), Reactions (`reaction_*`), Phase Progression (`phase_*`) | `-4.5` to `-2.0 dBTP` | `-18.0` to `-14.5 dBFS` | Clear thematic & spectral identity; phases evolve by timbre, harmony, and density rather than mere volume inflation. |
| **Tier 4** | Rare Ceremonies (`sealed_unseal`, `showdown_win`, `act_transition`, `journey_victory`, Guardians) | `-3.6` to `-1.3 dBTP` | `-16.0` to `-13.5 dBFS` | Reserve maximum grandeur for rare turning points; softly duck ambient & music beds (`~1.2–1.5s`). |

- **Silence Is Intentional:** Analytical screens (`/?view=ailab`, `/?view=audiolab`) mount in `silent` scene (`ambientActive = false`, `musicActive = false`).
- **No Redundant Phase Ceremony on Opening Deal:** `Despertar` opens naturally via `hand_start` (`card_shuffle` + staggered `card_deal_1..4`); do not layer an extra redundant phase ceremony on top.

---

## 4. Preservation of Approved Assets & Multi-Candidate Artistic Process

- **Preservation Lock (Mandatory):** Explicitly human-approved assets (`ambient_*`, `music_*`, `focus_gain`, `sealed_unseal`, `power_escudo_arcano`) MUST retain bit-identical SHA-256 hashes across iterations unless a concrete documented technical defect requires intervention. Never run global re-normalization that alters approved balance; use selective recipe rebuilding (`scripts/build_goal06_1_audio.py` / `scripts/build_sound_design.py --target goal06_1`) and archive previous assets before replacing them.
- **Artistically Distinct Alternatives (`>= 3` Directions):** Major artistic redesigns (e.g., Phase Family, Pacto Arcano) MUST provide at least three genuinely distinct directions differing in timbre, composition, and gesture (not mere pitch/volume tweaks), evaluated via loudness-matched A/B comparison in **Arcane Audio Lab (`/?view=audiolab`)**.
- **Human Auditory Approval Gate & Limits of Quantitative Metrics:** Objective DSP metrics (true peak, RMS, LUFS, trailing windows, 30 ms energy cliff, spectral centroid, OGG round-trip delta) and spectrograms catch technical defects (clipping, truncation, key clashes), **never prove artistic quality**. Always separate objective metrics, automated/multimodal diagnostics, and final human perceptual approval (which belongs exclusively to the project owner).

---

## 5. Causal Synchronization, Accessibility & Anti-Spoiler Isolation

- **Single Source of Truth (`StepEventDTO[]`):** All duel cues trigger strictly from backend-authorized `StepEventDTO` sequences (`tableChoreography.ts` + `GameTable.tsx`).
- **Zero Backend Audio Delays:** Never add `sleep()` in FastAPI or `engine/`; natural acoustic tails decay in parallel with gameplay flow.
- **Zero UI + SFX Click Collision:** Direct gameplay action buttons (`btn-pass`, `btn-concentrate`, instant casts, targeted casts, reaction commit) trigger only their causal outcome cue.
- **Four Independent Persistent Channels + Mute:** `master_volume` (`0.85`), `sfx_volume` (`0.90`), `ambient_volume` (`0.35`), `music_volume` (`0.28`, independently mutable to `0%`), and global `muted`. Mixer changes apply immediately and profile writes follow the order of the player's gestures. Settings reports persistence when the server acknowledges the most recent change and restores the last confirmed values if that write fails.
- **Zero Audio-Only Critical Information & Strict Anti-Spoiler Isolation:** Every cue pairs with persistent visual state (`COGNITIVE_UX_GUIDELINES.md`), never leaks hidden cards/deck order, respects `Movimento Reduzido`, and never replays stale fanfare on F5 reload.

---

## 6. Provenance, Licensing & Segregation

- **Explicit Creation Classification:** Every derived asset in [`docs/AUDIO_PROVENANCE_MANIFEST.json`](AUDIO_PROVENANCE_MANIFEST.json) MUST declare its exact `creation_type` (`original_synthesis`, `hybrid_composition`, or `external_recording`), offline production tools, `recipe_id`, `seed`, `musical_mode`, `processing`, `license`, and `distribution_rights`.
- **Three Distinct Legal Layers:**
  1. **Source Code & Original Synthesis Outputs:** Audio assets retain the individual terms in the provenance manifest. Eligible original code and recipes in the source distribution follow its license scope. [Source distribution and historical grants](../LICENSING.md).
  2. **Offline Production Tools:** External CLI tools (Csound 6.18 LGPL-2.1+, Python/NumPy/SciPy PSF/BSD, FFmpeg CLI) run strictly offline at build time with zero runtime dependency and zero copyleft encumbrance on rendered audio assets.
  3. **Curated Third-Party Audio Packs:** Strictly `CC0-1.0` or `CC-BY-3.0`/`4.0` with archived evidence in `docs/licenses_evidence/` and segregated attributions in [`docs/THIRD_PARTY_AUDIO_LICENSES.md`](THIRD_PARTY_AUDIO_LICENSES.md). Keep the applicable root license and the distinct audio terms with each distribution.

---

## 7. Audiovisual Validation Standards

Every sound milestone MUST verify:
1. **Static & Acoustic Integrity (`tests/test_audio_assets.py`):** OGG container validity (`OggS`), true peak `<= -1.0 dBTP`, trailing-window & cliff hygiene (no forced abrupt chop on remediated assets), bit-exact preservation of approved hashes, zero coin sources in Arcana/Pacto cues, provenance completeness, and 4-channel settings round-trip.
2. **Comparative Visual Diagnostics (`scripts/validate_goal06_1_audio.py`):** Waveform, RMS envelope, spectrogram PNGs before/after, and music chroma verification.
3. **Live Runtime Playwright Checks (`frontend/e2e/sound-design.spec.ts`, `frontend/e2e/quality-and-powers.spec.ts`):** 91-asset delivery, 4-channel persistence, multi-domain scenes, Reduced Motion, reload hygiene, zero UI+SFX collision, and **Arcane Audio Lab (`/?view=audiolab`)** interactive A/B controls.
4. **Synchronized Live A/V Captures (`scripts/capture_av_clip.mjs`):** Real gameplay MP4s with verified H.264 + AAC audio tracks (`ffprobe` + `ffmpeg volumedetect`).
5. **Human Evaluation Package:** Isolated previous vs. candidate files + direct local URL for **Arcane Audio Lab** (`http://127.0.0.1:8000/?view=audiolab`).
6. **Approved Selections Lock (`docs/AUDIO_APPROVED_SELECTIONS.json`):** Every human-approved canonical choice (Goal 06.1 consolidated picks, definitively approved Goal 06 foley/beds, and approved-with-caveat canonicals) is locked by SHA-256 so selective rebuilds never overwrite or revert owner decisions. Optional improvements for approved-with-caveat assets must be delivered strictly as A/B alternatives without mutating the canonical file.
7. **Honest Context & Non-Promoted Experiments:** Arcane Audio Lab v0.6.2 must resolve selectable variants strictly against real files (never defaulting absent variants to `ritualistic`), disclose legacy compatibility aliases (`ambient_arcane_table`) and standby assets (`ui_hover`) transparently, and keep experimental systems such as the Dynamic Menu Ambience layer (`DynamicAmbientLayer.ts`) isolated from production until explicit human approval.

## 8. Distribuição e retomada (Goal 08)

O build inclui a atribuição dos sons em `dist/licenses/`. O perfil isolado serve os OGGs da experiência aprovada. As mídias de avaliação e o Arcane Audio Lab pertencem ao perfil local. Ao retomar depois de uma resposta perdida, o cliente carrega o estado confirmado e cancela o áudio pendente ao sair da mesa. A reprodução volta a seguir os eventos causais da próxima ação confirmada.

## 9. Beta web (Goal 09)

Pages entrega os OGGs locais do build web e suas atribuições. A preferência de áudio pertence ao perfil autenticado, incluindo visitantes. A espera pela primeira conexão e a opção de tentar novamente usam texto como fonte de informação, inclusive com áudio mudo. Eventos causais confirmados continuam sendo a fonte dos sons de jogo. Distribuição e operação.

O mixer cria ou retoma seu `AudioContext` durante um gesto legítimo. Até esse ponto, a cena desejada é armazenada sem iniciar o contexto. Depois da liberação, a cena atual pode começar e a captura de QA usa o mesmo gesto. Verificação do Goal 09.1.

## 10. Localização (Goal 09.2)

Na fundação de idioma do Goal 09.6, a escolha Automático e a recuperação de catálogo são legíveis com áudio mudo. A reapresentação do idioma usa os mesmos eventos e tempos de áudio da mesa. Contrato WB-08.

Os estados de Feedback permanecem disponíveis em texto. A página mantém envio, verificação, erro e recibo legíveis com áudio mudo. Gate WB-03.

A reprodução usa os IDs de eventos e poderes do motor. O texto localizado e a preferência de idioma ficam no frontend. Verifique o mesmo evento com as três localidades, a leitura com som mudo e os canais de Configurações com números na localidade selecionada. [Manutenção dos catálogos](INTERNATIONALIZATION.md).

## 11. Modalidade e reinício (Goal 09.3 B.1)

A contenção de foco de uma sobreposição também isola os atalhos de reprodução da mesa. O aviso de recomeço tem texto persistente e Cancelar recebe o foco inicial. O som de embaralhar acompanha a confirmação de recomeço dentro da jornada, junto do envio da ação. O foco e a decisão podem ser usados com áudio mudo. Contrato e verificação.

O seletor de medalhões preserva a escolha manual em todos os perfis de movimento, inclusive com áudio mudo. A C.3 mantém os eventos do motor e os gatilhos de áudio existentes. Revisão C.3.

### Goal 09.3 — Showdown Proposta C

A apresentação conserva os sons de seleção, cancelamento, adaptação e avanço do fluxo existente. A confirmação continua com as ações da mesa e a narração causal continua em StepEventDTO. O arraste da formação e o alinhamento da conclusão de ato usam feedback visual.


### Recuperação de progresso salvo

O motivo e a confirmação da substituição ficam no painel da modalidade. A compreensão e a ação funcionam com o som mudo. Sons de jogo voltam a seguir os eventos confirmados quando uma partida está disponível.

### Goal 09.5 — Som de devolução da vez

Depois de um Passar ordinário em Normal na direção Spotlight, a devolução da prioridade e a disponibilidade dos controles chegam juntas. O mesmo gatilho causal reproduz `turn_yours` uma vez e a faixa de prioridade mantém a informação legível com som mudo. O gesto legítimo continua a iniciar ou retomar o `AudioContext`, conforme a seção de beta web.

### Goal 09.6 — Conta e fólios

Os estados de identidade, confirmação e navegação institucional são comunicados por texto, foco e controles. A leitura e as decisões podem ser concluídas com áudio mudo, e a entrada em jogo usa o gesto legítimo e o fluxo causal existentes.

## Acabamento visual da v0.7.0

As chamas do umbral e os castiçais dos flancos complementam a leitura por cor e movimento. As mensagens, a faixa de prioridade e os controles continuam legíveis com o som mudo. A animação da cera e as mudanças de conexão não disparam sons.

O brilho dos cristais, o selo de confirmação do Mercador e os ciclos cenográficos funcionam com áudio mudo. As compras e as transições seguem os eventos e as chamadas de áudio existentes. [Contrato cognitivo](COGNITIVE_UX_GUIDELINES.md#acabamento-visual-da-v070).

## Prática de Crônicas

A prática usa a cena de duelo de Esmeralda e encaminha ao AudioEngine os eventos autorizados do motor pelo fluxo usual da mesa. As orientações são estáticas. Todas as instruções e a escolha de avançar permanecem legíveis com áudio mudo.

O guia usa os mesmos eventos causais da mesa ao executar a ação prescrita. Leitura, aprovação do exercício e destaque do alvo dependem da interface visual.

## Correções da auditoria v0.7.0

O ajuste das faixas da mesa segue o disparo causal já associado a cada evento. O aviso de resolução e as ações de recuperação permanecem legíveis com áudio mudo. [Comportamento das faixas](COGNITIVE_UX_GUIDELINES.md#correções-da-auditoria-v070).

## Navegação por acontecimentos

O passo agrupado usa o mesmo som de controle de reprodução e as batidas causais da mesa. O agrupamento da interface conserva a reprodução automática sincronizada com a fila autorizada.

## Câmaras narrativas da v0.7.1

A resposta luminosa acompanha a inspeção por ponteiro ou teclado. A ação confirmada usa o som causal já associado ao comando. O benefício, o risco e o custo ficam no cartão e permanecem legíveis com áudio mudo.
