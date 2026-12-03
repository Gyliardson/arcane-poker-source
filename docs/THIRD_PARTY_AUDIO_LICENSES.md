# Third-Party Audio Licenses, Original Synthesis & Production Tool Attributions

## 1. Three-Layer Legal Segregation (Commercial Viability Preserved)

1. **Arcane Poker Source Code & Original Synthesis Recipes:** See the [source snapshot scope](../LICENSING.md) for eligible original code and recipes. The audio assets retain the individual terms and credits recorded in the provenance manifest and the [snapshot audio inventory](../LICENSES/AUDIO-SNAPSHOT.json). Earlier MIT grants and the notices that accompanied those copies continue to apply.
2. **Offline Build-Time Production Tools (Zero Runtime Dependency):**
   - **Csound 6.18** (`LGPL-2.1-or-later`, https://github.com/csound/csound): used strictly offline to render original `.wav` masters from Arcane Poker `.csd` recipes. Not bundled in the game runtime; output audio waveforms carry no copyleft obligation.
   - **Python 3.13 / NumPy / SciPy / Matplotlib** (`PSF` / `BSD-3-Clause`): offline orchestration, DSP filtering, FFT convolution, and acoustic plotting.
   - **FFmpeg / FFprobe (`libvorbis`)**: external offline CLI encoder/validator only.
3. **Third-Party Curated Audio Packs (`CC0-1.0` & `CC-BY-3.0`):** External physical foley, ambience, and music recordings curated in Goal 06 (and retained selectively in Goal 06.1) keep their original authors and licenses as documented below and in [`docs/AUDIO_PROVENANCE_MANIFEST.json`](AUDIO_PROVENANCE_MANIFEST.json). No commercial game rips or incompatible GPL DSP code are used anywhere in the repository.

## 2. Curated Third-Party Audio Packs

| Pack ID | Title | Author | License | Attribution Required | Source URL | Evidence |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| `kenney_casino_audio` | 54 Casino sound effects (cards, dice, chips) | Kenney | `CC0-1.0` | No (CC0) | https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips | `docs/licenses_evidence/kenney_casino_audio_license_evidence.txt` |
| `kenney_rpg_audio` | 50 RPG sound effects | Kenney | `CC0-1.0` | No (CC0) | https://opengameart.org/content/50-rpg-sound-effects | `docs/licenses_evidence/kenney_rpg_audio_license_evidence.txt` |
| `haeldb_card_sounds` | Card Game sounds | HaelDB | `CC0-1.0` | No (CC0) | https://opengameart.org/content/card-game-sounds | `docs/licenses_evidence/haeldb_card_sounds_license_evidence.txt` |
| `bmaczero_playing_cards` | Playing Card Sounds | BMacZero | `CC0-1.0` | No (CC0) | https://opengameart.org/content/playing-card-sounds | `docs/licenses_evidence/bmaczero_playing_cards_license_evidence.txt` |
| `rubberduck_80_rpg` | 80 CC0 RPG SFX | rubberduck | `CC0-1.0` | No (CC0) | https://opengameart.org/content/80-cc0-rpg-sfx | `docs/licenses_evidence/rubberduck_80_rpg_license_evidence.txt` |
| `rubberduck_100_sfx_1` | 100 CC0 SFX | rubberduck | `CC0-1.0` | No (CC0) | https://opengameart.org/content/100-cc0-sfx | `docs/licenses_evidence/rubberduck_100_sfx_1_license_evidence.txt` |
| `rubberduck_100_sfx_2` | 100 CC0 SFX #2 | rubberduck | `CC0-1.0` | No (CC0) | https://opengameart.org/content/100-cc0-sfx-2 | `docs/licenses_evidence/rubberduck_100_sfx_2_license_evidence.txt` |
| `rubberduck_75_breaking` | 75 CC0 breaking / falling / hit sfx | rubberduck | `CC0-1.0` | No (CC0) | https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx | `docs/licenses_evidence/rubberduck_75_breaking_license_evidence.txt` |
| `artisticdude_rpg_pack` | RPG Sound Pack | artisticdude | `CC0-1.0` | No (CC0) | https://opengameart.org/content/rpg-sound-pack | `docs/licenses_evidence/artisticdude_rpg_pack_license_evidence.txt` |
| `vehicle_fantasy_accessory` | Fantasy Accessory SFX Library | Vehicle | `CC0-1.0` | No (CC0) | https://opengameart.org/content/fantasy-accessory-sfx-library | `docs/licenses_evidence/vehicle_fantasy_accessory_license_evidence.txt` |
| `ogrebane_dark_ambiences` | Dark Ambiences | Ogrebane | `CC0-1.0` | No (CC0) | https://opengameart.org/content/dark-ambiences | `docs/licenses_evidence/ogrebane_dark_ambiences_license_evidence.txt` |
| `pagdev_fireplace` | Fireplace Sound loop | PagDev | `CC0-1.0` | No (CC0) | https://opengameart.org/content/fireplace-sound-loop | `docs/licenses_evidence/pagdev_fireplace_license_evidence.txt` |
| `bart_ticking_clock` | Ticking clock. | bart | `CC0-1.0` | No (CC0) | https://opengameart.org/content/ticking-clock | `docs/licenses_evidence/bart_ticking_clock_license_evidence.txt` |
| `bmaczero_clock_wind` | Clock Wind Sounds | BMacZero | `CC0-1.0` | No (CC0) | https://opengameart.org/content/clock-wind-sounds | `docs/licenses_evidence/bmaczero_clock_wind_license_evidence.txt` |
| `jaggedstone_magic_spells` | Magic Spell SFX | JaggedStone | `CC0-1.0` | No (CC0) | https://opengameart.org/content/magic-spell-sfx | `docs/licenses_evidence/jaggedstone_magic_spells_license_evidence.txt` |
| `springspring_pleasing_bell` | Pleasing Bell Sound Effect | Spring Spring | `CC0-1.0` | No (CC0) | https://opengameart.org/content/pleasing-bell-sound-effect | `docs/licenses_evidence/springspring_pleasing_bell_license_evidence.txt` |
| `cynicmusic_bell_arpeggio` | Bell Arpeggio 24 | cynicmusic | `CC0-1.0` | No (CC0) | https://opengameart.org/content/bell-arpeggio-24 | `docs/licenses_evidence/cynicmusic_bell_arpeggio_license_evidence.txt` |
| `cynicmusic_crystal_cave` | Crystal Cave (song18) | cynicmusic | `CC0-1.0` | No (CC0) | https://opengameart.org/content/crystal-cave-song18 | `docs/licenses_evidence/cynicmusic_crystal_cave_license_evidence.txt` |
| `isaiah658_echoes_past` | Echoes of the Past | isaiah658 | `CC0-1.0` | No (CC0) | https://opengameart.org/content/echoes-of-the-past | `docs/licenses_evidence/isaiah658_echoes_past_license_evidence.txt` |
| `lrsf_fantasy_sfx` | Fantasy Sound Effects Library | Little Robot Sound Factory | `CC-BY-3.0` | Yes | https://opengameart.org/content/fantasy-sound-effects-library | `docs/licenses_evidence/lrsf_fantasy_sfx_license_evidence.txt` |
| `cynicmusic_mysterious_ambience` | Mysterious Ambience (song21) | cynicmusic | `CC-BY-3.0` | Yes | https://opengameart.org/content/mysterious-ambience-song21 | `docs/licenses_evidence/cynicmusic_mysterious_ambience_license_evidence.txt` |

## Required CC-BY Attributions

- **Fantasy Sound Effects Library**: Little Robot Sound Factory (CC-BY 3.0) - www.littlerobotsoundfactory.com / OpenGameArt (https://opengameart.org/content/fantasy-sound-effects-library)
- **Mysterious Ambience (song21)**: cynicmusic (CC-BY 3.0) - pixelsphere.org / OpenGameArt (https://opengameart.org/content/mysterious-ambience-song21)

## CC0 Public Domain Credits (Voluntary)

- **54 Casino sound effects (cards, dice, chips)**: Kenney (CC0 1.0 Public Domain) - https://kenney.nl / OpenGameArt (https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips)
- **50 RPG sound effects**: Kenney (CC0 1.0 Public Domain) - https://kenney.nl / OpenGameArt (https://opengameart.org/content/50-rpg-sound-effects)
- **Card Game sounds**: HaelDB (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/card-game-sounds)
- **Playing Card Sounds**: BMacZero (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/playing-card-sounds)
- **80 CC0 RPG SFX**: rubberduck (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/80-cc0-rpg-sfx)
- **100 CC0 SFX**: rubberduck (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/100-cc0-sfx)
- **100 CC0 SFX #2**: rubberduck (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/100-cc0-sfx-2)
- **75 CC0 breaking / falling / hit sfx**: rubberduck (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx)
- **RPG Sound Pack**: artisticdude (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/rpg-sound-pack)
- **Fantasy Accessory SFX Library**: Vehicle (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/fantasy-accessory-sfx-library)
- **Dark Ambiences**: Ogrebane (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/dark-ambiences)
- **Fireplace Sound loop**: PagDev (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/fireplace-sound-loop)
- **Ticking clock.**: bart (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/ticking-clock)
- **Clock Wind Sounds**: BMacZero (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/clock-wind-sounds)
- **Magic Spell SFX**: JaggedStone (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/magic-spell-sfx)
- **Pleasing Bell Sound Effect**: Spring Spring (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/pleasing-bell-sound-effect)
- **Bell Arpeggio 24**: cynicmusic (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/bell-arpeggio-24)
- **Crystal Cave (song18)**: cynicmusic (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/crystal-cave-song18)
- **Echoes of the Past**: isaiah658 (CC0 1.0 Public Domain) - OpenGameArt (https://opengameart.org/content/echoes-of-the-past)
