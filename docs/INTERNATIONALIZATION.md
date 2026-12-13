# Internacionalização do Arcane Poker

O código usa IDs estáveis para regras, ações, cartas, poderes, artefatos e eventos. O cliente transforma os IDs e parâmetros autorizados em mensagens no idioma do jogador. A mesma partida pode ser apresentada em idiomas diferentes a partir dos dados de cada perspectiva, sem duplicar as regras no frontend.

## Preferência e carregamento

- `pt-BR` é a fonte editorial. `en` é o fallback global. As variantes de português, inglês e espanhol resolvem para `pt-BR`, `en` e `es-419`.
- **Configurações > Idioma** oferece **Automático** e as escolhas explícitas. Automático percorre `navigator.languages` na ordem indicada, depois tenta `navigator.language`. A escolha explícita prevalece. A chave `arcane_poker_locale` aceita os três idiomas históricos e `auto`.
- A escolha local é independente da sessão de jogo e dos saves. Quando a gravação persistente falha, usa-se a sessão da aba quando disponível. Se ambos os armazenamentos estiverem bloqueados, a escolha permanece na memória da página.
- Durante a troca, a interface mantém o idioma anterior até concluir a carga. Se o catálogo solicitado falhar, a interface recorre ao inglês e conserva a preferência. Configurações mantém um aviso junto ao seletor. Selecionar novamente ou recarregar permite tentar a carga outra vez.
- Jogo e Conta compartilham o provider React do jogo. A entrada carrega o idioma negociado. Quando outro catálogo falha por inteiro, carrega inglês sob demanda. Em caso de mensagem ausente ou incompatível, busca o catálogo inglês e reapresenta a mensagem quando ele chega. Enquanto aguarda, pode usar a frase legada autorizada. Se as duas cargas iniciais falharem, o painel fica disponível em inglês com nova tentativa.
- Páginas estáticas usam `readLocalePreference` e `loadLanguage` em `i18n/locale.ts` com o catálogo da página. Sobre e Feedback incluem apenas o inglês de suas próprias páginas no grafo inicial e carregam os outros idiomas sob demanda. Atualize o título e `html.lang` com o idioma aplicado. O HTML inicial de Sobre preserva os destinos jurídicos.
- O código usa FormatJS com ICU MessageFormat sobre as APIs `Intl` do navegador. Mensagens completas permitem trocar a ordem dos parâmetros, escolher formas plurais e formatar números conforme a localidade. As traduções são entregues com a build. [FormatJS](https://formatjs.github.io/docs/intl-messageformat/), [Sintaxe ICU](https://formatjs.github.io/docs/core-concepts/icu-syntax/).

## Adicionar ou alterar uma mensagem

1. Consulte o [guia editorial](EDITORIAL_GUIDE.md) e faça a revisão cognitiva antes de alterar uma superfície. Confirme a mecânica no motor e revise primeiro o pt-BR.
2. Escolha o catálogo do domínio em `frontend/src/i18n/catalogs/<locale>/`. Use uma chave semântica como `table.deckCount`. Em telas React, obtenha `t` de `useI18n()`. Em formatadores, receba `t` explicitamente para usar a localidade da tela.
3. Escreva a mensagem completa em cada idioma. Use `{count, number}` para números e `{count, plural, one {# carta} other {# cartas}}` quando a palavra mudar. Use `{value, select, id {...} other {...}}` para variantes controladas por IDs. Para uma situação como zero tentativas restantes, escolha uma forma explícita com `=0` se o sentido exigir. Os parâmetros e os IDs da seleção são parte do contrato.
4. Revise as traduções frente ao novo texto-fonte. No diretório `frontend`, execute `npm run check:i18n -- --review en table.deckCount` e repita para `es-419`. Cada comando registra a revisão daquele idioma e indica as revisões que ainda faltam. Inclua a revisão modificada no commit. Para retirar uma mensagem, remova também as duas entradas de revisão referentes à chave.
5. Execute `npm run check:i18n` e verifique a tela nos três idiomas. No perfil local, `/?pseudo=1` aplica pseudoexpansão aos literais sem alterar números, identificadores ou nomes interpolados. A configuração de tradução aparece no Portal e durante a partida. Jogue nos diferentes ritmos e inspecione as mensagens no momento em que aparecem.

O verificador compara chaves, domínios, assinaturas ICU e a versão do texto-fonte registrada por localidade. Também procura literais diretamente exibidos em JSX e em atributos acessíveis e valida as referências literais a `t`. `npm run check:i18n -- --inventory` lista essas superfícies, com um filtro opcional de caminho. O inventário de exceções registra ocorrências específicas das ferramentas locais de diagnóstico e protótipos históricos. Conteúdo por ID e parâmetros gerados são verificados no contrato do domínio e em testes de integração.

## Backend, compatibilidade e perspectiva

O backend envia texto legado quando já faz parte do contrato. Mensagens estruturadas acrescentam chave e parâmetros ao JSON. O cliente tenta a mensagem no idioma aplicado, a mensagem em inglês e o texto legado disponível, nessa ordem. Erros usam códigos para apresentar instruções de recuperação. Detalhes técnicos ficam nos diagnósticos.

Adicione metadados de apresentação depois de verificar perspectiva e visibilidade do evento. Um parâmetro só pode conter informação já autorizada naquele momento. Mantenha chaves e valores semânticos fora da identidade do save. Para uma regra com variação, indique a versão textual específica por ID. Consulte o inventário de backend.

## Incluir outro idioma

Cadastre o código BCP 47, o idioma de detecção e o nome exibido no seletor em `i18n/locales.json`. Adicione um diretório de catálogos com o mesmo contrato e um `index.ts` de entrada como os idiomas existentes. Inclua `about.json` para a página Sobre e registre as revisões de fonte. Confira formatação `Intl`, regras plurais, fonte e leitura por tecnologia assistiva antes de disponibilizar a opção.
