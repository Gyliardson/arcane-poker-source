import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { ChevronLeftIcon, LabChartIcon, PlayIcon } from './ArcaneIcons';
import { PowerSigil } from './PowerSigil';

interface Props {
  onBack: () => void;
}

export const AiLabScreen: React.FC<Props> = ({ onBack }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [evalRunning, setEvalRunning] = useState(false);
  const [liveEval, setLiveEval] = useState<any>(null);
  const [evalArch, setEvalArch] = useState('general');
  const [evalOpp, setEvalOpp] = useState('random');

  useEffect(() => {
    api
      .getAiLab()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  const runLiveEval = async () => {
    setEvalRunning(true);
    try {
      const res = await api.runAiEval({
        archetype: evalArch,
        opponent: evalOpp,
        pairs: 15,
        seed: 77777,
      });
      setLiveEval(res);
    } finally {
      setEvalRunning(false);
    }
  };

  const gen = data?.training_summary?.general_model;
  const evalHist: any[] = gen?.eval_history || [];

  return (
    <div className="stage-container anim-stage-enter" data-testid="ai-lab-screen">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 20,
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--gold-bright)' }}>
            <LabChartIcon size={22} />
            <h1 style={{ fontFamily: 'var(--font-display)', color: 'var(--gold-spec)', margin: 0, fontSize: '1.65rem' }}>
              Laboratório de IA &amp; Balanceamento
            </h1>
          </div>
          <p style={{ fontFamily: 'var(--font-serif)', color: 'var(--text-soft)', margin: '4px 0 0', fontSize: '1rem' }}>
            Métricas reais de treinamento Maskable PPO (PyTorch CPU), avaliações pareadas e auditoria de balanceamento.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onBack} data-testid="btn-ailab-back">
          <ChevronLeftIcon size={15} />
          <span>Voltar ao Menu</span>
        </button>
      </div>

      {loading && <div className="pixel-panel">Carregando métricas reais...</div>}

      {!loading && data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="pixel-panel">
            <h2 style={{ fontFamily: 'var(--font-display)', color: 'var(--gold-bright)', marginTop: 0, fontSize: '1.1rem' }}>
              Checkpoints Treinados Carregados ({data.loaded_models.length})
            </h2>
            {data.loaded_models.length === 0 ? (
              <p style={{ color: '#fcd34d', marginBottom: 0, fontSize: '0.86rem' }}>
                Nenhum checkpoint compatível ativo para regras v{data.rules_version}. O jogo opera em modo Fallback Heurístico claramente sinalizado.
              </p>
            ) : (
              <table className="data-table tabular-nums">
                <thead>
                  <tr>
                    <th>Modelo</th>
                    <th>Arquétipo</th>
                    <th>Episódios</th>
                    <th>Passos RL</th>
                    <th>vs Aleatório</th>
                    <th>vs Heurística</th>
                  </tr>
                </thead>
                <tbody>
                  {data.loaded_models.map((m: any) => (
                    <tr key={m.policy_id}>
                      <td><strong>{m.display_name}</strong></td>
                      <td>{m.archetype}</td>
                      <td>{m.total_episodes}</td>
                      <td>{m.total_env_steps}</td>
                      <td>{m.vs_random_win_rate != null ? `${(m.vs_random_win_rate * 100).toFixed(1)}%` : '—'}</td>
                      <td>{m.vs_heuristic_win_rate != null ? `${(m.vs_heuristic_win_rate * 100).toFixed(1)}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {Array.isArray(data.incompatible_models) && data.incompatible_models.length > 0 && (
              <div
                className="pixel-panel-inset"
                style={{ marginTop: 12, padding: '10px 12px', borderColor: 'rgba(235, 76, 104, 0.45)', fontSize: '0.8rem' }}
                data-testid="incompatible-models-notice"
              >
                <strong style={{ color: '#fec4ce' }}>
                  Checkpoints isolados por incompatibilidade semântica ({data.incompatible_models.length}):
                </strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: 'var(--text-soft)' }}>
                  {data.incompatible_models.map((im: any) => (
                    <li key={im.filename}>
                      <code>{im.filename}</code> &mdash; {im.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {evalHist.length >= 2 && (
            <section className="pixel-panel">
              <h2 style={{ fontFamily: 'var(--font-display)', color: 'var(--gold-bright)', marginTop: 0, fontSize: '1.1rem' }}>
                Curva de Aprendizado Real &mdash; {gen.display_name}
              </h2>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 12 }} className="tabular-nums">
                {gen.total_episodes} partidas treinadas em {gen.total_train_seconds}s &middot; Final vs u0 (não treinado):{' '}
                <strong style={{ color: 'var(--gold-spec)' }}>
                  {gen.final_vs_u0 ? `${(gen.final_vs_u0.win_rate * 100).toFixed(1)}%` : 'N/D'}
                </strong>
              </div>
              <svg
                viewBox="0 0 640 200"
                className="pixel-panel-inset"
                style={{ width: '100%', maxWidth: 680, height: 200 }}
              >
                <line x1="40" y1="100" x2="620" y2="100" stroke="rgba(201,159,73,0.28)" strokeDasharray="4 4" />
                <text x="6" y="104" fill="#a7b1ca" fontSize="10">50%</text>
                <text x="6" y="24" fill="#a7b1ca" fontSize="10">100%</text>
                <text x="6" y="186" fill="#a7b1ca" fontSize="10">0%</text>
                {(['vs_random', 'vs_heuristic'] as const).map((key, idx) => {
                  const color = idx === 0 ? '#4be3a0' : '#5bd6ff';
                  const pts = evalHist
                    .map((row, i) => {
                      const x = 40 + (i / Math.max(1, evalHist.length - 1)) * 570;
                      const y = 180 - row[key].win_rate * 160;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <g key={key}>
                      <polyline fill="none" stroke={color} strokeWidth="2.5" points={pts} />
                      {evalHist.map((row, i) => {
                        const x = 40 + (i / Math.max(1, evalHist.length - 1)) * 570;
                        const y = 180 - row[key].win_rate * 160;
                        return <circle key={i} cx={x} cy={y} r="3.5" fill={color} />;
                      })}
                    </g>
                  );
                })}
              </svg>
              <div style={{ display: 'flex', gap: 16, fontSize: '0.78rem', marginTop: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#4be3a0' }}>
                  <span style={{ width: 9, height: 9, background: '#4be3a0', display: 'inline-block' }} />
                  Winrate vs Aleatório
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#5bd6ff' }}>
                  <span style={{ width: 9, height: 9, background: '#5bd6ff', display: 'inline-block' }} />
                  Winrate vs Heurística
                </span>
              </div>
              {Array.isArray(data.incompatible_models) && data.incompatible_models.length > 0 && (
              <div
                className="pixel-panel-inset"
                style={{ marginTop: 12, padding: '10px 12px', borderColor: 'rgba(235, 76, 104, 0.45)', fontSize: '0.8rem' }}
                data-testid="incompatible-models-notice"
              >
                <strong style={{ color: '#fec4ce' }}>
                  Checkpoints isolados por incompatibilidade semântica ({data.incompatible_models.length}):
                </strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: 'var(--text-soft)' }}>
                  {data.incompatible_models.map((im: any) => (
                    <li key={im.filename}>
                      <code>{im.filename}</code> &mdash; {im.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          )}

          <section className="pixel-panel">
            <h2 style={{ fontFamily: 'var(--font-display)', color: 'var(--gold-bright)', marginTop: 0, fontSize: '1.1rem' }}>
              Avaliação Pareada Sob Demanda (30 partidas espelhadas)
            </h2>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
              <select className="arcane-select" value={evalArch} onChange={(e) => setEvalArch(e.target.value)}>
                <option value="general">Modelo Geral (12 Poderes)</option>
                <option value="calculista">Arquétipo: Calculista</option>
                <option value="alquimista">Arquétipo: Alquimista</option>
                <option value="sentinela">Arquétipo: Sentinela</option>
                <option value="trapaceiro">Arquétipo: Trapaceiro</option>
              </select>
              <select className="arcane-select" value={evalOpp} onChange={(e) => setEvalOpp(e.target.value)}>
                <option value="random">Contra Baseline Aleatório</option>
                <option value="heuristic">Contra Heurística de Referência</option>
              </select>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={evalRunning}
                onClick={runLiveEval}
                data-testid="btn-run-live-eval"
              >
                <PlayIcon size={13} />
                <span>{evalRunning ? 'Simulando...' : 'Executar Avaliação Real'}</span>
              </button>
            </div>
            {liveEval && (
              <div className="pixel-panel-inset tabular-nums" style={{ padding: '10px 14px', fontSize: '0.86rem', color: 'var(--text-soft)' }} data-testid="live-eval-result">
                <strong>{liveEval.evaluated_policy.display_name}</strong> vs{' '}
                <strong>{liveEval.opponent_policy.display_name}</strong>:{' '}
                <strong style={{ color: 'var(--gold-spec)' }}>
                  {(liveEval.result.win_rate * 100).toFixed(1)}%
                </strong>{' '}
                ({liveEval.result.a_wins}V&ndash;{liveEval.result.b_wins}D em {liveEval.result.num_matches} partidas &middot; média{' '}
                {liveEval.result.avg_hands_per_match} mãos/duelo)
              </div>
            )}
            {Array.isArray(data.incompatible_models) && data.incompatible_models.length > 0 && (
              <div
                className="pixel-panel-inset"
                style={{ marginTop: 12, padding: '10px 12px', borderColor: 'rgba(235, 76, 104, 0.45)', fontSize: '0.8rem' }}
                data-testid="incompatible-models-notice"
              >
                <strong style={{ color: '#fec4ce' }}>
                  Checkpoints isolados por incompatibilidade semântica ({data.incompatible_models.length}):
                </strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: 'var(--text-soft)' }}>
                  {data.incompatible_models.map((im: any) => (
                    <li key={im.filename}>
                      <code>{im.filename}</code> &mdash; {im.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {data.balance_report && (
            <section className="pixel-panel">
              <h2 style={{ fontFamily: 'var(--font-display)', color: 'var(--gold-bright)', marginTop: 0, fontSize: '1.1rem' }}>
                Auditoria de Balanceamento ({data.balance_report.num_matches} partidas &middot; v{data.balance_report.rules_version})
              </h2>
              <div className="tabular-nums" style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: '0.84rem', marginBottom: 12, color: 'var(--text-soft)' }}>
                <span>
                  Vitória de quem inicia: <strong style={{ color: 'var(--text-main)' }}>{(data.balance_report.first_mover_win_rate * 100).toFixed(1)}%</strong>
                </span>
                <span>
                  Decididas por magia vs sorteio puro:{' '}
                  <strong style={{ color: 'var(--gold-spec)' }}>{(data.balance_report.magic_outcome_flip_rate * 100).toFixed(1)}%</strong>
                </span>
                <span>
                  Média de mãos/duelo: <strong style={{ color: 'var(--text-main)' }}>{data.balance_report.avg_hands_per_match}</strong>
                </span>
              </div>
              <table className="data-table tabular-nums">
                <thead>
                  <tr>
                    <th>Poder</th>
                    <th>Categoria</th>
                    <th>Custo</th>
                    <th>Taxa de Vitória</th>
                    <th>Usos / Duelo</th>
                  </tr>
                </thead>
                <tbody>
                  {data.balance_report.power_metrics.map((pm: any) => (
                    <tr key={pm.power_id}>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <PowerSigil powerId={pm.power_id} size={16} />
                          <span>{pm.name}</span>
                        </span>
                      </td>
                      <td>{pm.category}</td>
                      <td>{pm.base_cost}</td>
                      <td>{(pm.win_rate * 100).toFixed(1)}%</td>
                      <td>{pm.activations_per_match}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {Array.isArray(data.incompatible_models) && data.incompatible_models.length > 0 && (
              <div
                className="pixel-panel-inset"
                style={{ marginTop: 12, padding: '10px 12px', borderColor: 'rgba(235, 76, 104, 0.45)', fontSize: '0.8rem' }}
                data-testid="incompatible-models-notice"
              >
                <strong style={{ color: '#fec4ce' }}>
                  Checkpoints isolados por incompatibilidade semântica ({data.incompatible_models.length}):
                </strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: 'var(--text-soft)' }}>
                  {data.incompatible_models.map((im: any) => (
                    <li key={im.filename}>
                      <code>{im.filename}</code> &mdash; {im.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          )}
        </div>
      )}
    </div>
  );
};
