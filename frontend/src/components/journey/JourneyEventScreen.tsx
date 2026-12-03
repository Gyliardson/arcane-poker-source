import React from 'react';
import type { JourneySessionPayloadDTO } from '../../types/game';
import { SparkIcon } from '../ArcaneIcons';
import { EventMotifSigil } from './MapNodeSigil';

interface Props {
  session: JourneySessionPayloadDTO;
  busy: boolean;
  onChoose: (choiceId: string) => void;
}

const RISK_BADGE_CLASS: Record<string, string> = {
  seguro: 'safe',
  custo: 'cost',
  risco: 'danger',
  misterio: 'mystery',
};

const RISK_PILL_CLASS: Record<string, string> = {
  safe: 'emerald',
  cost: 'amber',
  danger: 'crimson',
  mystery: 'purple',
};

const RISK_CTA_LABEL: Record<string, string> = {
  danger: 'Firmar Pacto',
  cost: 'Aceitar Contrapartida',
  mystery: 'Tocar o Véu',
  safe: 'Consagrar Escolha',
};

export const JourneyEventScreen: React.FC<Props> = ({ session, busy, onChoose }) => {
  const ev = session.event!;
  return (
    <div className="journey-stage-screen" data-testid="journey-event-screen">
      <div className="sanctuary-chamber-shell event-chamber-v2 anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        {/* Atmospheric Sanctuary Altar Banner */}
        <header className="event-altar-hero">
          <div className="event-motif-medallion">
            <EventMotifSigil motif={ev.motif || 'oracle'} size={52} />
          </div>
          <div className="event-altar-copy">
            <div className="journey-eyebrow">
              <SparkIcon size={14} />
              <span>{ev.subtitle || 'Câmara do Véu'}</span>
            </div>
            <h1 className="journey-title">{ev.title}</h1>
            <p className="event-narrative-prose">{ev.description}</p>
          </div>
        </header>

        <div className="journey-offer-grid three-cols event-tablets-grid">
          {ev.choices.map((c, idx) => {
            const riskCls = RISK_BADGE_CLASS[c.risk_level || 'seguro'] || 'safe';
            const pillCls = RISK_PILL_CLASS[riskCls] || 'gold';
            const ctaLabel = RISK_CTA_LABEL[riskCls] || 'Consagrar Escolha';
            return (
              <div
                key={c.choice_id}
                className={`event-tablet-card event-choice-tile risk-${riskCls} anim-stagger-${idx + 1}`}
                data-testid={`event-choice-${c.choice_id}`}
              >
                <div className="etc-top">
                  <span className={`badge-pill ${pillCls}`}>{c.subtitle}</span>
                  <h2 className="etc-title">{c.title}</h2>
                  <p className="etc-desc">{c.detail}</p>
                </div>

                {(c.gain_summary || c.risk_summary) && (
                  <div className="event-tradeoff-ledger">
                    {c.gain_summary && (
                      <div className="etb-row gain">
                        <span className="etb-key">Benefício</span>
                        <strong>{c.gain_summary}</strong>
                      </div>
                    )}
                    {c.risk_summary && (
                      <div className={`etb-row risk-${riskCls}`}>
                        <span className="etb-key">Contrapartida</span>
                        <strong>{c.risk_summary}</strong>
                      </div>
                    )}
                  </div>
                )}

                <div className="etc-foot">
                  {c.disabled_reason && <div className="jwb-warn">{c.disabled_reason}</div>}
                  <button
                    type="button"
                    className={`btn ${riskCls === 'danger' ? 'btn-primary' : riskCls === 'mystery' ? 'btn-arcane' : 'btn-primary'} etc-cta`}
                    disabled={busy || !c.enabled}
                    onClick={() => onChoose(c.choice_id)}
                    data-testid={`btn-choose-event-${c.choice_id}`}
                  >
                    <span>{ctaLabel}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
