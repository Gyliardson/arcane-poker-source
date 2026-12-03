# Treinamento de IA (Aprendizado por Reforço) — Guia Técnico

## Duelo estratégico e Jornadas — Goal 05

O treinador estratégico usa PyTorch em CPU e chama o mesmo `LabMatchEngine` das Jornadas. O episódio começa na primeira mão e termina com o resultado MD5 (`+1`, `0` ou `−1`). A coleta encerra duelos completos antes de atualizar a rede. Arcana, especializações e adaptação continuam na mesma trajetória. O codificador usa a vista autorizada e o dossiê que o assento pode consultar. Seeds internas, baralho desconhecido e formações privadas do rival ficam fora da codificação.

A versão inicial usa 1.711 valores e 424 índices, incluindo alvos compostos, reações, manter o grimório e escolher uma das duas reservas. A máscara vem das decisões do motor. As versões de ações, observações e regras estratégicas começam em `1.0.0`. `lab-p03:5` identifica a configuração herdada, e o checkpoint registra o hash dessa configuração. Ao mudar custos, transições ou significados de características e ações, atualize o contrato e reavalie. Checkpoints clássicos usam outro contrato.

Instale PyTorch CPU para executar os comandos abaixo. Na instalação por pacote, o extra `.[ml]` habilita o treino. As heurísticas e o servidor operam sem PyTorch. Execute na raiz do repositório e escolha um diretório novo de saída.

```powershell
$env:PYTHONPATH = 'backend'
$runDir = 'training_data/goal05/repro'
.\.venv\Scripts\python.exe -X utf8 -u -m arcane_poker.ml.strategic_cli train --output $runDir --updates 16 --rollout-steps 512 --eval-pairs 8 --threads 2 --max-seconds 330
.\.venv\Scripts\python.exe -X utf8 -u -m arcane_poker.ml.strategic_cli resume --checkpoint "$runDir/update-000016.pt" --additional-updates 16 --max-seconds 330
$selected = .\.venv\Scripts\python.exe -X utf8 -m arcane_poker.ml.strategic_cli select --training "$runDir/training.json"
.\.venv\Scripts\python.exe -X utf8 -u -m arcane_poker.ml.strategic_cli evaluate --checkpoint $selected --untrained "$runDir/update-000000.pt" --peer "$runDir/update-000032.pt" --pairs 24 --seed 1673050527 --output "$runDir/evaluation.json"
```

Escolha para `--peer` um arquivo diferente de `$selected`. Para um treinamento mais longo, fixe as atualizações adicionais e o limite de tempo. O limite é verificado entre atualizações. Se o processo parar antes da atualização solicitada, aponte `resume` para o maior `update-*.pt` na pasta. Mantenha ali os snapshots anteriores. O treinador restaura pesos, otimizador, contadores, geradores aleatórios e liga de oponentes. Com a mesma versão e configuração de CPU, o teste de retomada reproduz os pesos da execução contínua. `training.json` registra tempos, episódios, perdas e avaliações. Cada atualização também emite uma linha JSON no console.

A validação usa seeds a partir de `1013052202` para selecionar entre modelos treinados. O teste final usa uma faixa independente e as formações Risco e Híbrida para o candidato. Os pares trocam assentos, conservam cada formação com sua política e reaproveitam a seed. O bootstrap reamostra as unidades pareadas por seed.

### Integração local

O laboratório de desenvolvimento por linha de comando carrega checkpoints para comparação. O piloto está em `training_data/goal05/pilot/`, incluindo `update-000008.pt` para o modelo escolhido, `update-000016.pt` para a retomada e `update-000032.pt` para a extensão. As Jornadas usam os perfis heurísticos.

Para uma futura política qualificada em Expedições, `ARCANE_STRATEGIC_EXPEDITION_MANIFEST` aponta para um JSON local com `role` igual a `expedition` e os caminhos `checkpoint` e `evaluation`, relativos ao manifesto. A avaliação deve identificar o binário por SHA-256, corresponder ao contrato atual e mostrar pelo menos 24 pares por controle heurístico, limite inferior do intervalo de vitórias acima de 50% e p95 até 30 ms. Revise a identidade dos estilos e a adequação ao papel antes de criar o manifesto. Novos duelos elegíveis registram o hash da política no save. A ausência do modelo, incompatibilidade ou falha de inferência aciona a heurística do rival conforme o estilo e nível de competência (`iniciante`, `tatico` ou `veterano`) definidos para o nó. Crônicas e saves com Transmutação Precisa histórica usam os perfis existentes.

Consulte o relatório do Goal 05 e o registro de continuidade.

## Campanha Clássica — Guia histórico

## 1. Algoritmo e Justificativa Técnica

Arcane Poker utiliza **Maskable PPO (Proximal Policy Optimization com Máscara Exata de Ações Legais)** implementado em PyTorch (CPU) em `backend/arcane_poker/ml/ppo.py`.

### Por que Maskable PPO?
- O espaço de ações é **discreto (49 ações atômicas)** cobrindo `Passar`, `Concentrar`, todos os **12 poderes** com seleção explícita de alvos, reações defensivas (`Escudo Arcano` e `Âncora`) e sub-escolhas privadas (`Escolha Arcana` e `Oráculo`).
- A legalidade de cada ação varia dinamicamente por fase, Arcana, Foco, Silêncio, escudos/âncoras e poderes equipados. Mascarar os *logits* ilegais com `-1e9` antes da distribuição categórica garante 100% de legalidade sem desperdiçar gradientes.
- **GAE isolado por mão:** como cada mão de uma partida Melhor de 3 reembaralha o baralho e restaura Arcana e poderes de forma independente, isolar o bootstrap de GAE nas fronteiras de mão reduz drasticamente a variância dos gradientes de pôquer, mantendo alinhamento exato com o objetivo de vencer o confronto.
- **Execução leve em CPU:** a arquitetura residual MLP (`ArcaneActorCritic`, ~180k parâmetros) executa ~1.000 passos/s em CPU comum de notebook sem exigir GPU.

## 2. Espaço de Observação e Ações

- **Observação (`encode_observation`):** construída **exclusivamente** a partir de `AuthorizedPlayerView`, contendo estado da partida, recursos de ambos, máscaras de poderes equipados/usados/conhecidos, cartas visíveis, proteções, avaliação legal da mão visível, contribuição marginal de cada carta privada, potencial de draws, valor hipotético das escolhas de `Escolha Arcana`/`Oráculo`, perfil comportamental público do oponente (6 features) e máscara de ações legais (49 features).
- **Ações (`0..48`):** mapeamento bijetivo determinístico para `Action`.

## 3. Como Executar e Continuar o Treinamento

Ative o ambiente virtual (ou chame `.\.venv\Scripts\python.exe` diretamente):

### Treinar a suíte completa (Política Geral 12 Poderes + 4 Arquétipos)
```powershell
$env:PYTHONPATH="backend"
$env:OMP_NUM_THREADS="4"
.\.venv\Scripts\python.exe -u -m arcane_poker.ml.cli train-suite `
  --general-updates 60 `
  --archetype-updates 20 `
  --rollout-steps 2048 `
  --eval-pairs 75 `
  --seed 2026
```
Checkpoints são salvos localmente em `training_data/checkpoints/` (ignorados no Git para não versionar binários grandes) e o resumo auditável é salvo em `reports/training_summary.json`.

### Retomar treinamento a partir de um checkpoint
```powershell
$env:PYTHONPATH="backend"
.\.venv\Scripts\python.exe -u -m arcane_poker.ml.cli resume `
  --checkpoint training_data/checkpoints/general_ppo_v1_final.pt `
  --additional-updates 20
```

### Avaliar um checkpoint salvo (avaliação pareada com troca de assentos)
```powershell
$env:PYTHONPATH="backend"
.\.venv\Scripts\python.exe -u -m arcane_poker.ml.cli eval `
  --checkpoint training_data/checkpoints/general_ppo_v1_final.pt `
  --pairs 75 `
  --seed 99000
```

### Executar Auditoria de Balanceamento
```powershell
$env:PYTHONPATH="backend"
.\.venv\Scripts\python.exe -m arcane_poker.balance.benchmark
```

## 4. Política de Transparência no Jogo

- `ModelRegistry` carrega automaticamente os checkpoints treinados (`archetype_<nome>_v1_final.pt` ou `general_ppo_v1_final.pt`).
- Quando um checkpoint treinado está ativo, a interface exibe o selo **IA RL** com nome do modelo e algoritmo.
- Caso não existam checkpoints locais ou o jogador escolha manualmente um baseline nas Configurações, o adversário opera em **Fallback Heurístico** ou **Baseline Aleatório**, explicitamente identificado na interface — nunca apresentado como modelo treinado.

## 5. Compatibilidade de Versões de Regras (`RULES_VERSION`) e Re-treino para `v1.1.0`

- `validate_checkpoint_compatibility()` (`backend/arcane_poker/ml/model.py`) valida `obs_dim == 305`, `action_dim == 49`, `trained_powers` e `rules_version == RULES_VERSION` (`"1.1.0"`).
- Checkpoints gerados sob regras `1.0.0` (onde `Presságio` encerrava o turno) são automaticamente isolados por incompatibilidade semântica em `ModelRegistry.list_incompatible_models()` e exibidos no **Laboratório de IA** e em **Configurações**, evitando crashes silenciosos ou decisões subótimas enquanto o adversário usa o **Fallback Heurístico**.
- Para gerar novos checkpoints compatíveis com `RULES_VERSION = "1.1.0"` quando autorizado:

```powershell
$env:PYTHONPATH="backend"
$env:OMP_NUM_THREADS="4"
.\.venv\Scripts\python.exe -u -m arcane_poker.ml.cli train-suite `
  --general-updates 60 `
  --archetype-updates 20 `
  --rollout-steps 2048 `
  --eval-pairs 75 `
  --seed 2026
```
