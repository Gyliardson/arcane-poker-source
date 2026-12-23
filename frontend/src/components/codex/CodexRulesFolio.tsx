import { useId, useState } from 'react';
import { useI18n } from '../../i18n';
import { phaseName } from '../../i18n/gameText';
import type { RulesReferenceDTO } from '../../types/game';
import { CardMiniIcon, ChevronsRightIcon, CodexIcon, CrystalIcon, ShieldIcon } from '../ArcaneIcons';
import { PhaseEmblemIcon } from '../PhaseAstrolabeTrack';
import './codexRulesFolio.css';

const strategicPhases = [
  { id: 'despertar', target_community_count: 2, reveals_sealed: false },
  { id: 'revelacao', target_community_count: 3, reveals_sealed: false },
  { id: 'convergencia', target_community_count: 4, reveals_sealed: true },
  { id: 'ascensao', target_community_count: 5, reveals_sealed: false },
  { id: 'destino', target_community_count: 6, reveals_sealed: false },
];

const classicPhases = [
  { id: 'flop', target_community_count: 3, reveals_sealed: false },
  { id: 'turn', target_community_count: 4, reveals_sealed: false },
  { id: 'river', target_community_count: 5, reveals_sealed: false },
];

const sections = [
  { icon: CrystalIcon, title: 'onboarding.visualCodex.eco.arcanaTitle', body: 'onboarding.visualCodex.eco.arcanaBody' },
  { icon: ShieldIcon, title: 'codex.sealedTitle', body: 'codex.sealed' },
  { icon: CodexIcon, title: 'onboarding.visualCodex.eco.grimoireTitle', body: 'codex.grimoire' },
  { icon: CardMiniIcon, title: 'codex.actionsTitle', body: 'codex.priority' },
];

type FolioPhase = { id: string; target_community_count: number; reveals_sealed?: boolean };

export function CodexPhaseRail({ phases }: { phases: readonly FolioPhase[] }) {
  const { t } = useI18n();
  return (
    <ol className="codex-phases-rail">
      {phases.map((phase, index) => (
        <li key={phase.id} className={`codex-phase-node${phase.reveals_sealed ? ' is-seal' : ''}`}>
          <span className="codex-phase-step">{index + 1}</span>
          <PhaseEmblemIcon phaseId={phase.id} />
          <strong className="codex-phase-name">{phaseName(t, phase.id)}</strong>
          <span className="codex-phase-meta">{t('codex.onBoard', { count: phase.target_community_count })}</span>
          {phase.reveals_sealed && <span className="codex-phase-seal-tag">{t('codex.opensSeal')}</span>}
        </li>
      ))}
    </ol>
  );
}

export function CodexRulesFolio({ reference }: { reference?: RulesReferenceDTO | null }) {
  const { t } = useI18n();
  const [advanced, setAdvanced] = useState(false);
  const [journeyEconomy, setJourneyEconomy] = useState(false);
  const advancedId = useId();
  const journeyEconomyId = useId();
  const chapters = [
    { title: 'codex.strategicFolio', summary: 'codex.win', phases: reference?.chronicles.phases ?? strategicPhases },
    { title: 'codex.classicFolio', summary: 'duel.freeHand', phases: classicPhases },
  ];

  return (
    <section className="codex-rules-block codex-folio" data-testid="codex-rules-folio">
      <h3>{t('codex.essentials')}</h3>
      {chapters.map(({ title, summary, phases }) => (
        <section key={title} className="codex-folio-chapter">
          <h4>{t(title)}</h4>
          <p>{t(summary)}</p>
          <CodexPhaseRail phases={phases} />
        </section>
      ))}
      <p>{t('codex.twoPlusThree')}</p>
      <div className="codex-pillars-grid">
        {sections.map(({ icon: Icon, title, body }) => (
          <article className="codex-pillar-card" key={title}>
            <div className="codex-pillar-head">
              <span className="codex-pillar-icon"><Icon size={15} /></span>
              <h4>{t(title)}</h4>
            </div>
            <p>{t(body)}</p>
          </article>
        ))}
      </div>
      <div className="codex-brass-details">
        <button type="button" className="codex-brass-clasp" aria-expanded={advanced}
          aria-controls={advancedId} onClick={() => setAdvanced(open => !open)}>
          {t('codex.advanced')}
          <span className="codex-clasp-indicator" aria-hidden="true"><ChevronsRightIcon size={13} /></span>
        </button>
        <div id={advancedId} className="codex-brass-details-body" hidden={!advanced}>
          {(['omen', 'reaction', 'silence', 'classic'] as const).map(topic => (
            <div key={topic} className="codex-detail-tile">
              <strong>{t(`codex.topic.${topic}`)}</strong>
              <span>{t(`codex.${topic}`)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="codex-brass-details">
        <button type="button" className="codex-brass-clasp" aria-expanded={journeyEconomy}
          aria-controls={journeyEconomyId} onClick={() => setJourneyEconomy(open => !open)}>
          {t('codex.journeyEconomy')}
          <span className="codex-clasp-indicator" aria-hidden="true"><ChevronsRightIcon size={13} /></span>
        </button>
        <div id={journeyEconomyId} className="codex-brass-details-body" hidden={!journeyEconomy}>
          {(['contracts', 'preparation', 'loot'] as const).map(topic => (
            <div key={topic} className="codex-detail-tile">
              <strong>{t(`codex.topic.${topic}`)}</strong>
              <span>{t(`codex.${topic}`)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
