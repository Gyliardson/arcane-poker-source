# Regras Oficiais e Catálogo dos 12 Poderes (`v1.1.0`)

Este documento descreve a campanha clássica. Para as janelas e os custos do Duelo Arcano P02 de cinco fases, consulte a auditoria P03.1.

Todos os parâmetros numéricos de balanceamento estão centralizados em [`backend/arcane_poker/config/balance.py`](../backend/arcane_poker/config/balance.py) e aplicados exclusivamente pelo motor autoritativo em [`backend/arcane_poker/engine/match_engine.py`](../backend/arcane_poker/engine/match_engine.py).

## 1. Baralho, Mãos e Confrontos

- Baralho tradicional de **52 cartas** (sem curingas, sem queima automática entre Flop, Turn e River).
- Cada duelista recebe **2 cartas privadas**; a mesa inicia no **Flop** com **3 comunitárias** (restam 45 cartas na pilha de compra).
- Fases de ação por mão: **Flop** (3 comunitárias) → **Turn** (4) → **River** (5) → **Showdown**.
- **Avaliação:** melhor combinação de 5 cartas dentre as 7 disponíveis, seguindo rigorosamente a hierarquia e os desempates do Texas Hold'em (incluindo *wheel straight* `A-2-3-4-5`, kickers, Full House e Royal Flush).
- **Empate real:** nenhum ponto é atribuído e uma nova mão é distribuída.
- **Confronto:** Melhor de 3 mãos decisivas (primeiro a 2 vitórias vence).
- **Integridade física:** a todo instante a união de `{baralho, mão P0, mão P1, comunitárias, descarte privado P0, descarte privado P1, descarte público, cartas em seleção pendente}` contém exatamente as 52 cartas únicas.

## 2. Arcana, Prioridade e Reações

- **Arcana inicial por mão:** 4 (limite máximo: 5). Não transfere entre mãos.
- **Limites por mão:** até 2 ativações de poderes por mão (máx. 1 poder normal + 1 poder de Preparo Instantâneo por fase; cada poder equipado utilizável 1x por mão).
- **Ações normais vs Preparo Instantâneo:** `Passar`, `Concentrar` (+1 Arcana até 5; máx. 1x por mão; não conta como ativação mágica; indisponível se já estiver em 5) e poderes normais consomem a oportunidade normal da fase. Poderes marcados como **Preparo Instantâneo** (`Presságio`, ou `Espelho` copiando `Presságio`) resolvem imediatamente sem consumir `acted_this_phase` nem transferir a prioridade — respeitando `Silêncio`, custo em Arcana, limite de 1 preparo por fase e o teto total de poderes por mão.
- **Alternância de prioridade:** `first_actor(hand, phase) = (starting_player + hand_number + phase_index) % 2`. Alterna tanto entre fases quanto entre mãos.
- **Reações defensivas:**
  - Se o primeiro jogador da fase anunciar `Olho Arcano` ou `Desorientar` (inclusive via `Espelho`), o defensor pode reagir com `Escudo Arcano` caso ainda não tenha agido na fase, não esteja silenciado, tenha uso disponível e Arcana ≥ 1.
  - Se o primeiro jogador anunciar `Reescrever Destino` (inclusive via `Espelho`), o defensor pode reagir com `Âncora` sob as mesmas condições (Arcana ≥ 2).
  - Reagir consome a oportunidade normal da fase do defensor, aplica a proteção e cancela o efeito pendente (sem reações encadeadas).

## 3. Regras Complementares

- **Foco Arcano:** concedido por `Olho Arcano` e `Presságio` (máximo 1, não acumula; quando já estiver em 1/1 o log informa o limite atingido). Reduz em 1 o custo da próxima habilidade de **Manipulação** na mesma mão (custo mínimo 1).
- **Silêncio:** impede ativações mágicas na próxima oportunidade do adversário (ainda permite `Passar` ou `Concentrar`). Expira após consumido ou ao fim da mão. Proibido se o adversário não tiver oportunidade futura válida de magia.
- **Espelho:** copia o último poder **não-Espelho** ativado pelo adversário naquela mão, respeitando fase, alvos e propriedade de Preparo Instantâneo (`Presságio`). Custo efetivo = `max(2, custo_base_original)` (nunca reduzido abaixo do original). Impossível copiar outro `Espelho` recursivamente.
- **Presságio / Oráculo:** rastreiam a posição real no topo do baralho por cursor monotônico; quando `Oráculo` inverte a ordem das duas cartas do topo, eventuais previsões anteriores do oponente nessas posições são invalidadas automaticamente.

## 4. Tabela Completa dos 12 Poderes

| Poder | Categoria | Custo | Fases | Foco / Reação | Efeito |
|---|---|---:|---|---|---|
| **Transmutação** | Manipulação | 2 | Flop, Turn | Foco (-1) | Troca 1 carta privada pelo topo do baralho (antiga vai ao descarte privado). |
| **Escolha Arcana** | Manipulação | 3 | Flop, Turn | Foco (-1) | Compra 2 cartas privadamente, escolhe 1 para trocar por 1 privada; a outra vai ao descarte público. |
| **Reescrever Destino** | Manipulação | 3 | Turn, River | Foco (-1) | Troca 1 carta comunitária não ancorada pelo topo do baralho (afeta ambos). |
| **Eco do Passado** | Manipulação | 2 | Turn, River | Foco (-1) | Recupera 1 carta privada descartada nesta mão, trocando por 1 atual. |
| **Olho Arcano** | Informação | 1 | Flop, Turn | +1 Foco | Revela privadamente 1 carta adversária desconhecida e desprotegida. |
| **Presságio** | Informação | 1 | Flop, Turn | +1 Foco · Instantâneo | Revela privadamente a carta do topo sem passar a vez nem encerrar a fase. |
| **Oráculo** | Informação | 3 | Flop, Turn | — | Vê as 2 próximas cartas do baralho e escolhe se mantém ou inverte a ordem. |
| **Desorientar** | Interferência | 3 | Flop, Turn, River | — | Força a troca de 1 carta privada adversária desprotegida pelo topo do baralho. |
| **Silêncio** | Interferência | 2 | Flop, Turn, River | — | Bloqueia a próxima oportunidade mágica válida do adversário na mão. |
| **Espelho** | Interferência | ≥ 2 | Condicional | — | Copia o último poder válido não-Espelho do adversário na mão. |
| **Escudo Arcano** | Proteção | 1 | Flop, Turn, River | Reação | Protege 1 carta privada contra `Olho Arcano` e `Desorientar` até o fim da mão. |
| **Âncora** | Proteção | 2 | Flop, Turn, River | Reação | Protege 1 carta comunitária contra `Reescrever Destino` até o fim da mão. |
