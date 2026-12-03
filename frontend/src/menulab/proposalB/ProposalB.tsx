import React, { useRef, useState } from 'react';
import { ChevronsRightIcon, CodexIcon, LabChartIcon, SettingsIcon } from '../../components/ArcaneIcons';
import { ParticleField } from '../art/ParticleField';
import { useLaunch, usePointerField } from '../hooks';
import { LAUNCH_TRANSITION_MS } from '../motion';
import type { MenuMode, ModeId, ProposalProps } from '../types';
import { GateArt } from './GateArt';
import './proposalB.css';

const UTILITY_ICONS = {
  codex: CodexIcon,
  settings: SettingsIcon,
  dev: LabChartIcon,
} as const;

const GATE_ORDER: ReadonlyArray<{ id: ModeId; role: 'left' | 'center' | 'right'; roman: string }> = [
  { id: 'chronicle', role: 'left', roman: 'I' },
  { id: 'expedition', role: 'center', roman: 'II' },
  { id: 'duel', role: 'right', roman: 'III' },
];

const ProposalB: React.FC<ProposalProps> = ({ model, reducedMotion }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [focusedMode, setFocusedMode] = useState<ModeId | null>(null);
  usePointerField(rootRef, { enabled: !reducedMotion, ease: 0.08 });
  const { launching, launch } = useLaunch(reducedMotion, LAUNCH_TRANSITION_MS.portalFlight);

  const activeAtmosphere = launching ?? focusedMode ?? 'none';

  const triggerMode = (mode: MenuMode) => () => launch(mode.id, mode.onSelect);

  const rec = model.records;

  return (
    <div
      ref={rootRef}
      className="ml-proposal pb-root"
      data-testid="menu-proposal-b"
      data-focus={activeAtmosphere}
      data-launching={launching ?? undefined}
    >
      {/* Environmental depth layers: vault sky, cathedral ribs, horizon mist, perspective sanctuary floor */}
      <div className="pb-sky" aria-hidden="true" />
      <svg className="pb-vault-arch" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id="pb-rose-fade" cx="0.5" cy="0.34" r="0.45">
            <stop offset="0" stopColor="#f0cf7b" stopOpacity="0.22" />
            <stop offset="0.55" stopColor="#5bd6ff" stopOpacity="0.08" />
            <stop offset="1" stopColor="#050711" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g fill="none" stroke="url(#pb-rose-fade)" strokeWidth="1.4">
          <circle cx="800" cy="310" r="240" />
          <circle cx="800" cy="310" r="320" strokeDasharray="4 10" />
          <circle cx="800" cy="310" r="420" strokeOpacity="0.6" />
          <path d="M120 900 V340 C120 120 420 0 800 -60 C1180 0 1480 120 1480 340 V900" strokeWidth="1.8" />
          <path d="M260 900 V360 C260 175 500 72 800 18 C1100 72 1340 175 1340 360 V900" strokeOpacity="0.7" />
          <path d="M800 50 V570 M540 310 H1060 M616 126 L984 494 M984 126 L616 494" strokeOpacity="0.45" />
        </g>
      </svg>
      <div className="pb-aura" aria-hidden="true" />
      <div className="pb-pillars" aria-hidden="true">
        <span className="pb-pillar pb-pillar-l" />
        <span className="pb-pillar pb-pillar-r" />
      </div>
      <div className="pb-floor" aria-hidden="true">
        <div className="pb-floor-grid" />
        <div className="pb-floor-spill pb-spill-chronicle" />
        <div className="pb-floor-spill pb-spill-expedition" />
        <div className="pb-floor-spill pb-spill-duel" />
      </div>
      <ParticleField
        className="pb-motes"
        reducedMotion={reducedMotion}
        rgb="190,232,226"
        density={56}
        alpha={0.42}
        rise={-0.014}
        size={1.05}
      />
      <div className="pb-vignette" aria-hidden="true" />

      <div className="pb-chamber">
        {/* Top architectural header: carved title floating in the vault, quiet side utilities */}
        <header className="pb-header">
          <div className="pb-brand">
            <span className="pb-eyebrow">Os Domínios do Véu</span>
            <h1 className="pb-title">Arcane Poker</h1>
            <span className="pb-rule" aria-hidden="true" />
          </div>

          <nav className="pb-utils" aria-label="Utilitários" data-testid="menu-secondary-actions">
            {model.utilities.map((u) => {
              const Icon = UTILITY_ICONS[u.id];
              return (
                <button
                  key={u.id}
                  type="button"
                  className="pb-util"
                  onClick={u.onSelect}
                  data-testid={u.testId}
                  title={u.title}
                >
                  <Icon size={14} className="pb-util-icon" />
                  <span>{u.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Three Gothic Portals arranged in perspective arc */}
        <main className="pb-portals" aria-label="Modos de jogo">
          {GATE_ORDER.map(({ id, role, roman }) => {
            const mode = model.modes[id];
            const isHero = id === 'expedition';
            const state = launching ? (launching === id ? 'entering' : 'receding') : 'idle';
            return (
              <div key={id} className={`pb-portal-slot pb-slot-${role}`} data-mode={id} data-state={state}>
                <button
                  type="button"
                  className={`pb-gate pb-gate-${id}${isHero ? ' pb-gate-hero' : ''}`}
                  data-testid={mode.testId}
                  disabled={mode.disabled}
                  onClick={triggerMode(mode)}
                  onMouseEnter={() => setFocusedMode(id)}
                  onMouseLeave={() => setFocusedMode((prev) => (prev === id ? null : prev))}
                  onFocus={() => setFocusedMode(id)}
                  onBlur={() => setFocusedMode((prev) => (prev === id ? null : prev))}
                  title={mode.blurb}
                >
                  <span className="pb-gate-numeral" aria-hidden="true">
                    {roman}
                  </span>
                  <span className="pb-gate-frame">
                    <GateArt kind={id} uid={`b-${id}`} />
                  </span>
                  <span className="pb-threshold">
                    <span className="pb-threshold-kicker">{mode.kicker}</span>
                    <strong className="pb-threshold-title">
                      <span>{mode.title}</span>
                      {isHero && <ChevronsRightIcon size={16} className="pb-threshold-arrow" />}
                    </strong>
                    <span className="pb-threshold-blurb">{mode.blurb}</span>
                  </span>
                </button>

                {isHero && model.newExpedition && (
                  <button
                    type="button"
                    className="pb-new-exp"
                    data-testid={model.newExpedition.testId}
                    disabled={model.newExpedition.disabled}
                    onClick={model.newExpedition.onSelect}
                  >
                    {model.newExpedition.label}
                  </button>
                )}
              </div>
            );
          })}
        </main>

        {/* Subtle floor inscription for personal records */}
        <footer className="pb-footer">
          <div className="pb-whisper" aria-live="polite">
            {focusedMode
              ? `Limiar selecionado: ${model.modes[focusedMode].title} — clique ou pressione Enter para atravessar.`
              : 'Escolha um limiar para atravessar o Véu.'}
          </div>
          <div className="pb-records" role="group" aria-label={model.recordsSummary} data-testid="menu-records-strip">
            <span>Duelos {rec.duelsWon}</span>
            <i aria-hidden="true" />
            <span>Recorde {rec.bestActs > 0 ? `Ato ${rec.bestActs}` : '—'}</span>
            <i aria-hidden="true" />
            <span>Guardiões {rec.bossesDefeated}</span>
          </div>
        </footer>
      </div>

      <div className="pb-flight-veil" aria-hidden="true" />
    </div>
  );
};

export default ProposalB;
