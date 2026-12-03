import React, { useCallback, useRef, useState } from 'react';
import { CodexIcon, LabChartIcon, SettingsIcon } from '../../components/ArcaneIcons';
import { CardFaceSvg, SealedBackSvg } from '../art/CardFace';
import { SuitIcon } from '../art/Suits';
import type { SuitCode } from '../art/Suits';
import { useLaunch } from '../hooks';
import { LAUNCH_TRANSITION_MS } from '../motion';
import type { MenuMode, ModeId, ProposalProps } from '../types';
import { SwirlBackdrop } from './SwirlBackdrop';
import { TarotCardArt } from './TarotCardArt';
import './proposalC.css';

const HAND_ORDER: ReadonlyArray<{ id: ModeId; slot: 'left' | 'center' | 'right' }> = [
  { id: 'chronicle', slot: 'left' },
  { id: 'expedition', slot: 'center' },
  { id: 'duel', slot: 'right' },
];

const UTIL_SUITS: Record<'codex' | 'settings' | 'dev', SuitCode> = {
  codex: 'S',
  settings: 'D',
  dev: 'C',
};

const UTIL_ICONS = {
  codex: CodexIcon,
  settings: SettingsIcon,
  dev: LabChartIcon,
} as const;

const SEALED_REVEALS: ReadonlyArray<{ rank: string; suit: SuitCode; label: string }> = [
  { rank: 'A', suit: 'S', label: 'Ás de Espadas' },
  { rank: 'K', suit: 'H', label: 'Rei de Copas' },
  { rank: 'Q', suit: 'D', label: 'Dama de Ouros' },
  { rank: 'J', suit: 'C', label: 'Valete de Paus' },
];

const ProposalC: React.FC<ProposalProps> = ({ model, reducedMotion }) => {
  const [hovered, setHovered] = useState<ModeId | null>(null);
  const [sealedIdx, setSealedIdx] = useState<number>(-1);
  const { launching, launch } = useLaunch(reducedMotion, LAUNCH_TRANSITION_MS.cardPlay);
  const tiltRef = useRef<Record<string, { rx: number; ry: number; gx: number; gy: number }>>({});

  const triggerMode = (mode: MenuMode) => () => launch(mode.id, mode.onSelect);

  const handleCardMove = useCallback(
    (id: ModeId) => (ev: React.PointerEvent<HTMLButtonElement>) => {
      if (reducedMotion) return;
      const el = ev.currentTarget;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((ev.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((ev.clientY - r.top) / r.height) * 2 - 1;
      const rx = -ny * 11;
      const ry = nx * 13;
      const gx = 50 + nx * 42;
      const gy = 50 + ny * 42;
      tiltRef.current[id] = { rx, ry, gx, gy };
      el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
      el.style.setProperty('--gx', `${gx.toFixed(1)}%`);
      el.style.setProperty('--gy', `${gy.toFixed(1)}%`);
    },
    [reducedMotion]
  );

  const handleCardReset = useCallback((ev: React.PointerEvent<HTMLButtonElement>) => {
    const el = ev.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--gx', '50%');
    el.style.setProperty('--gy', '35%');
  }, []);

  const cycleSealedCard = () => {
    setSealedIdx((prev) => (prev >= SEALED_REVEALS.length - 1 ? -1 : prev + 1));
  };

  const activeFocus: 'idle' | ModeId = launching ?? hovered ?? 'idle';
  const activeCard = hovered ? model.modes[hovered] : model.modes.expedition;
  const revealedCard = sealedIdx >= 0 ? SEALED_REVEALS[sealedIdx] : null;
  const rec = model.records;

  return (
    <div
      className="ml-proposal pc-root"
      data-testid="menu-proposal-c"
      data-focus={activeFocus}
      data-launching={launching ?? undefined}
    >
      {/* Animated undulating baize swirl + graphic geometric overlay */}
      <SwirlBackdrop className="pc-swirl" reducedMotion={reducedMotion} accent={activeFocus} />
      <div className="pc-halftone" aria-hidden="true" />
      <svg className="pc-orbits" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <g fill="none" stroke="#f0cf7b" strokeOpacity="0.14" strokeWidth="1.5">
          <circle cx="960" cy="490" r="310" strokeDasharray="8 12" className="pc-orbit-spin" />
          <circle cx="960" cy="490" r="430" strokeOpacity="0.09" />
          <circle cx="960" cy="490" r="200" strokeOpacity="0.11" />
        </g>
      </svg>

      <div className="pc-layout">
        {/* Top bar: Suit-indexed tactile utility chips on the right, playful brand mark on the left */}
        <header className="pc-topbar">
          <div className="pc-suit-strip" aria-hidden="true">
            <SuitIcon suit="S" size={14} className="pc-suit-black" />
            <SuitIcon suit="H" size={14} className="pc-suit-red" />
            <SuitIcon suit="D" size={14} className="pc-suit-red" />
            <SuitIcon suit="C" size={14} className="pc-suit-black" />
          </div>

          <nav className="pc-utils" aria-label="Utilitários" data-testid="menu-secondary-actions">
            {model.utilities.map((u) => {
              const Icon = UTIL_ICONS[u.id];
              return (
                <button
                  key={u.id}
                  type="button"
                  className={`pc-chip pc-chip-${u.id}`}
                  onClick={u.onSelect}
                  data-testid={u.testId}
                  title={u.title}
                >
                  <SuitIcon suit={UTIL_SUITS[u.id]} size={12} className="pc-chip-suit" />
                  <Icon size={14} />
                  <span>{u.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Asymmetric two-zone main composition: Poster Title (left) + Playable 3-Card Hand (right/center) */}
        <main className="pc-stage" aria-label="Modos de jogo">
          <section className="pc-poster">
            <div className="pc-title-lockup">
              <div className="pc-title-stack">
                <span className="pc-kicker">TABULEIRO DOS SELOS PARTIDOS</span>
                <h1 className="pc-title">
                  <span className="pc-word pc-word-arcane">ARCANE</span>
                  <span className="pc-word pc-word-poker">POKER</span>
                </h1>
              </div>

              {/* Interactive miniature Carta Selada charm: click to peek/seal */}
              <button
                type="button"
                className={`pc-charm${revealedCard ? ' is-open' : ''}`}
                onClick={cycleSealedCard}
                title={revealedCard ? `${revealedCard.label} — clique para revelar outra` : 'Clique para espiar a Carta Selada'}
                aria-label={revealedCard ? `Carta revelada: ${revealedCard.label}. Clique para alternar.` : 'Espiar Carta Selada decorativa'}
              >
                <span className="pc-charm-card">
                  {revealedCard ? (
                    <CardFaceSvg rank={revealedCard.rank} suit={revealedCard.suit} />
                  ) : (
                    <SealedBackSvg cracked />
                  )}
                </span>
                <span className="pc-charm-hint">{revealedCard ? revealedCard.rank : 'SELADA'}</span>
              </button>
            </div>

            <p className="pc-lead">
              Escolha uma carta da mão para iniciar. Manipule o baralho, quebre selos e domine o duelo em cinco fases.
            </p>

            {/* Dynamic focus readout banner (updates crisply on hover/focus without duplicate clutter) */}
            <div className="pc-readout" aria-live="polite">
              <span className="pc-readout-tag">{activeCard.kicker}</span>
              <strong className="pc-readout-title">{activeCard.title}</strong>
              <span className="pc-readout-desc">{activeCard.blurb}</span>
            </div>

            {model.newExpedition && (
              <div className="pc-secondary-row">
                <button
                  type="button"
                  className="pc-new-exp"
                  data-testid={model.newExpedition.testId}
                  disabled={model.newExpedition.disabled}
                  onClick={model.newExpedition.onSelect}
                >
                  <span>{model.newExpedition.label}</span>
                </button>
              </div>
            )}
          </section>

          {/* The Playable 3-Card Tarot/Poker Hand */}
          <section className="pc-hand-zone" aria-label="Cartas de modo de jogo">
            <div className="pc-hand" data-hovered={hovered ?? 'none'}>
              {HAND_ORDER.map(({ id, slot }) => {
                const mode = model.modes[id];
                const isHero = id === 'expedition';
                const playState = launching ? (launching === id ? 'played' : 'discarded') : 'in-hand';
                return (
                  <button
                    key={id}
                    type="button"
                    className={`pc-card pc-slot-${slot} pc-card-${id}${isHero ? ' pc-card-hero' : ''}`}
                    data-testid={mode.testId}
                    data-state={playState}
                    disabled={mode.disabled}
                    onClick={triggerMode(mode)}
                    onMouseEnter={() => setHovered(id)}
                    onMouseLeave={() => setHovered((prev) => (prev === id ? null : prev))}
                    onFocus={() => setHovered(id)}
                    onBlur={() => setHovered((prev) => (prev === id ? null : prev))}
                    onPointerMove={handleCardMove(id)}
                    onPointerLeave={handleCardReset}
                    title={mode.blurb}
                  >
                    <span className="pc-card-inner">
                      {isHero && (
                        <span className="pc-hero-ribbon">
                          <span>{mode.inProgress ? mode.progressLabel ?? 'EM CURSO' : 'JOGAR'}</span>
                          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">
                            <path
                              d="M5 5 L12 12 L5 19 M12 5 L19 12 L12 19"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </span>
                      )}
                      <TarotCardArt mode={id} />
                      <span className="pc-foil" aria-hidden="true" />
                      <span className="pc-card-plate">
                        <span className="pc-card-kicker">{mode.kicker}</span>
                        <strong className="pc-card-title">{mode.title}</strong>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </main>

        {/* Bottom dealer-chip tally bar */}
        <footer className="pc-footer">
          <div className="pc-tally" role="group" aria-label={model.recordsSummary} data-testid="menu-records-strip">
            <span className="pc-tally-item">
              <b>{rec.duelsWon}</b> DUELOS
            </span>
            <span className="pc-tally-item">
              <b>{rec.bestActs}</b> ATOS
            </span>
            <span className="pc-tally-item">
              <b>{rec.bestStreak}</b> SEQUÊNCIA
            </span>
            <span className="pc-tally-item">
              <b>{rec.bossesDefeated}</b> GUARDIÕES
            </span>
          </div>
          <span className="pc-hint">Passe o cursor ou use Tab para abrir a mão · Enter joga a carta</span>
        </footer>
      </div>

      <div className="pc-play-flash" aria-hidden="true" />
    </div>
  );
};

export default ProposalC;
