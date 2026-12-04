import React, { useEffect, useState } from 'react';
import { POWER_MEDALLIONS, SCENE_SPRITES } from '../assets/pixelAssets';
import { useI18n } from '../i18n';
import { powerCopy, powerName } from '../i18n/gameText';
import type { EventChoiceDTO, PowerCatalogItem, RunDTO } from '../types/game';
import { SparkIcon } from './ArcaneIcons';
import { PowerCard } from './PowerCard';

interface Props {
  run: RunDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onChoose: (choiceId: string, replacePowerId?: string | null) => void;
}

function getChoiceVisual(choice: EventChoiceDTO): { cat: string; img: string } {
  if (choice.offered_power_id && POWER_MEDALLIONS[choice.offered_power_id]) {
    return { cat: 'cat-interference', img: POWER_MEDALLIONS[choice.offered_power_id] };
  }
  switch (choice.choice_id) {
    case 'gain_reroll':
      return { cat: 'cat-information', img: SCENE_SPRITES.eventReroll };
    case 'vital_meditation':
      return { cat: 'cat-protection', img: SCENE_SPRITES.eventVital };
    case 'scout_next_enemy':
      return { cat: 'cat-information', img: SCENE_SPRITES.eventScout };
    default:
      return { cat: 'cat-interference', img: SCENE_SPRITES.eventAltar };
  }
}

export const EventScreen: React.FC<Props> = ({ run, powersMap, busy, onChoose }) => {
  const { t } = useI18n();
  const [pendingExchange, setPendingExchange] = useState<EventChoiceDTO | null>(null);
  const ev = run.current_event;

  useEffect(() => {
    if (!pendingExchange) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingExchange(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingExchange]);

  if (!ev) return null;

  const grimoireFull = run.grimoire.length >= run.grimoire_max_size;
  const eventKey = `classic.event.${ev.event_id}`;
  const replacement = pendingExchange?.offered_power_id ? powersMap[pendingExchange.offered_power_id] : undefined;

  const handleChoice = (choice: EventChoiceDTO) => {
    if (busy) return;
    if (choice.choice_id === 'arcane_exchange' && grimoireFull) {
      setPendingExchange(choice);
      return;
    }
    onChoose(choice.choice_id, null);
  };

  return (
    <div className="stage-container anim-stage-enter" data-testid="event-screen">
      <div className="sanctuary-hero">
        <span className="badge-pill purple" style={{ marginBottom: 10 }}>
          <SparkIcon size={12} />
          <span>{t('classic.betweenActs')}</span>
        </span>

        <img
          src={SCENE_SPRITES.sanctuaryAltar}
          width={560}
          height={196}
          alt={t('classic.sanctuaryImage')}
          className="sanctuary-art-img"
          draggable={false}
        />

        <h1
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(1.4rem, 2.5vw, 1.85rem)',
            color: 'var(--gold-spec)',
            margin: '4px 0 6px',
          }}
        >
          {t(`${eventKey}.title`, {}, ev.title)}
        </h1>
        <p
          style={{
            fontFamily: 'var(--font-serif)',
            fontSize: '1.05rem',
            color: 'var(--text-soft)',
            lineHeight: 1.45,
            margin: '0 auto 4px',
            maxWidth: 640,
          }}
        >
          {t(`${eventKey}.narrative`, {}, ev.narrative)}
        </p>
      </div>

      <div className="event-path-grid">
        {ev.choices.map((c) => {
          const vis = getChoiceVisual(c);
          const choiceKey = `${eventKey}.${c.choice_id}`;
          const offered = c.offered_power_id ? powersMap[c.offered_power_id] : undefined;
          const params = { spell: offered ? powerName(t, offered) : t('game.unknownPower') };
          const detail = offered ? powerCopy(t, offered, 'summary') : t(`${choiceKey}.detail`, {}, c.description);
          const effect = c.choice_id === 'arcane_exchange'
            ? t(grimoireFull ? 'classic.exchangeReplace' : 'classic.exchangeAdd', params, c.effect_summary)
            : t(`${choiceKey}.${c.choice_id === 'vital_meditation' && run.lives >= run.max_lives ? 'fullHealth' : 'effect'}`, {}, c.effect_summary);
          return (
            <button
              key={c.choice_id}
              type="button"
              className={`power-card interactive event-choice-card ${vis.cat}`}
              disabled={busy}
              onClick={() => handleChoice(c)}
              data-testid={`event-choice-${c.choice_id}`}
            >
              <span className="phase-chip cat-chip">{t(`classic.eventKind.${c.choice_id}`)}</span>

              <img
                src={vis.img}
                width={48}
                height={48}
                alt=""
                aria-hidden="true"
                className="event-choice-medallion"
                draggable={false}
              />

              <div className="power-name" style={{ fontSize: '1.14rem', textAlign: 'center' }}>
                {t(`${choiceKey}.title`, params, c.title)}
              </div>

              <p className="power-summary" style={{ fontSize: '0.82rem', textAlign: 'center' }}>
                {detail}
              </p>

              <div
                style={{
                  width: '100%',
                  marginTop: 'auto',
                  paddingTop: 9,
                  borderTop: '1px solid rgba(201,159,73,0.22)',
                  color: 'var(--gold-spec)',
                  fontFamily: 'var(--font-serif)',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <SparkIcon size={12} />
                <span>{effect}</span>
              </div>
            </button>
          );
        })}
      </div>

      {pendingExchange && (
        <div
          className="modal-backdrop"
          onClick={() => setPendingExchange(null)}
          data-testid="modal-replace-event"
        >
          <div className="modal-card anim-modal-enter" role="dialog" aria-labelledby="classic-event-replace-title" aria-describedby="classic-event-replace-help" onClick={(e) => e.stopPropagation()}>
            <h2 id="classic-event-replace-title">{t('classic.replaceHeading')}</h2>
            <p id="classic-event-replace-help" style={{ color: 'var(--text-soft)', fontSize: '0.9rem' }}>
              {t('classic.replaceHelp', { spell: replacement ? powerName(t, replacement) : t('game.unknownPower') })}
            </p>
            <div className="cards-grid-3" style={{ marginBottom: 14 }}>
              {run.grimoire.map((pid) => {
                const spec = powersMap[pid];
                if (!spec) return null;
                return (
                  <PowerCard
                    key={pid}
                    power={spec}
                    interactive={!busy}
                    extraNote={t('classic.replacePower')}
                    onClick={() => {
                      if (busy) return;
                      const cid = pendingExchange.choice_id;
                      setPendingExchange(null);
                      onChoose(cid, pid);
                    }}
                    testId={`event-replace-${pid}`}
                  />
                );
              })}
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => setPendingExchange(null)}>
              {t('classic.cancelReplace')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
