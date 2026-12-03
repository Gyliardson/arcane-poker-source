# Arquitetura Técnica — Arcane Poker

O perfil web usa Cloudflare Pages Direct Upload, FastAPI no Render e Supabase Auth/PostgreSQL. A integração, a matriz de CI e os controles de promoção por SHA estão em Engenharia de releases.

## 1. Princípio Arquitetural: Única Fonte da Verdade

Toda a lógica de regras vive exclusivamente em `backend/arcane_poker/engine/`.

- **Frontend (React + TypeScript + Vite):** recebe `AuthorizedPlayerView` serializado + eventos causais ordenados e sanitizados (`StepEventDTO[]` via `api/events.py`) que alimentam uma `PlaybackQueue` temporal (`GameTable.tsx` / `stepEventFormatters.ts`) e envia intenções de ação (`ActionDTO`). Não existe segunda implementação de regras, parsing de texto da Crônica ou acesso a cartas ocultas no cliente.
- **Compatibilidade e Migração Não-Destrutiva:** `ModelRegistry` (`ml/model.py` / `ml/registry.py`) isola checkpoints treinados sob outra `RULES_VERSION` ou dimensão, mantendo fallback heurístico transparente; `LocalStore` preserva saves legados de `active_run.json` com backup em `data/legacy_backups/`.
- **Treinamento RL (`ArcanePokerEnv`):** chama diretamente `MatchEngine.step()` e `MatchEngine.get_authorized_view()`, garantindo zero divergência entre simulação e jogo visual.
- **Persistência e Replay Determinístico:** partidas em andamento são salvas como `(match_seed, starting_player, powers, modifier, action_trace)` e reconstruídas fielmente via `MatchEngine.replay_match()` ao retomar o jogo.

## 2. Mapa de Módulos

```
backend/arcane_poker/
├── config/balance.py         # RULES_VERSION, custos, limites, 12 poderes, arquétipos, modificadores, unlocks
├── engine/
│   ├── cards.py              # Baralho 52 cartas, embaralhamento determinístico, verify_deck_partition()
│   ├── evaluator.py          # Avaliador exato 5-de-7 Texas Hold'em + avaliador parcial para features legais
│   ├── actions.py            # Action, PendingEffect, PendingChoice, PowerAvailability
│   ├── state.py              # HandState, MatchState, assert_invariants()
│   ├── observation.py        # AuthorizedPlayerView (isolamento estrito de informação oculta)
│   └── match_engine.py       # MatchEngine autoritativo (step, legal_actions, reactions, replay)
├── roguelike/
│   ├── enemies.py            # 4 arquétipos, geração determinística Atos I–III e Chefes
│   ├── grimoire.py           # Draft inicial 3 etapas, ofertas Sinergia/Versatilidade/Imprevisível, rerolls
│   ├── events.py             # Eventos seguros entre atos (após encontros 2 e 4)
│   ├── player_profile.py     # Observação local de tendências públicas do jogador (sem trapaça)
│   └── run_manager.py        # Máquina de estados da run, telemetria de duração e desbloqueios permanentes
├── persistence/store.py      # Armazenamento JSON atômico versionado (profile, active_run, match_replays)
├── ml/
│   ├── encoding.py           # AuthorizedPlayerView -> tensor float32 + máscara binária de 49 ações
│   ├── env.py                # Ambiente headless de RL sobre o MatchEngine oficial
│   ├── baselines.py          # RandomPolicy e HeuristicPolicy (rotulados explicitamente como baseline/fallback)
│   ├── model.py              # ArcaneActorCritic (PyTorch residual MLP + Categorical mascarado)
│   ├── ppo.py                # Maskable PPO real com GAE isolado por mão, self-play/league e checkpoint/resume
│   ├── evaluate.py           # Avaliação pareada com seeds espelhadas e troca de assentos
│   ├── registry.py           # Carregamento de checkpoints validados com fallback transparente
│   └── cli.py                # Interface CLI para treinar, retomar e avaliar
├── balance/benchmark.py      # Auditoria estatística de poderes, pares, iniciativa, modificadores e sorte vs magia
└── api/
    ├── events.py             # Serializador estritamente sanitizado de StepEventDTO[] causais
    ├── schemas.py            # Schemas Pydantic
    ├── session.py            # GameSessionManager (Run + Match + Event Sink + Legacy Guard + AI Registry)
    └── app.py                # Servidor FastAPI + rota /api/run/migrate-legacy + build estático SPA
```

## 3. Separação de Fontes Determinísticas

Cada fonte de aleatoriedade usa geradores `random.Random` independentes:
1. **Baralho da mão:** derivado via SHA-256 de `(match_seed, hand_number)`.
2. **Geração de encontros e ofertas da run:** derivado de `(run_seed, offer_rng_step)`.
3. **Decisões estocásticas dos agentes:** `rng` dedicado separado da distribuição das cartas.
4. **Experimentos RL:** semente própria em `PPOConfig.seed` e `base_seed` fixo nas avaliações pareadas.

## 4. Garantia de Privacidade de Estado

`MatchEngine.get_authorized_view(state, viewer_id)` nunca expõe:
- Cartas privadas não reveladas do oponente (exceto após `Olho Arcano` bem-sucedido ou no `Showdown`).
- Cartas futuras não observadas do baralho (exceto previsões válidas de `Presságio`/`Oráculo`).
- Poderes equipados não revelados do oponente (mostra apenas os de reconhecimento inicial + já ativados).
- Cartas pendentes de `Escolha Arcana` ou `Oráculo` do adversário.
- Sementes ou estado interno do gerador aleatório.

Essa invariante é verificada automaticamente tanto no payload JSON (`tests/test_information_hiding.py`) quanto no tensor `float32` enviado à rede neural (`tests/test_ml.py`).

---

## Decisões Aprovadas para Publicação Web Futura (Pré-Goal 08)

Registradas de forma permanente para orientar evolução arquitetural sem acoplamentos indevidos (nenhuma infraestrutura externa implementada na fase atual):

- **Distribuição:** gratuita via navegador web, mantendo suporte integral à execução local offline.
- **Endereço pretendido:** `arcanepoker.pages.dev` (sujeito à disponibilidade no momento da publicação).
- **Frontend:** hospedagem estática em **Cloudflare Pages** (bundle Vite/React + assets offline).
- **Backend:** preservação integral do servidor **Python / FastAPI** e do motor determinístico em `backend/arcane_poker/engine/`.
- **Candidatos iniciais de infraestrutura:** **Render** (API FastAPI) e **Supabase** (persistência opcional e autenticação quando habilitada).
- **Conta & Autenticação:** **login opcional** — o jogador pode jogar imediatamente sem conta obrigatória, preservando execução e saves locais.
- **Multiplayer futuro:** escopo estritamente **1x1** (duelo direto sob a mesma arquitetura de `AuthorizedPlayerView` sem vazamento de informação oculta).
- **Monetização:** não prioritária; o foco do produto permanece em experiência tática limpa, sem pay-to-win ou poluição visual.

## Perfis e persistência por jogador (Goal 08)

O perfil `web` do Goal 09 usa o mesmo motor e os mesmos contratos de visualização e revisão. Ele vincula cada pedido ao UUID autenticado e executa a operação em uma transação PostgreSQL por jogador. Topologia, segurança e operação web.

O runtime `local` mantém as modalidades históricas e seus caminhos de dados. O runtime `isolated` atende Expedições, Crônicas e Duelo Independente com uma identidade de visitante e snapshots privados por proprietário. A API seleciona o proprietário antes de ler qualquer recurso. Revisões condicionam os comandos de jornada. Os tokens do duelo vinculam cada comando à mão e à decisão correspondentes.

O motor continua autoritativo e a camada HTTP entrega o estado autorizado. No perfil isolado, os sorteios da jornada e do duelo ficam no servidor. Os gerenciadores são recuperáveis a partir de snapshots versionados. A implementação JSON tem um escritor por diretório e faz reconciliação idempotente dos recordes terminais. Configuração e contratos para o Goal 09.
