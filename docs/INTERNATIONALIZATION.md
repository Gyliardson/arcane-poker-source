# Internacionalização do Arcane Poker

O código usa IDs estáveis para regras, ações, cartas, poderes, artefatos e eventos. O cliente transforma os IDs e parâmetros autorizados em mensagens no idioma do jogador. A mesma partida pode ser apresentada em idiomas diferentes a partir dos dados de cada perspectiva, sem duplicar as regras no frontend.

## Preferência e carregamento

- `pt-BR` é a fonte editorial e o idioma de fallback. `en` cobre as preferências de inglês. `es-419` identifica o espanhol latino-americano.
- A escolha em **Configurações > Idioma** tem prioridade sobre os idiomas do navegador. A preferência fica no armazenamento do navegador e é independente da sessão, dos saves e das demais configurações do perfil. A troca atualiza `html.lang` e a árvore existente do jogo.
- Cada catálogo é carregado como um módulo por idioma. A página Sobre carrega seu próprio catálogo e usa o HTML em português se JavaScript ou o catálogo estiver indisponível. Durante a troca a interface mantém o idioma anterior até o novo catálogo carregar. Em caso de falha é possível selecionar o idioma novamente.
- O código usa FormatJS com ICU MessageFormat sobre as APIs `Intl` do navegador. Mensagens completas permitem trocar a ordem dos parâmetros, escolher formas plurais e formatar números conforme a localidade. As traduções são entregues com a build. [FormatJS](https://formatjs.github.io/docs/intl-messageformat/), [Sintaxe ICU](https://formatjs.github.io/docs/core-concepts/icu-syntax/).

## Adicionar ou alterar uma mensagem

1. Consulte o [guia editorial](EDITORIAL_GUIDE.md) e faça a revisão cognitiva antes de alterar uma superfície. Confirme a mecânica no motor e revise primeiro o pt-BR.
2. Escolha o catálogo do domínio em `frontend/src/i18n/catalogs/<locale>/`. Use uma chave semântica como `table.deckCount`. Em telas React, obtenha `t` de `useI18n()`. Em formatadores, receba `t` explicitamente para usar a localidade da tela.
3. Escreva a mensagem completa em cada idioma. Use `{count, number}` para números e `{count, plural, one {# carta} other {# cartas}}` quando a palavra mudar. Use `{value, select, id {...} other {...}}` para variantes controladas por IDs. Para uma situação como zero tentativas restantes, escolha uma forma explícita com `=0` se o sentido exigir. Os parâmetros e os IDs da seleção são parte do contrato.
4. Revise as traduções frente ao novo texto-fonte. No diretório `frontend`, execute `npm run check:i18n -- --review en table.deckCount` e repita para `es-419`. Cada comando registra a revisão daquele idioma e indica as revisões que ainda faltam. Inclua a revisão modificada no commit. Para retirar uma mensagem, remova também as duas entradas de revisão referentes à chave.
5. Execute `npm run check:i18n` e verifique a tela nos três idiomas. No perfil local, `/?pseudo=1` aplica pseudoexpansão aos literais sem alterar números, identificadores ou nomes interpolados. A configuração de tradução aparece no Portal e durante a partida. Jogue nos diferentes ritmos e inspecione as mensagens no momento em que aparecem.

O verificador compara chaves, domínios, assinaturas ICU e a versão do texto-fonte registrada por localidade. Também procura literais diretamente exibidos em JSX e em atributos acessíveis e valida as referências literais a `t`. `npm run check:i18n -- --inventory` lista essas superfícies, com um filtro opcional de caminho. O inventário de exceções registra ocorrências específicas das ferramentas locais de diagnóstico e protótipos históricos. Conteúdo por ID e parâmetros gerados são verificados no contrato do domínio e em testes de integração.

## Backend, compatibilidade e perspectiva

O backend envia texto legado quando já faz parte do contrato. Mensagens estruturadas acrescentam chave e parâmetros ao JSON. Em caso de cabeçalho fora de sincronia entre frontend e backend, o cliente procura primeiro a mensagem do idioma escolhido, depois a fonte e, quando disponível, o texto legado. Erros usam códigos para apresentar instruções de recuperação. Detalhes técnicos ficam nos diagnósticos.

Adicione metadados de apresentação depois de verificar perspectiva e visibilidade do evento. Um parâmetro só pode conter informação já autorizada naquele momento. Mantenha chaves e valores semânticos fora da identidade do save. Para uma regra com variação, indique a versão textual específica por ID. Consulte o [inventário de backend](GOAL09_2_BACKEND_AUDIT.md).

## Incluir outro idioma

Cadastre o código BCP 47, o idioma de detecção e o nome exibido no seletor em `i18n/locales.json`. Adicione um diretório de catálogos com o mesmo contrato e um `index.ts` de entrada como os idiomas existentes. Inclua `about.json` para a página Sobre e registre as revisões de fonte. Confira formatação `Intl`, regras plurais, fonte e leitura por tecnologia assistiva antes de disponibilizar a opção.
