import React, { useState } from 'react';
import type { PowerCatalogItem, RunDTO } from '../types/game';
import { CrystalIcon, InfoIcon, SparkIcon } from './ArcaneIcons';
import { PowerSigil } from './PowerSigil';

interface Props {
  run: RunDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onPick: (powerId: string) => void;
}

const DRAFT_TITLES = [
  {
    step: 'Escola I · Manipulação',
    title: '1ª Oferta — Manipulação de Cartas',
    desc: 'Escolha um poder para alterar sua mão privada ou reescrever o destino da mesa.',
  },
  {
    step: 'Escola II · Informação ou Proteção',
    title: '2ª Oferta — Visão ou Selo Protetor',
    desc: 'Escolha um poder para ler cartas ocultas, ganhar Foco ou defender suas cartas em reação.',
  },
  {
    step: 'Escola III · Interferência',
    title: '3ª Oferta — Interferência Tática',
    desc: 'Escolha um poder para silenciar, espelhar ou desestabilizar o plano do rival.',
  },
];

const CATEGORY_LABELS: Record<string, string> = {
  manipulation: 'Manipulação',
  information: 'Informação',
  protection: 'Proteção',
  interference: 'Interferência',
};

const PHASE_LABELS: Record<string, string> = {
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
};

export const DraftScreen: React.FC<Props> = ({ run, powersMap, busy, onPick }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const meta = DRAFT_TITLES[run.draft_stage] || DRAFT_TITLES[0];

  return (
    <div className="stage-container anim-stage-enter" data-testid="draft-screen">
      <div className="stage-header">
        <span className="badge-pill">
          <SparkIcon size={12} />
          <span className="tabular-nums">
            Formação do Grimório &middot; Etapa {run.draft_stage + 1} de 3 &middot; {meta.step}
          </span>
        </span>
        <h1>{meta.title}</h1>
        <p>{meta.desc}</p>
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
                <span className="phase-chip cat-chip">{CATEGORY_LABELS[spec.category] || spec.category}</span>
                <span className="cost-crystal" title="Custo de Arcana">
                  <CrystalIcon size={14} filled />
                  <span className="tabular-nums">{spec.base_cost}</span>
                </span>
              </div>

              <div className="tome-medallion-halo" aria-hidden="true">
                <PowerSigil powerId={spec.id} size={48} className="draft-tome-medallion" />
              </div>

              <div className="power-name" style={{ fontSize: '1.2rem' }}>
                {spec.name}
              </div>

              <div className="power-meta-row" style={{ justifyContent: 'center' }}>
                {spec.valid_phases.map((ph) => (
                  <span key={ph} className="phase-chip">
                    {PHASE_LABELS[ph] || ph}
                  </span>
                ))}
                {spec.grants_focus && <span className="focus-chip">+1 Foco</span>}
                {spec.is_reactive && <span className="focus-chip reactive">Reação</span>}
              </div>

              <p className="power-summary" style={{ fontSize: '0.84rem', textAlign: 'center', maxWidth: 290 }}>
                {spec.summary}
              </p>

              {isExpanded && (
                <div className="power-rules-detail" style={{ textAlign: 'left', width: '100%' }}>
                  {spec.rules_detail}
                </div>
              )}

              <div className="draft-tome-footer">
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
                  <span>{isExpanded ? 'Ocultar Regra' : 'Regra Completa'}</span>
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
                  Inscrever &rarr;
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
            Grimório Inicial em Formação ({run.grimoire.length}/3)
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Selecione 1 lâmina arcana em cada etapa para compor seus 3 poderes iniciais.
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
                        {spec.name}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        {CATEGORY_LABELS[spec.category]} &middot; Custo {spec.base_cost}
                      </div>
                    </div>
                  </>
                ) : (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Espaço Rúnico #{slotIdx + 1} (Aguardando escolha)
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
