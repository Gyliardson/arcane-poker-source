[English](README.md) · [Português (BR)](README.pt-BR.md) · [日本語](README.ja.md) · [Español](README.es.md)

# Arcane Poker

[Jogue Arcane Poker](https://arcanepoker.pages.dev/), um roguelike de pôquer tático para uma pessoa. Monte um grimório e jogue um Duelo, acompanhe os três atos de Crônicas ou explore as rotas ramificadas de Expedições. A Arcana alimenta poderes e reações defensivas. No showdown, o jogo explica quais duas cartas privadas e três comunitárias decidiram a mão.

### Capturas do jogo

As imagens mostram uma build local anterior. O Portal inclui o menu de desenvolvimento.

![Portal de Arcane Poker](reports/goal07_2b/captures/menu_1366x820.png)

[Showdown e comparação das mãos](reports/goal07_2b/captures/showdown_1024x768.png)

Jogue em português brasileiro, inglês ou espanhol latino-americano. Troque o idioma em **Configurações > Idioma**, inclusive durante um duelo. [Guia de internacionalização](docs/INTERNATIONALIZATION.md).

## Arquitetura

O motor Python controla o baralho, as ações válidas e os resultados. O FastAPI entrega ao cliente React a visão autorizada do jogador e a sequência de eventos. Cartas ocultas, seeds internas e ações futuras ficam no servidor. O backend hospedado confirma o progresso em transações PostgreSQL e serializa escritas por jogador. A função do Pages valida a origem e encaminha a API do jogo. O perfil local usa JSON e roda sem serviços hospedados. [Arquitetura](docs/ARCHITECTURE.md) · [Regras](docs/RULES_AND_POWERS.md)

A beta web usa oponentes heurísticos. O perfil de desenvolvimento inclui treinamento PPO com máscara de ações em CPU, checkpoints e benchmarks pareados com troca de assentos. [Treinamento e avaliação](docs/TRAINING.md)

## Execução local

Use Python 3.13 e Node.js 24.19.0. Execute a partir da raiz do checkout e abra [http://127.0.0.1:8000](http://127.0.0.1:8000/).

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-runtime.txt
Push-Location frontend
npm ci
npm run build
Pop-Location
.\start-dev.ps1
```

## Testes e validação de releases

A CI do repositório de desenvolvimento verifica lint, tipos, testes unitários e de integração com PostgreSQL descartável, builds local e web, testes da função de borda e Playwright. A CI também audita dependências e procura credenciais no checkout. Depois de instalar as dependências, confira a função do Pages localmente.

```powershell
Push-Location frontend
npm run check:i18n
node --test tests/*.test.mjs
Pop-Location
```

O Playwright cobre a mesa, os poderes, o comportamento visual ligado à acessibilidade, a persistência e os limites do perfil web com dados de teste. Mantenha os dados de teste numa pasta temporária.

A [CI do snapshot](.github/workflows/source-ci.yml) roda nas versões públicas do código com dados de teste descartáveis. O workflow verifica o código e as builds com acesso de leitura ao repositório e sem jobs de deploy.

## Limitações e créditos

A beta web oferece acesso como visitante e login opcional pelo Google. A API hospedada no plano gratuito pode demorar para iniciar. Use um computador para jogar na mesa. O código próprio deste snapshot é [source-available sob a PolyForm Noncommercial 1.0.0](LICENSE). O [escopo de licenciamento](LICENSING.md) preserva as concessões MIT anteriores e os termos de terceiros. [Créditos de áudio](docs/THIRD_PARTY_AUDIO_LICENSES.md). [Procedência do áudio](docs/AUDIO_PROVENANCE_MANIFEST.json) · [Política de contribuições](CONTRIBUTING.md) · [Relato privado de vulnerabilidades](SECURITY.md).
