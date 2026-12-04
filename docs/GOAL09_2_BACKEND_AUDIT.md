# Goal 09.2 · Textos e contratos do backend

## Inventário e impacto

| Superfície | Origem | Mudança | Impacto |
| --- | --- | --- | --- |
| Crônica e sequência do duelo | `engine/match_engine.py`, `lab/engine.py`, `engine/observation.py`, `api/events.py` | Chaves `chronicle.*` e parâmetros autorizados. A Crônica conserva a ordem e o recorte por `log_seq`. | Alto. Ler uma troca, defesa ou gasto errado afeta a próxima decisão. |
| Indisponibilidade e ações | `engine/actions.py`, `engine/match_engine.py`, `lab/engine.py` | Chaves `availability.*`, saldo e custo em campos numéricos. A fase e a reação continuam determinadas pelo motor. | Alto. A mensagem precisa explicar como voltar a agir. |
| Resultado da mão | `engine/evaluator.py`, `lab/evaluator_2plus3.py` | O cliente usa categoria e desempates autorizados para o veredito. A explicação antiga permanece no contrato para clientes existentes. | Alto. A combinação 2+3 e a carta decisiva precisam continuar rastreáveis. |
| Catálogos de poderes e melhorias | `config/balance.py`, `lab/power_catalog.py`, `lab/session.py`, `progression/upgrades.py` | Catálogos em três idiomas por IDs de poderes e variantes de texto. | Alto. Cada regra deve descrever o perfil e a melhoria realmente ativos. |
| Catálogos de jornada | `progression/artifacts.py`, `starter.py`, `events.py`, `economy.py`, `guardians.py`, `models.py` | Traduções por ID para artefatos, núcleos, Guardiões, eventos e contratos. A escolha do Oráculo só revela o resultado depois da resolução. | Alto para requisitos e resultados. Médio para títulos e narrativa. |
| Histórico de jornada | `progression/journey_manager.py`, `roguelike/run_manager.py` | IDs opcionais de rival, passagem, condição e evento. Novos resultados guardam deltas realizados e os IDs dos ativos envolvidos. | Médio. Os IDs permitem acompanhar a jornada ao trocar de idioma. |
| Decisões dinâmicas de jornada e campanha | `progression/events.py`, `rewards.py`, `merchant.py`, `map_generator.py`, `map_models.py`, `enemies.py`, `roguelike/events.py`, `grimoire.py`, `enemies.py` | O cliente usa escolha, tipo, ativo e contexto para compor os textos publicados. Os campos históricos servem de fallback quando um save antigo contém apenas uma frase. | Alto para trocas, custos e contrapartidas. Médio para a leitura do mapa e narrativa. |
| Erros e conta | `api/app.py`, `journey_routes.py`, `lab_routes.py`, `player_sessions.py`, `web_runtime.py`, `request_limits.py` | Chave semântica e parâmetros ao lado do `detail` legado, com o mesmo código HTTP e os mesmos cabeçalhos. Erros de domínio reconhecidos mantêm a causa acionável. Outros comandos inválidos recebem uma recuperação geral traduzida. | Alto. Sessão, progresso e ação indisponível exigem caminhos de recuperação diferentes. |
| Códice da campanha | `config/balance.py`, `api/session.py` | Arquétipos, modificadores e desbloqueios em três idiomas. | Médio. Disponíveis sob consulta. |
| Diagnósticos e persistência | `persistence/`, configuração de hospedagem, telemetria de treino, logs operacionais | Identificadores, exceções técnicas, algoritmos e chaves de armazenamento mantêm seus formatos. | Interno. A recuperação visível ao jogador usa o contrato de erro da API. |

## Informação no momento da decisão

| Informação necessária | Por que e quando | Foco visual | Tempo, redundância e permanência | Modos |
| --- | --- | --- | --- | --- |
| Causa de bloqueio, custo e saldo | Na escolha de um poder ou ao concentrar, para o jogador saber qual ação ainda cabe. | Poder ou botão de concentração. | Visível enquanto a ação estiver indisponível. O saldo persistente fica no HUD e a razão no controle. | Mesmo contrato em Normal, Rápida e Movimento Reduzido, inclusive sem áudio. |
| Conjuração, reação e consequência pública | No evento causal, para entender o que mudou e decidir o próximo passo. | Faixa focal na primeira leitura e Crônica para consultar. | O cliente calcula o orçamento a partir da frase localizada. O histórico aparece de acordo com `log_seq` e fica disponível para consulta. | O servidor conserva o mesmo fluxo de eventos. O cliente mantém pausa, avanço e resumo persistente em Movimento Reduzido. |
| Regras, alvo, valores e efeitos de uma melhoria | Na preparação ou consulta, para comparar poderes e prever seu uso antes da conjuração. | Códice, texto do poder e dossiê. | Disponível sob demanda. A definição da variante e da melhoria vem dos mesmos IDs de jogo usados na partida. | Leitura manual em todos os modos e com áudio mudo. |
| Benefício, risco e resultado na jornada | Antes de confirmar, para comparar escolhas. Depois da confirmação, para explicar a mudança aplicada. | Câmara do evento, ficha da oferta ou resultado na jornada. | Benefício e risco persistem na escolha. O resultado permanece disponível conforme o fluxo existente. A previsão do Oráculo fica privada até a resolução. | A escolha tem a mesma duração e os mesmos dados em todos os modos. |
| Erro acionável | Quando a operação falhar, para retomar a sessão, atualizar a partida ou trocar a seleção. | Painel já aberto ou ponto de interrupção. | Permanece legível até a próxima ação relevante. A mensagem traduzida usa apenas os parâmetros da resposta confirmada. | Independente de animação e áudio. |

## Compatibilidade

O idioma é resolvido pelo cliente. `PlayerText` associa uma chave e parâmetros escalares ao texto português que os clientes anteriores já recebem. O campo `message_key` acompanha `message` ou `log_message`. A disponibilidade usa o mesmo formato com os prefixos `disabled_reason` e `concentrate_disabled_reason`.

Os parâmetros da Crônica descrevem fatos já autorizados. Cartas que ainda não foram reveladas, posições da pilha e escolhas privadas continuam fora do histórico público. O resultado sorteado do Oráculo permanece no estado privado até o jogador abrir o selo.

A gravação de duelo continua baseada no rastro de ações, nas regras e no estado necessário para repetir as decisões. A restauração recompõe as mensagens sem depender de traduções salvas. A serialização histórica de cada linha do motor preserva o formato da verificação de replay P02. A visão autorizada acrescenta os campos de apresentação depois dessa serialização.

Nos catálogos, `id` identifica a regra e `text_id` seleciona uma variante de redação. Investida, Oráculo e Presságio podem ter regras diferentes entre os perfis. `upgrade_text_id` distingue a Transmutação Precisa que permite escolher o destino da carta prevista. Um cliente anterior pode ler os campos de texto já existentes. Um cliente localizado pode trocar de idioma usando os mesmos dados, sem pedir outro sorteio ou alterar o estado.

Os testes cobrem chaves emitidas, autorização de metadados, sigilo do Oráculo, erros HTTP, leitura de snapshots anteriores e restauração da Crônica. A homologação visual e a revisão linguística contextual pertencem à evidência do marco de integração.

## Revisão independente da integração

A conferência confrontou os catálogos em português, inglês e espanhol latino-americano com as ramificações do motor clássico e do motor estratégico. O problema de leitura mais frequente estava na Crônica. Os nomes dos rivais e os pronomes do jogador usavam a mesma flexão. A Crônica agora distingue as duas perspectivas e mantém o resultado no ponto de resolução. Os anúncios registram a tentativa sem prometer uma reação disponível.

| Caso revisto | Correção |
| --- | --- |
| Presságio e Olho Arcano | O resumo respeita o limite de Foco. Presságio mantém a ação normal disponível. |
| Pacto Arcano e Catalisador | Pacto verifica espaço na reserva antes do pagamento, inclusive com capacidade alterada. Catalisador usa carga quando Foco não aplicou desconto e gasta a carga mesmo que o rival bloqueie o poder. |
| Investida e Oráculo | A Investida original conserva o conhecimento das duas cartas quando o jogador mantém a própria. O texto do Oráculo distingue a invalidação por troca no clássico da invalidação após qualquer escolha no perfil estratégico. |
| Escudo, Âncora e Transposição | As descrições registram as interações adicionais do perfil estratégico e a ação consumida pela reação. |
| Meditação, Cadinho e Amuleto | O ganho de Meditação respeita a capacidade. As reações entram na sequência do Cadinho, cujo bônus se aplica a conjurações fora da reação. Amuleto só paga por derrota quando restar vida. |
| Resultado pelo limite de mãos | O parâmetro público `drawLimit` informa o empate do duelo no limite previsto pelas regras. O texto legado e a ordem do histórico permanecem consistentes com o replay. |

O FormatJS compilou 405 contratos de catálogo por idioma e renderizou as mensagens da Crônica com o jogador e com o rival como sujeito. Em dados descartáveis, passaram 11 casos de `test_player_text.py` e 35 casos de P02, P03.2B, P03.2C e artefatos. A reação bloqueada foi verificada nas duas perspectivas e ligada à linha correta pelo `log_seq`, sem revelar a carta protegida. Uma partida controlada de oito mãos confirmou a diferença entre empate de mão e empate do duelo. A revisão foi independente da implementação inicial. Ela cobriu o contrato, a renderização das mensagens e os ramos mecânicos citados. A aceitação das telas em movimento e por falantes nativos exige observação própria.
