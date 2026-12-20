import React from 'react';
import { useI18n } from '../../i18n';
import { eventChoiceText, eventSceneText } from './journeyContent';
import type { JourneySessionPayloadDTO } from '../../types/game';
import { SparkIcon } from '../ArcaneIcons';
import { EventMotifSigil } from './MapNodeSigil';
import {
  ChoiceRiskSeal,
  EventScenographyArt,
  type ChoiceRiskTone,
  type DomainVisualTheme,
  type EventVisualFamily,
} from './ChamberScenography';

type EventChoiceItem = NonNullable<JourneySessionPayloadDTO['event']>['choices'][number];

const SANCTUARY_CHOICE_ORDER: Partial<Record<string, number>> = {
  forja_arcana: 0,
  restaurar_vitalidade: 1,
  tesouro_arriscado: 2,
};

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

const ARCHIVE_IDS = new Set([
  'arquivo_dos_selos',
  'balanca_do_escriba',
  'camara_do_oraculo_cego',
  'espelho_cartografico',
]);
const ALTAR_IDS = new Set(['preparation', 'forja_clandestina', 'vigilia_do_guardiao']);
const SANCTUARY_IDS = new Set(['sanctuary', 'taverna_dos_blefes', 'mercador_errante']);

function resolveEventFamily(eventId: string, motif?: string): EventVisualFamily {
  if (ARCHIVE_IDS.has(eventId) || motif === 'oracle' || motif === 'scales' || motif === 'mirror') {
    return 'archive';
  }
  if (ALTAR_IDS.has(eventId) || motif === 'prep' || motif === 'forge' || motif === 'vigil') {
    return 'altar';
  }
  if (SANCTUARY_IDS.has(eventId) || motif === 'sanctuary' || motif === 'tavern' || motif === 'collector') {
    return 'sanctuary';
  }
  return 'rift';
}

function resolveCtaClass(riskCls: string): string {
  if (riskCls === 'safe') return 'vh-btn-emerald';
  if (riskCls === 'danger') return 'vh-btn-crimson';
  if (riskCls === 'mystery') return 'btn-arcane';
  return 'btn-primary';
}

export const JourneyEventScreen: React.FC<Props> = ({ session, busy, onChoose }) => {
  const { t } = useI18n();
  const ev = session.event!;
  const family = resolveEventFamily(ev.event_id ?? '', ev.motif);
  const domainTheme = ((session.act_map?.domain_theme as DomainVisualTheme) || 'emerald');
  const subtitle = eventSceneText(t, ev.event_id, 'subtitle', ev.subtitle || t('journey.event.defaultTitle'));
  const title = eventSceneText(t, ev.event_id, 'title', ev.title);
  const description = eventSceneText(t, ev.event_id, 'description', ev.description);

  // Saves created before this release can still contain the previous order.
  const isSanctuary = ev.event_id === 'sanctuary';
  const choices = isSanctuary ? [...ev.choices].sort((left, right) =>
    (SANCTUARY_CHOICE_ORDER[left.choice_id] ?? 3) - (SANCTUARY_CHOICE_ORDER[right.choice_id] ?? 3),
  ) : ev.choices;

  const renderChoiceCard = (c: EventChoiceItem, idx: number, isArchiveFolio: boolean) => {
    const riskCls = (RISK_BADGE_CLASS[c.risk_level || 'seguro'] || 'safe') as ChoiceRiskTone;
    const isHearth = isSanctuary && c.choice_id === 'forja_arcana';
    const pillCls = RISK_PILL_CLASS[riskCls] || 'gold';
    const ctaLabel = t(`journey.event.confirm.${riskCls}`);
    const copy = eventChoiceText(t, c, session.lives < session.max_lives, session.catalogs);

    return (
      <article
        key={c.choice_id}
        className={`vh-event-choice-card ${isArchiveFolio ? 'vh-archive-decree' : `vh-family-card-${family}`} risk-${riskCls}${isHearth ? ' vh-sanctuary-hearth-card' : ''} anim-stagger-${idx + 1}`}
        data-chamber-tone={isHearth ? 'forge' : riskCls}
        data-testid={`event-choice-${c.choice_id}`}
      >
        <div className="vh-event-choice-head">
          <span className={`badge-pill ${pillCls}`}>{copy.subtitle}</span>
          <ChoiceRiskSeal risk={riskCls} onParchment={isArchiveFolio} size={isArchiveFolio ? 28 : 30} />
        </div>

        <h2 className="etc-title">{copy.title}</h2>

        <p className={`etc-desc ${copy.detail ? '' : 'is-empty'}`} aria-hidden={!copy.detail || undefined}>
          {copy.detail || '\u00a0'}
        </p>

        <div className="event-tradeoff-ledger">
          {c.gain_summary && (
            <div className="etb-row gain">
              <span className="etb-key">{t('journey.event.benefit')}</span>
              <strong>{copy.gain_summary}</strong>
            </div>
          )}
          {c.risk_summary && (
            <div className={`etb-row risk-${riskCls}`}>
              <span className="etb-key">{t('journey.event.tradeoff')}</span>
              <strong>{copy.risk_summary}</strong>
            </div>
          )}
        </div>

        <div className="etc-foot">
          {c.disabled_reason && <div className="jwb-warn">{copy.disabled_reason}</div>}
          <button
            type="button"
            className={`btn ${isHearth ? 'btn-primary' : resolveCtaClass(riskCls)} etc-cta`}
            disabled={busy || !c.enabled}
            aria-label={t('journey.namedAction', { action: ctaLabel, item: copy.title })}
            onClick={() => onChoose(c.choice_id)}
            data-testid={`btn-choose-event-${c.choice_id}`}
          >
            <span>{ctaLabel}</span>
          </button>
        </div>
      </article>
    );
  };

  if (family === 'archive') {
    return (
      <div className="journey-stage-screen" data-testid="journey-event-screen">
        <div className="sanctuary-chamber-shell vh-event-shell vh-event-archive vh-mat-wood anim-stage-enter">
          <div className="arena-brass-frame" aria-hidden="true" />

          <div className="vh-archive-desk-grid">
            {/* Left: Vaulted Library Scenography + Engraved Narrative Plaque */}
            <aside className="vh-archive-scene-col">
              <div className="vh-event-diorama-frame archive">
                <EventScenographyArt
                  family="archive"
                  eventId={ev.event_id}
                  motif={ev.motif}
                  domainTheme={domainTheme}
                />
                <div className="vh-event-motif-crest" aria-hidden="true">
                  <EventMotifSigil motif={ev.motif || 'oracle'} size={34} />
                </div>
              </div>

              <header className="vh-archive-narrative-plaque">
                <div className="journey-eyebrow">
                  <SparkIcon size={13} />
                  <span>{subtitle}</span>
                </div>
                <h1 className="journey-title">{title}</h1>
                <p className="event-narrative-prose">{description}</p>
              </header>
            </aside>

            {/* Right: Warm Ivory Parchment Folio with Wax-Sealed Decrees */}
            <section className="vh-archive-folio vh-mat-parchment vh-brass-clasp">
              <div className="vh-archive-decrees-stack">
                {choices.map((c, idx) => renderChoiceCard(c, idx, true))}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  const shellMat =
    family === 'altar'
      ? 'vh-mat-stone'
      : family === 'sanctuary'
      ? 'vh-mat-hearth'
      : 'vh-mat-velvet';

  return (
    <div className="journey-stage-screen" data-testid="journey-event-screen">
      <div className={`sanctuary-chamber-shell vh-event-shell vh-event-${family} ${shellMat} anim-stage-enter`}>
        <div className="arena-brass-frame" aria-hidden="true" />

        {/* Architectural Panoramic Scenography Banner + Narrative Inscription */}
        <header className={`vh-event-panorama-hero family-${family}`}>
          <div className="vh-event-diorama-frame panoramic">
            <EventScenographyArt
              family={family}
              eventId={ev.event_id}
              motif={ev.motif}
              domainTheme={domainTheme}
            />
          </div>
          <div className="vh-event-hero-overlay">
            <div className="event-motif-medallion">
              <EventMotifSigil motif={ev.motif || 'oracle'} size={44} />
            </div>
            <div className="event-altar-copy">
              <div className="journey-eyebrow">
                <SparkIcon size={13} />
                <span>{subtitle}</span>
              </div>
              <h1 className="journey-title">{title}</h1>
              <p className="event-narrative-prose">{description}</p>
            </div>
          </div>
        </header>

        {/* Compact Choice Grid tailored to the Chamber's Material Grammar */}
        <div className={`vh-event-choices-grid cols-${Math.min(3, Math.max(1, choices.length))}`}>
          {choices.map((c, idx) => renderChoiceCard(c, idx, false))}
        </div>
      </div>
    </div>
  );
};
