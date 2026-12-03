import React, { useEffect, useState } from 'react';
import type { BootstrapDTO } from '../types/game';
import { CloseIcon, LabChartIcon, PlayIcon, SparkIcon, SwordCrossIcon } from './ArcaneIcons';

interface Props {
  bootstrap: BootstrapDTO;
  busy: boolean;
  onClose: () => void;
  onNewClassicRun: (seed?: number) => void;
  onContinueClassicRun: () => void;
  onMigrateLegacyRun: () => void;
  onPlayMainDuel: () => void;
  onOpenAiLab: () => void;
  onOpenStrategicLab: () => void;
  onOpenAudioLab: () => void;
}

export const DevArchiveModal: React.FC<Props> = ({
  bootstrap,
  busy,
  onClose,
  onNewClassicRun,
  onContinueClassicRun,
  onMigrateLegacyRun,
  onPlayMainDuel,
  onOpenAiLab,
  onOpenStrategicLab,
  onOpenAudioLab,
}) => {
  const [seedText, setSeedText] = useState('');
  const trainedCount = bootstrap.ai_models.length;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleClassicStart = () => {
    const trimmed = seedText.trim();
    if (trimmed && /^\d+$/.test(trimmed)) {
      onNewClassicRun(parseInt(trimmed, 10));
    } else {
      onNewClassicRun(undefined);
    }
    onClose();
  };

  return (
    <div
      className="modal-backdrop sanctuary-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Arquivo Histórico e Laboratórios de Diagnóstico"
      onClick={onClose}
      data-testid="dev-archive-modal"
    >
      <div className="pixel-panel dev-archive-modal sanctuary-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dev-archive-header">
          <div>
            <div className="journey-eyebrow">
              <LabChartIcon size={14} />
              <span>Área Separada de Diagnóstico e Preservação</span>
            </div>
            <h2 className="journey-title" style={{ margin: '2px 0' }}>Arquivo Histórico & Laboratórios</h2>
            <p className="journey-subtitle">
              Modos legados, controles comparativos e ferramentas experimentais preservados sem poluir o menu principal.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Fechar janela"
            data-testid="btn-close-dev-hub"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="dev-archive-grid">
          <section className="pixel-panel-inset dev-archive-section">
            <h3>Arquivo Histórico (v0.5.3 · P02)</h3>
            <p className="jwb-desc" style={{ margin: 0 }}>
              Campanha Clássica linear (3 atos, 6 encontros, saves em <code>active_run.json</code>) e Controle P02.
            </p>

            <button
              type="button"
              className="btn btn-arcane"
              disabled={busy}
              onClick={handleClassicStart}
              data-testid="btn-new-run"
            >
              <SparkIcon size={14} />
              <span>Campanha Clássica (v0.5.3)</span>
            </button>

            <div className="seed-row" style={{ margin: 0 }}>
              <label htmlFor="run-seed-input" style={{ fontSize: '0.74rem' }}>Seed Clássica:</label>
              <input
                id="run-seed-input"
                type="text"
                inputMode="numeric"
                placeholder="Aleatória"
                value={seedText}
                onChange={(e) => setSeedText(e.target.value)}
                data-testid="input-run-seed"
              />
            </div>

            {bootstrap.has_active_run && bootstrap.active_run_preview && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => {
                  onContinueClassicRun();
                  onClose();
                }}
                data-testid="btn-continue-run"
              >
                <PlayIcon size={14} />
                <span>
                  Continuar Clássica (Ato {bootstrap.active_run_preview.act} &middot; Encontro{' '}
                  {bootstrap.active_run_preview.encounter_number})
                </span>
              </button>
            )}

            {bootstrap.legacy_run_notice && (
              <button
                type="button"
                className="btn btn-arcane btn-sm"
                disabled={busy}
                onClick={() => {
                  onMigrateLegacyRun();
                  onClose();
                }}
                data-testid="btn-migrate-legacy"
              >
                <PlayIcon size={13} />
                <span>Migrar Run Legada (v{bootstrap.legacy_run_notice.saved_rules_version})</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => {
                onPlayMainDuel();
                onClose();
              }}
              data-testid="btn-play-main-duel"
            >
              <SwordCrossIcon size={14} />
              <span>Controle P02 (3 Poderes, 5 Fases)</span>
            </button>
          </section>

          <section className="pixel-panel-inset dev-archive-section">
            <h3>Laboratórios & Diagnóstico</h3>
            <p className="jwb-desc" style={{ margin: 0 }}>
              Comparação de variantes, avaliação de modelos PPO e testes controlados de poderes/grimório.
            </p>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onOpenAiLab();
                onClose();
              }}
              data-testid="btn-open-ailab"
            >
              <LabChartIcon size={14} />
              <span>Laboratório IA ({trainedCount} {trainedCount === 1 ? 'modelo' : 'modelos'})</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onOpenStrategicLab();
                onClose();
              }}
              data-testid="btn-open-strategic-lab"
            >
              <LabChartIcon size={14} />
              <span>Laboratório de Variantes (P01)</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onOpenAudioLab();
                onClose();
              }}
              data-testid="btn-open-audiolab"
            >
              <LabChartIcon size={14} />
              <span>Arcane Audio Lab (Avaliação Sonora A/B)</span>
            </button>

            <a className="btn btn-secondary btn-sm" href="?view=powers" data-testid="btn-open-power-lab">
              <SparkIcon size={14} />
              <span>Laboratório de Poderes</span>
            </a>

            <a className="btn btn-secondary btn-sm" href="?view=grimoire-lab" data-testid="btn-open-grimoire-lab">
              <LabChartIcon size={14} />
              <span>Laboratório do Grimório</span>
            </a>

            <a className="btn btn-secondary btn-sm" href="?view=menulab" data-testid="btn-open-menu-lab">
              <SparkIcon size={14} />
              <span>Laboratório de Menu (Goal 07.2A)</span>
            </a>
          </section>
        </div>
      </div>
    </div>
  );
};
