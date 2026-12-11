# Arquitetura Técnica — Arcane Poker

Arcane Poker oferece Expedições, Crônicas e Duelo Independente no perfil web, com React e TypeScript no navegador e FastAPI como camada de aplicação. A edição local também oferece a Campanha Clássica e os laboratórios históricos. A topologia, o inventário de controles operacionais e a promoção por SHA estão nos guias da beta web e de engenharia de releases.

## Regras e contratos

| Superfície | Autoridade no backend |
| --- | --- |
| Campanha Clássica e referência de 12 poderes | `engine/MatchEngine`, com avaliador 5 de 7, e `roguelike/RunManager`. O perfil local oferece `/api/run/*` e `/api/match/*`. [Regras clássicas](RULES_AND_POWERS.md). |
| Expedições e Crônicas | `progression/` define mapa, inventário, encontros, economia e recordes. `api/journey_routes.py` expõe `/api/journey/*` e usa o motor estratégico de `lab/engine.py` nos duelos. |
| Duelo Independente e variantes de laboratório | `lab/LabMatchEngine`, com configurações de `lab/variants.py` e catálogo em `lab/power_catalog.py`. A variante principal usa 18 poderes, cinco fases, Carta Selada e composição exata de duas cartas privadas e três comunitárias. `api/lab_routes.py` registra o Grimório público e as variantes locais. Regras do Grimório. |
| Políticas de rivais e treino local | `ml/` usa as observações autorizadas e máscaras de ações legais de cada motor. Os leitores clássicos e estratégicos usam `weights_only=True` e validam a compatibilidade. O runtime web usa as heurísticas homologadas. [Treinamento](TRAINING.md). |

O backend determina a validade da ação e calcula o estado. O navegador envia uma intenção de jogo e recebe a projeção autorizada do assento (`AuthorizedPlayerView` ou `LabAuthorizedView`) e os eventos causais `StepEventDTO[]` da fronteira em `api/events.py`. Cartas ocultas do adversário, ordem desconhecida do baralho, escolhas privadas e seeds internas ficam no servidor. Previsões autorizadas e revelações pelas regras integram a projeção do jogador.

A interface traduz e apresenta os eventos pelo fluxo em `GameTable.tsx`, `stepEventFormatters.ts` e `tableChoreography.ts`. `cognitiveTiming.ts` calcula a leitura e `AudioEngine.ts` sincroniza a reprodução. O estado volta da API assim que o comando termina. [Cognitive UX](COGNITIVE_UX_GUIDELINES.md) · [Sound Design](SOUND_DESIGN_GUIDELINES.md).

## Perfis de execução e dados

| Perfil | Entrada e identidade | Persistência |
| --- | --- | --- |
| `local` | FastAPI e frontend local, com perfil único e catálogo completo de ferramentas. | JSON nos caminhos locais existentes. O leitor clássico preserva saves legados e cria backups em `data/legacy_backups/` ao migrar. |
| `isolated` | Ensaio local das três modalidades, com cookie de visitante assinado. | Snapshots JSON sob `ARCANE_DATA_DIR/players/`, separados por proprietário. O ciclo de vida do servidor mantém um escritor por diretório. |
| `web` | SPA em Cloudflare Pages, Function de mesma origem em `/api/*` e FastAPI no Render. Supabase Auth emite e renova a identidade de visitante ou da conta Google. | PostgreSQL no Supabase via Supavisor. `arcane_private` guarda os snapshots e conclusões. RLS aplica o UUID autorizado ao papel de runtime. |

No perfil web, a Function autentica os pedidos ao backend com chave de borda, e `api/web_runtime.py` verifica origem, identidade e capacidade. `persistence/postgres.py` resolve a sessão ativa e usa lock transacional por proprietário. Uma conclusão confirmada grava o snapshot, o recorde agregado e a marca de conclusão única na mesma transação. No perfil isolado, a reconciliação idempotente repara a interrupção entre a gravação do snapshot terminal e a atualização do recorde. Configuração dos perfis locais.

Jornadas e início do Grimório conferem a revisão da posição com `If-Match`. Jogada e adaptação do Duelo usam os tokens da decisão e da mão. Após perder uma resposta, o cliente consulta a posição confirmada antes de permitir outra ação. Nenhuma ação de jogo precisa ser reenviada automaticamente.

## Compatibilidade e disponibilidade

Os snapshots versionam o envelope e o formato de replay separadamente. Os motores usam fontes de aleatoriedade independentes para distribuição de cartas, ofertas e políticas. A retomada reproduz a partida pela seed e pelo contexto persistidos, junto com a trilha de ações e a posição da mão. Esses dados permanecem no armazenamento do servidor.

Os leitores conservam `RULES_VERSION` como referência clássica e de progressão. As partidas do Grimório distinguem o perfil estratégico atual do histórico `lab-p03:4`, mantendo as regras originais de cada replay. O checkpoint de ML também valida dimensões, versão de regras e catálogo conforme seu contrato. Uma falha de leitura de modelo mantém disponível a política heurística nos fluxos que preveem fallback.

Um slot incompatível ou corrompido preserva sua revisão e informa a recuperação de forma isolada. As outras modalidades continuam acessíveis. Substituir um slot ilegível exige a revisão observada e consentimento explícito. Storage indisponível, capacidade esgotada e revisão obsoleta têm respostas próprias. A Function preserva `Retry-After` e distingue o `503` da aplicação da sobrecarga do servidor de origem.

## Observabilidade

Pages gera um UUID aleatório para cada pedido e o mantém nas tentativas de bootstrap. FastAPI aceita a correlação fornecida pela borda autenticada e gera seu próprio identificador nas demais chamadas. A resposta inclui `X-Request-Id`.

A API escreve um evento JSON por requisição, com o template da rota ou uma categoria fixa, método, status, latência, código de erro, identificador de release e versão do jogo. A telemetria mantém fora do registro o caminho bruto, a query, os cabeçalhos de autorização, IDs de proprietário, sementes e conteúdo de jogo. Os logs usam a saída padrão. A borda registra métricas nos cabeçalhos existentes, sem coletor externo.

O status registra o código dos cabeçalhos. Se o corpo não chega ao envio final, o evento recebe `error_code: "response_interrupted"`. Para contar respostas 200 concluídas com sucesso, filtre por `status == 200` e `error_code == null`.

`Server-Timing` separa a duração da borda (`arcane_edge`), o tempo somado dos pedidos à origem (`arcane_origin`), o número de tentativas (`arcane_attempts`) e o tempo de processamento até os cabeçalhos em FastAPI (`arcane_api`). A Function encaminha a métrica da API quando o identificador da resposta corresponde à requisição. Uma falha anterior à aplicação fica visível nas métricas da borda.

`GET /api/health` indica saúde do processo. `GET /api/ready` é protegido pela borda, consulta o armazenamento web e identifica release, versão do jogo e versão de regras.

## Registro histórico da publicação web

O plano anterior ao Goal 08 propôs Cloudflare Pages, FastAPI, Render e Supabase, distribuição web gratuita e execução local offline. A beta implementou essa topologia para jogo individual. Multiplayer 1x1 e monetização constavam como limitações de escopo do planejamento. O guia da beta web registra a topologia implantada e as evidências de homologação.
