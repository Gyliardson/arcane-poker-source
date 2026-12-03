import React, { useRef } from 'react';
import { CodexIcon, LabChartIcon, SettingsIcon } from '../../components/ArcaneIcons';
import { CardFaceSvg, SealedBackSvg } from '../art/CardFace';
import { ParticleField } from '../art/ParticleField';
import { useLaunch } from '../hooks';
import { LAUNCH_TRANSITION_MS } from '../motion';
import type { MenuMode, ModeId, ProposalProps } from '../types';
import { BookCoverArt, BookPagesArt } from './BookArt';
import { CandleArt } from './CandleArt';
import { MapArt } from './MapArt';
import { InkwellArt, SealFragmentsArt } from './PropsArt';
import { useLightRig } from './useLightRig';
import './proposalA.css';

const UTILITY_ICONS = {
  codex: CodexIcon,
  settings: SettingsIcon,
  dev: LabChartIcon,
} as const;

interface TagProps {
  kicker: string;
  title: string;
  primary?: boolean;
}

const Tag: React.FC<TagProps> = ({ kicker, title, primary }) => (
  <span className={`pa-tag${primary ? ' pa-tag-primary' : ''}`}>
    <i className="pa-tag-hole" aria-hidden="true" />
    <span className="pa-tag-kicker">{kicker}</span>
    <strong className="pa-tag-title">
      {title}
      {primary && (
        <svg viewBox="0 0 24 24" className="pa-tag-arrow" aria-hidden="true" focusable="false">
          <path d="M5 5 L12 12 L5 19 M12 5 L19 12 L12 19" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </strong>
  </span>
);

/** Duel tally scratched into the table: one mark per won duel, grouped in fives. */
const TallyMarks: React.FC<{ count: number }> = ({ count }) => {
  const shown = Math.min(count, 30);
  const groups = Math.max(1, Math.ceil(shown / 5));
  const marks: React.ReactNode[] = [];
  for (let g = 0; g < groups; g++) {
    const inGroup = Math.min(5, shown - g * 5);
    for (let i = 0; i < Math.min(4, inGroup); i++) {
      const jitter = ((g * 7 + i * 3) % 5) - 2;
      marks.push(
        <path
          key={`${g}-${i}`}
          d={`M${g * 52 + i * 10 + 4 + jitter * 0.4} 4 L${g * 52 + i * 10 + 3 - jitter * 0.4} 38`}
        />
      );
    }
    if (inGroup === 5) marks.push(<path key={`${g}-d`} d={`M${g * 52 - 2} 32 L${g * 52 + 42} 8`} />);
  }
  return (
    <svg viewBox={`0 0 ${groups * 52} 44`} className="pa-tally-svg" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        {marks}
      </g>
    </svg>
  );
};

const ProposalA: React.FC<ProposalProps> = ({ model, reducedMotion }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  useLightRig(rootRef, !reducedMotion);
  const { launching, launch } = useLaunch(reducedMotion, LAUNCH_TRANSITION_MS.tableObject);

  const go = (mode: MenuMode) => () => launch(mode.id, mode.onSelect);
  const { expedition, chronicle, duel } = model.modes;
  const stateFor = (id: ModeId) => (launching ? (launching === id ? 'chosen' : 'away') : 'idle');
  const wonCount = model.records.duelsWon;

  return (
    <div
      ref={rootRef}
      className="ml-proposal pa-root"
      data-testid="menu-proposal-a"
      data-launching={launching ?? undefined}
    >
      <div className="pa-table" aria-hidden="true" />
      <div className="pa-vignette" aria-hidden="true" />
      <div className="pa-pool pa-pool-candle" aria-hidden="true" />
      <div className="pa-pool pa-pool-pointer" aria-hidden="true" />
      <ParticleField className="pa-dust" reducedMotion={reducedMotion} rgb="255,205,140" density={64} alpha={0.5} rise={-0.01} />

      <div className="pa-stage">
        <header className="pa-title-block">
          <p className="pa-kicker">Tabuleiro dos Selos Partidos</p>
          <h1 className="pa-title">Arcane Poker</h1>
        </header>

        <div className="pa-candle" data-candle aria-hidden="true">
          <div className="pa-candle-halo" />
          <CandleArt />
        </div>

        <div className="pa-prop pa-prop-ink" data-lit aria-hidden="true">
          <InkwellArt />
        </div>
        <div className="pa-prop pa-prop-seal" data-lit aria-hidden="true">
          <SealFragmentsArt />
        </div>

        <main className="pa-modes" aria-label="Modos de jogo">
          <button
            type="button"
            className="pa-obj pa-obj-map"
            data-state={stateFor('expedition')}
            data-testid={expedition.testId}
            disabled={expedition.disabled}
            onClick={go(expedition)}
            title={expedition.blurb}
          >
            <span className="pa-obj-body pa-map-body" data-lit>
              <MapArt />
            </span>
            <Tag primary kicker={expedition.kicker} title={expedition.title} />
          </button>

          <button
            type="button"
            className="pa-obj pa-obj-book"
            data-state={stateFor('chronicle')}
            data-testid={chronicle.testId}
            disabled={chronicle.disabled}
            onClick={go(chronicle)}
            title={chronicle.blurb}
          >
            <span className="pa-obj-body pa-book-body" data-lit>
              <span className="pa-book-pages">
                <BookPagesArt />
              </span>
              <span className="pa-book-cover">
                <BookCoverArt />
              </span>
            </span>
            <Tag kicker={chronicle.kicker} title={chronicle.title} />
          </button>

          <button
            type="button"
            className="pa-obj pa-obj-deck"
            data-state={stateFor('duel')}
            data-testid={duel.testId}
            disabled={duel.disabled}
            onClick={go(duel)}
            title={duel.blurb}
          >
            <span className="pa-obj-body pa-deck-body" data-lit>
              <span className="pa-mat" />
              <span className="pa-deck">
                <span className="pa-dcard pa-dcard-stack s1" />
                <span className="pa-dcard pa-dcard-stack s2" />
                <span className="pa-dcard pa-dcard-stack s3" />
                <span className="pa-dcard pa-dcard-face pa-face-left">
                  <CardFaceSvg rank="A" suit="S" />
                </span>
                <span className="pa-dcard pa-dcard-face pa-face-right">
                  <CardFaceSvg rank="K" suit="H" />
                </span>
                <span className="pa-dcard pa-dcard-top">
                  <SealedBackSvg />
                  <i className="pa-seal-glow" />
                </span>
              </span>
            </span>
            <Tag kicker={duel.kicker} title={duel.title} />
          </button>

          {model.newExpedition && (
            <button
              type="button"
              className="pa-note"
              data-testid={model.newExpedition.testId}
              disabled={model.newExpedition.disabled}
              onClick={model.newExpedition.onSelect}
              data-state={launching ? 'away' : 'idle'}
            >
              <span className="pa-note-dot" aria-hidden="true" />
              {model.newExpedition.label}
            </button>
          )}
        </main>

        <nav className="pa-utils" aria-label="Utilitários" data-testid="menu-secondary-actions">
          {model.utilities.map((u) => {
            const Icon = UTILITY_ICONS[u.id];
            return (
              <button key={u.id} type="button" className="pa-util" onClick={u.onSelect} data-testid={u.testId} title={u.title}>
                <span className="pa-token" aria-hidden="true">
                  <Icon size={16} />
                </span>
                <span className="pa-util-label">{u.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pa-tally" role="group" aria-label={model.recordsSummary} data-testid="menu-records-strip">
          <TallyMarks count={wonCount} />
          <p className="pa-tally-label" aria-hidden="true">
            {wonCount === 0 ? 'Nenhum duelo vencido' : wonCount === 1 ? '1 duelo vencido' : `${wonCount} duelos vencidos`}
          </p>
        </div>
      </div>

      <div className="pa-curtain" aria-hidden="true" />
    </div>
  );
};

export default ProposalA;
