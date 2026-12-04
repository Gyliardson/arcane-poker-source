import React, { useState } from 'react';
import { useI18n } from '../i18n';
import { phaseName, powerCopy, powerName } from '../i18n/gameText';
import type { PowerCatalogItem, RunDTO } from '../types/game';
import { CrystalIcon, InfoIcon, SparkIcon } from './ArcaneIcons';
import { PowerSigil } from './PowerSigil';

interface Props {
  run: RunDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onPick: (powerId: string) => void;
}

const draftSchools = ['manipulation', 'informationOrProtection', 'interference'];

export const DraftScreen: React.FC<Props> = ({ run, powersMap, busy, onPick }) => {
  const { t, formatNumber } = useI18n();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const school = draftSchools[run.draft_stage] ?? draftSchools[0];

  return (
    <div className="stage-container anim-stage-enter" data-testid="draft-screen">
      <div className="stage-header">
        <span className="badge-pill">
          <SparkIcon size={12} />
          <span className="tabular-nums">
            {t('classic.draftStep', { step: run.draft_stage + 1 })}
          </span>
        </span>
        <h1>{t(`classic.draft.${school}.title`)}</h1>
        <p>{t(`classic.draft.${school}.help`)}</p>
      </div>

      <div className="draft-tome-grid">
        {run.current_offer.map((opt) => {
          const spec = powersMap[opt.power_id];
          if (!spec) return null;
          const isExpanded = expandedId === spec.id;
          return (
            <article
              key={opt.power_id}
              className={`power-card interactive draft-tome-card cat-${spec.category}`}
              onClick={() => {
                if (!busy) onPick(opt.power_id);
              }}
              data-testid={`draft-option-${opt.power_id}`}
            >
              <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="phase-chip cat-chip">{t(`game.school.${spec.category}`)}</span>
                <span className="cost-crystal" title={t('game.arcanaCost')}>
                  <CrystalIcon size={14} filled />
                  <span className="tabular-nums">{formatNumber(spec.base_cost)}</span>
                </span>
              </div>

              <div className="tome-medallion-halo" aria-hidden="true">
                <PowerSigil powerId={spec.id} size={48} className="draft-tome-medallion" />
              </div>

              <div className="power-name" style={{ fontSize: '1.2rem' }}>
                {powerName(t, spec)}
              </div>

              <div className="power-meta-row" style={{ justifyContent: 'center' }}>
                {spec.valid_phases.map((ph) => (
                  <span key={ph} className="phase-chip">
                    {phaseName(t, ph)}
                  </span>
                ))}
                {spec.grants_focus && <span className="focus-chip">{t('classic.focusGain')}</span>}
                {spec.is_reactive && <span className="focus-chip reactive">{t('game.reaction')}</span>}
              </div>

              <p className="power-summary" style={{ fontSize: '0.84rem', textAlign: 'center', maxWidth: 290 }}>
                {powerCopy(t, spec, 'summary')}
              </p>

              {isExpanded && (
                <div className="power-rules-detail" style={{ textAlign: 'left', width: '100%' }}>
                  {powerCopy(t, spec, 'rules_detail')}
                </div>
              )}

              <div className="draft-tome-footer" style={{ flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ minHeight: 28, fontSize: '0.75rem' }}
                  aria-expanded={isExpanded}
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedId(isExpanded ? null : spec.id);
                  }}
                >
                  <InfoIcon size={12} />
                  <span>{isExpanded ? t('classic.hideRules') : t('classic.fullRules')}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  style={{
                    minHeight: 28,
                    fontFamily: 'var(--font-serif)',
                    fontWeight: 700,
                    fontSize: '0.9rem',
                    color: 'var(--gold-bright)',
                    border: 'none',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!busy) onPick(opt.power_id);
                  }}
                  data-testid={`draft-pick-${opt.power_id}`}
                >
                  {t('classic.choosePower')} <span aria-hidden="true">&rarr;</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="draft-grimoire-bar">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '0.84rem',
              color: 'var(--gold-spec)',
              fontWeight: 700,
              letterSpacing: '0.05em',
            }}
          >
            {t('classic.startingGrimoire', { count: run.grimoire.length })}
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {t('classic.draftGoal')}
          </span>
        </div>

        <div className="grimoire-slots-row">
          {[0, 1, 2].map((slotIdx) => {
            const pid = run.grimoire[slotIdx];
            const spec = pid ? powersMap[pid] : null;
            return (
              <div key={slotIdx} className={`grimoire-slot-box ${spec ? 'filled' : ''}`}>
                {spec ? (
                  <>
                    <PowerSigil powerId={spec.id} size={32} />
                    <div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '0.96rem', color: 'var(--gold-spec)' }}>
                        {powerName(t, spec)}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {t('classic.schoolAndCost', { school: t(`game.school.${spec.category}`), cost: spec.base_cost })}
                      </div>
                    </div>
                  </>
                ) : (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {t('classic.draftSlotPending', { slot: slotIdx + 1 })}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
