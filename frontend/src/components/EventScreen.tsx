import React, { useEffect, useState } from 'react';
import { POWER_MEDALLIONS, SCENE_SPRITES } from '../assets/pixelAssets';
import type { EventChoiceDTO, PowerCatalogItem, RunDTO } from '../types/game';
import { SparkIcon } from './ArcaneIcons';
import { PowerCard } from './PowerCard';

interface Props {
  run: RunDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onChoose: (choiceId: string, replacePowerId?: string | null) => void;
}

function getChoiceVisual(choice: EventChoiceDTO): { cat: string; img: string; tag: string } {
  if (choice.offered_power_id && POWER_MEDALLIONS[choice.offered_power_id]) {
    return { cat: 'cat-interference', img: POWER_MEDALLIONS[choice.offered_power_id], tag: 'Altar da Troca' };
  }
  switch (choice.choice_id) {
    case 'gain_reroll':
      return { cat: 'cat-information', img: SCENE_SPRITES.eventReroll, tag: 'Calibração' };
    case 'vital_meditation':
      return { cat: 'cat-protection', img: SCENE_SPRITES.eventVital, tag: 'Restauração' };
    case 'scout_next_enemy':
      return { cat: 'cat-information', img: SCENE_SPRITES.eventScout, tag: 'Presságio' };
    default:
      return { cat: 'cat-interference', img: SCENE_SPRITES.eventAltar, tag: 'Ritual Arcano' };
  }
}

export const EventScreen: React.FC<Props> = ({ run, powersMap, busy, onChoose }) => {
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
          <span>Encontro entre Atos</span>
        </span>

        <img
          src={SCENE_SPRITES.sanctuaryAltar}
          width={560}
          height={196}
          alt="Santuário de obsidiana iluminado por velas azuis"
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
          {ev.title}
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
          {ev.narrative}
        </p>
      </div>

      <div className="event-path-grid">
        {ev.choices.map((c) => {
          const vis = getChoiceVisual(c);
          return (
            <button
              key={c.choice_id}
              type="button"
              className={`power-card interactive event-choice-card ${vis.cat}`}
              disabled={busy}
              onClick={() => handleChoice(c)}
              data-testid={`event-choice-${c.choice_id}`}
            >
              <span className="phase-chip cat-chip">{vis.tag}</span>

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
                {c.title}
              </div>

              <p className="power-summary" style={{ fontSize: '0.82rem', textAlign: 'center' }}>
                {c.description}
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
                <span>{c.effect_summary}</span>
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
          <div className="modal-card anim-modal-enter" onClick={(e) => e.stopPropagation()}>
            <h2>Escolha o poder a substituir</h2>
            <p style={{ color: 'var(--text-soft)', fontSize: '0.9rem' }}>
              Seu grimório está cheio ({run.grimoire_max_size}). Selecione qual poder trocar por{' '}
              <strong style={{ color: 'var(--gold-bright)' }}>
                {powersMap[pendingExchange.offered_power_id || '']?.name}
              </strong>
              .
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
                    extraNote="Clique para substituir este poder"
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
              Voltar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
