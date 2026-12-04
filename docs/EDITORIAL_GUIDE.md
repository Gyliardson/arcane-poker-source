# Guia editorial do Arcane Poker

O texto do Arcane Poker ajuda o jogador a tomar decisões à mesa e dá voz às pessoas e aos lugares do Véu. O português brasileiro define a intenção de cada mensagem. Inglês e espanhol latino-americano recriam essa intenção com o vocabulário e a sintaxe de cada público.

## Voz por contexto

| Contexto | O que escrever |
| --- | --- |
| Interface e conta | Comece a ação com um verbo específico, como `Continuar expedição` ou `Excluir conta`. Use um substantivo para identificar uma seção. Em confirmações, nomeie o efeito antes da ação definitiva. |
| Combate | Comece por quem agiu ou pelo efeito que mudou a decisão. Escreva `Você trocou uma carta da sua mão` quando a troca ocorreu. Preserve a diferença entre anunciar um alvo, bloquear o poder e resolver o efeito. |
| Poderes e artefatos | No resumo, dê o efeito e a condição que muda a decisão. Nas regras, siga a ordem do jogo e indique fase, custo, alvos, limites, duração, exceções e visibilidade quando pertinentes. |
| Tutorial e Códice | Ensine uma ação por vez, usando os nomes que o jogador vê nos controles. Apresente `2+3` com as cartas à vista. Deixe exceções e comparações de variantes na consulta sob demanda. |
| Narrativa e personagens | Dê a cada fala uma intenção, um interlocutor e um motivo para ocorrer naquela cena. Um mercador negocia sobre objetos concretos. Um rival analisa ou provoca de acordo com sua personalidade. Use detalhes do cenário que o jogador pode relacionar ao que vê. |
| Eventos e recompensas | A narrativa situa a escolha. As opções apresentam benefício, preço e risco antes da confirmação. Após a escolha, mostre o ganho que o jogo aplicou e o próximo passo disponível. |
| Erros e espera | Diga o que falhou e o que o jogador pode fazer. Use `A conexão caiu. Tente novamente para retomar o duelo.` quando a recuperação confirma o estado no servidor. Afirme que o progresso foi salvo somente quando houver confirmação. |
| Acessibilidade | Dê nomes descritivos a controles, cartas, fases, estados e ícones. A ação de um controle deve ter o mesmo nome na interface visível e no leitor de tela. Preserve os sinais, as unidades e o dono dos recursos. |

- Em português, use `você` nas instruções e verbo no infinitivo nos botões. Use maiúscula inicial em rótulos e períodos completos em instruções e mensagens. Preserve nomes próprios e diacríticos. Use travessão de forma excepcional, quando a fala ou o ritmo da cena pedir.
- Leia em voz alta. Corte frases de aquecimento, repetições, adjetivos de intensidade e jargão de implementação. Substitua abreviações como `MD5` por texto que permita prever o que acontece, como `Melhor de 5`. Para mensagens de alerta, prefira indicar o que mudou e a ação disponível.
- Em inglês, use verbos diretos e `you`. Mantenha os termos de pôquer que o público reconhece. Leia instruções completas, inclusive com parâmetros longos, para evitar ordem e preposições calcadas no português.
- Em espanhol latino-americano, use `tú` no diálogo com o jogador e infinitivo em botões. Use `ustedes` quando houver interlocutores no plural. Use `mazo`, `palo` e `carta de mano`. Use abertura de interrogação e de exclamação quando couber. Evite regionalismos que distraiam da intenção da fala.
- Trate os exemplos de idioma como referências de uso. Uma pessoa que revisa uma tradução precisa da tela, do estado, da intenção, do papel de cada parâmetro e das restrições de espaço. Dê uma mensagem inteira a cada contexto gramatical e delegue plurais e formatos ao catálogo e à localidade.

## Glossário canônico

Use os termos a seguir ao compor mensagens. Capitalize substantivos comuns na abertura do rótulo e em nomes próprios. Use `carta da mão` e `carta da mesa` ao apresentar a regra, com `carta privada` e `carta comunitária` nas referências técnicas em português. Aplique a equivalência pelo conceito, levando em conta posse, número e contexto da frase. Os nomes específicos de poderes, artefatos, eventos e rivais pertencem à entrada do catálogo associada ao identificador de cada item.

| Conceito | Português (Brasil) | English | Español (Latinoamérica) |
| --- | --- | --- | --- |
| Marca | Arcane Poker | Arcane Poker | Arcane Poker |
| Mundo | Véu | Veil | Velo |
| Modo de exploração | Expedições | Expeditions | Expediciones |
| Modo narrativo | Crônicas | Chronicles | Crónicas |
| Campanha narrativa | A Primeira Travessia | The First Crossing | La primera travesía |
| Modo de confronto único | Duelo Independente | Independent Duel | Duelo independiente |
| Variante histórica | Campanha Clássica | Classic Campaign | Campaña clásica |
| Referência de regras | Códice | Codex | Códice |
| Histórico da mesa | Crônica do Duelo | Duel Chronicle | Crónica del duelo |
| Escala da partida | duelo / mão / fase | duel / hand / phase | duelo / mano / fase |
| Duração do duelo | melhor de 5 | best of 5 | al mejor de 5 |
| Oponente em jogo | rival | opponent | rival |
| Prioridade em jogo | Sua vez | Your turn | Tu turno |
| Resposta a um poder hostil | Reação defensiva | Defensive reaction | Reacción defensiva |
| Ações da mesa | Passar / Concentrar | Pass / Concentrate | Pasar / Concentrar |
| Recurso de conjuração | Arcana | Arcana | Arcana |
| Recurso tático | Foco Arcano / Foco | Arcane Focus / Focus | Foco arcano / Foco |
| Moeda da jornada | Fragmentos Arcanos / Fragmentos | Arcane Shards / Shards | Fragmentos arcanos / Fragmentos |
| Formação de poderes | grimório | grimoire | grimorio |
| Formação 3+1+2 | poder fixo / adaptável / reserva | fixed spell / adaptable spell / reserve | poder fijo / adaptable / de reserva |
| Itens de jogo | poder / artefato / aprimoramento | spell / artifact / upgrade | poder / artefacto / mejora |
| Escolas | Manipulação / Informação / Proteção / Interferência | Manipulation / Information / Protection / Interference | Manipulación / Información / Protección / Interferencia |
| Fases estratégicas em ordem | Despertar / Revelação / Convergência / Ascensão / Destino | Awakening / Revelation / Convergence / Ascension / Destiny | Despertar / Revelación / Convergencia / Ascensión / Destino |
| Fases clássicas em ordem | Flop / Turn / River | Flop / Turn / River | Flop / Turn / River |
| Comparação final | Showdown | Showdown | Showdown |
| Composição estratégica | regra 2+3 | 2+3 rule | regla 2+3 |
| Tipos de carta | carta da mão / carta da mesa | private card / community card | carta de mano / carta comunitaria |
| Carta inicialmente lacrada | Carta Selada | Sealed Card | Carta sellada |
| Partes do baralho | baralho / topo / fundo / descarte | deck / top / bottom / discard pile | mazo / parte superior / fondo / descarte |
| Naipes | paus / ouros / copas / espadas | clubs / diamonds / hearts / spades | tréboles / diamantes / corazones / picas |
| Ato I | Claustro de Esmeralda | Emerald Cloister | Claustro Esmeralda |
| Ato II | Observatório de Âmbar | Amber Observatory | Observatorio de Ámbar |
| Ato III | Abismo de Ametista | Amethyst Abyss | Abismo de Amatista |
| Funções e locais de jornada | Guardião / Mercador / Santuário | Guardian / Merchant / Sanctuary | Guardián / Mercader / Santuario |
| Loja | Empório Arcano | Arcane Emporium | Emporio Arcano |
| Oferta do mercador | Renovar estoque | Refresh stock | Renovar inventario |

| Valor do avaliador | Português (Brasil) | English | Español (Latinoamérica) |
| --- | --- | --- | --- |
| 0 | Carta alta | High card | Carta alta |
| 1 | Um par | One pair | Un par |
| 2 | Dois pares | Two pair | Doble par |
| 3 | Trinca | Three of a kind | Trío |
| 4 | Sequência | Straight | Escalera |
| 5 | Flush | Flush | Color |
| 6 | Full house | Full house | Full |
| 7 | Quadra | Four of a kind | Póker |
| 8 | Straight flush | Straight flush | Escalera de color |
| 9 | Royal flush | Royal flush | Escalera real |

Indique a categoria da mão e destaque as duas cartas privadas e as três comunitárias que formam aquela combinação em `2+3`. Use `turno` em espanhol para a vez de agir e `Turn` para a fase clássica, inclusive no mesmo contexto quando necessário. [Avaliador de mãos](../backend/arcane_poker/engine/evaluator.py).

## Revisão em jogo

1. Antes de editar, responda às [oito perguntas de UX cognitiva](COGNITIVE_UX_GUIDELINES.md#3-the-8-mandatory-questions-for-every-new-information-element) e confira a superfície no [sistema visual](DESIGN_SYSTEM.md). Localize quem lê, quando, onde a atenção está e que decisão depende do texto. A faixa de prioridade informa de quem é a vez. A faixa focal descreve o evento. A carta ou o HUD preserva o estado relevante. A Crônica registra a sequência autorizada para consulta posterior.
2. Confira a afirmação contra o perfil de regras efetivo. Valide valores antes e depois, alvo, visibilidade, precedência, duração e limites. Use um caso de fronteira para cada restrição que mudar a escolha. Se o efeito é variável, comunique o valor aplicado ou explicite a condição.
3. Leia cada idioma na tela e durante a ação no ritmo normal, rápido e com movimento reduzido, inclusive com áudio mudo. Combine nomes longos, zero, um, vários, valores máximos e condições raras. Confira rótulos acessíveis, ordem de foco, caracteres, expansão, quebras e truncamento no desktop e no celular. Use pseudolocalização para ampliar a cobertura de encaixe.
4. Para cada falha, registre idioma, tela, chave, variante, estado ou seed, ação que a reproduz, evidência e resultado esperado. Trate como crítica a falha que revela informação oculta, impede ação necessária, induz gasto ou decisão tática errada, ou torna incerto o estado do progresso. Trate como alta a que impede compreender uma mensagem importante em um idioma ou largura suportada. Registre como editorial um problema de fluidez, tom ou pontuação cujo significado permaneça claro.
5. Faça uma revisão independente para comparar o significado entre idiomas nas telas em que o texto aparece. Registre quem revisou, a versão, os fluxos percorridos e as limitações. Registre separadamente revisão independente, revisão por falante nativo e playtest humano. As verificações automatizadas cobrem a estrutura. A compreensão exige observar a leitura e a decisão de jogadores.

## Amostra para avaliação editorial

| Contexto | Antes | Proposta em pt-BR | Conferência |
| --- | --- | --- | --- |
| Portal | Monte o grimório 3+1+2 e desafie qualquer arquétipo. | Prepare seu grimório e escolha um rival. | O portal abre a preparação e a escolha de rival. A regra 3+1+2 pertence à preparação e ao Códice. |
| Combate · Investida Arcana | Você substituiu uma privada. | Você trocou uma carta da sua mão. | A mensagem vem após a troca e respeita o que a perspectiva do jogador pode ver. |
| Poder · Presságio | Preparo Instantâneo: revela privadamente o topo do baralho (+1 Foco) sem passar a vez. | Veja a carta do topo e ganhe até 1 Foco. Você ainda pode agir nesta fase. | `Presságio` observa sem comprar e preserva a ação normal. O ganho respeita o limite de Foco e a consulta é privada. |
| Artefato · Meditação Profunda | Transforma Concentrar em uma ferramenta de acúmulo superior: passa a conceder +2 Arcana (respeitando sua capacidade) e preserva seu Foco Arcano ativo. | Ao Concentrar, ganhe 2 Arcana até o limite da sua reserva e mantenha o Foco que já tem. | O modificador define ganho de 2. O motor limita o saldo à capacidade e preserva o Foco. |
| Tutorial · regra 2+3 | Regra 2+3: no Showdown, a mão final usa exatamente 2 cartas privadas + 3 comunitárias. | No Showdown, sua melhor mão usa exatamente 2 cartas suas e 3 da mesa. | O avaliador estratégico compara as combinações de exatamente 2 cartas privadas e 3 da mesa. |
| Narrativa · Espelho Cartográfico | Um espelho de mercúrio reflete os salões adiante, revelando nós velados ou dobrando um atalho arcano. | No mercúrio do espelho aparecem salas que você ainda não visitou. Por um instante, dois corredores distantes parecem se tocar. | O relato sugere o mapa e a possibilidade de um atalho. A opção do evento informa o custo em vida e o resultado disponível antes da escolha. |

Para o Duelo Independente, Expedições e Crônicas, descreva as fases de Despertar a Destino e indique a abertura privada da Carta Selada na Convergência como regra geral. A Ampulheta da Convergência adianta a abertura para a Revelação. Durante o duelo, represente a fase exibida pelo jogo e informe o ganho de Arcana efetivamente aplicado ao Concentrar. Na Campanha Clássica, use a sequência de fases e a composição de mãos do perfil clássico. [Configuração de variantes](../backend/arcane_poker/lab/variants.py), [motor estratégico](../backend/arcane_poker/lab/engine.py), [avaliador 2+3](../backend/arcane_poker/lab/evaluator_2plus3.py), [modificadores de artefatos](../backend/arcane_poker/progression/modifiers.py) e [geração de eventos](../backend/arcane_poker/progression/events.py).

## Referências aplicadas

- Use o vocabulário do jogador, dê retorno no momento da ação, deixe o estado estratégico disponível para consulta e ofereça recuperação explícita. Mantenha a orientação ao lado do controle ao qual se refere. [Nielsen Norman Group, 10 Usability Heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [Xbox Accessibility Guidelines, UI context](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/114), [Xbox Accessibility Guidelines, Error messages and destructive actions](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/115).
- Evite que a descrição do próximo passo concorra com a leitura das cartas. Introduza uma regra no momento em que ela ajuda o jogador e deixe as demais em consulta. Use a pesquisa de carga cognitiva e atenção para orientar a distribuição da informação. Ajuste tempos com observação do jogo. [John Sweller, Cognitive Load During Problem Solving](https://onlinelibrary.wiley.com/doi/abs/10.1207/s15516709cog1202_4), [GDC, entrevista com Celia Hodent](https://gdconf.com/article/interview-celia-hodent-talks-teaching-ux-and-ethics-in-masterclass/), [Xbox Accessibility Guidelines, Time limits](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/116).
- Revise em contexto e forneça uma forma de reproduzir cada fala rara, alerta ou consequência. Faça a linha narrativa dialogar com a decisão que o jogador pode realmente tomar. [IGDA, Best Practices for Game Localization](https://igda.org/resources-archive/best-practices-for-game-localization/), [IGDA, How to Get the Most from LQA](https://igda.org/news-archive/how-to-get-the-most-from-lqa-what-it-is-and-best-practices/), [GDC, inkle, Adventures in Text](https://www.gdcvault.com/play/1021774/).
- Indique a localidade no HTML, escreva mensagens completas e confira expansão no layout com fontes reais. [W3C, Language tags in HTML and XML](https://www.w3.org/International/articles/language-tags/), [W3C, Working with Composite Messages](https://www.w3.org/International/articles/composite-messages/index.en.html), [W3C, Text size in translation](https://www.w3.org/International/articles/article-text-size), [WCAG 2.2, idioma da página e das partes](https://www.w3.org/TR/WCAG22/#readable), [Xbox Accessibility Guidelines, Text display](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101).
- Confira nomes de fases, cartas e combinações na terminologia de pôquer de cada público. A regra 2+3 e os efeitos de magia seguem os perfis do Arcane Poker. [PokerStars, glossário em pt-BR](https://www.pokerstars.com/pt-BR/poker/terms/), [PokerStars, regras em inglês](https://www.pokerstars.com/en/poker/games/rules/), [PokerStars, classificação de mãos em es-419](https://www.pokerstars.com/es-419/poker/games/rules/hand-rankings/).
