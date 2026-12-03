import React from 'react';
import type { JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { localizeArcaneLabel } from '../../utils/arcaneText';
import { CrystalIcon, PlayIcon, SparkIcon } from '../ArcaneIcons';
import { PowerCard } from '../PowerCard';
import { PowerSigil } from '../PowerSigil';

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onPickCore: (coreId: string) => void;
  onPickDraft: (powerId: string) => void;
}

const DRAFT_STEPS = ['Núcleo', '4º Poder', '5º Poder', '6º Poder'];

export const JourneyStarterDraft: React.FC<Props> = ({
  session,
  powersMap,
  busy,
  onPickCore,
  onPickDraft,
}) => {
  const isCoreStage = session.stage === 'initial_core';
  const owned = session.build?.power_collection || [];
  const currentStepIdx = isCoreStage ? 0 : Math.min(3, (session.starter?.draft_step ?? 0) + 1);

  return (
    <div className="journey-stage-screen journey-draft-stage" data-testid={isCoreStage ? 'journey-core-screen' : 'journey-draft-screen'}>
      <div className="sanctuary-chamber-shell anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        {/* Ceremonial Header + Brass 4-Step Diamond Progress Track */}
        <header className="chamber-hero-header">
          <div className="chamber-hero-copy">
            <div className="journey-eyebrow">
              <SparkIcon size={14} />
              <span>
                {isCoreStage
                  ? 'Passo 1 de 4 · Fundação do Grimório'
                  : `Passo ${currentStepIdx + 1} de 4 · Expansão Inicial (${owned.length}/6)`}
              </span>
            </div>
            <h1 className="journey-title">
              {isCoreStage ? 'Escolha seu Núcleo Estratégico Inicial' : 'Complete seu Grimório Inicial de 6 Poderes'}
            </h1>
            <p className="journey-subtitle">
              {isCoreStage
                ? 'Inicie a travessia com um núcleo coeso de 3 poderes e 40 Fragmentos Arcanos. Relíquias e aprimoramentos serão forjados no caminho.'
                : 'Escolha 1 entre 3 tomos complementares para fechar sua formação 3+1+2 de abertura.'}
            </p>
          </div>

          <div className="draft-stepper-track" aria-label={`Passo ${currentStepIdx + 1} de 4`}>
            {DRAFT_STEPS.map((label, idx) => {
              const done = idx < currentStepIdx;
              const active = idx === currentStepIdx;
              return (
                <div key={label} className={`draft-step-node ${done ? 'done' : active ? 'active' : ''}`}>
                  <span className="draft-step-diamond" aria-hidden="true" />
                  <span className="draft-step-lbl">{label}</span>
                </div>
              );
            })}
          </div>
        </header>

        {/* Illuminated 6-Slot Grimoire Progress Dock during Power Expansion */}
        {!isCoreStage && owned.length > 0 && (
          <div className="draft-grimoire-dock anim-stagger-1" data-testid="journey-starter-owned">
            <div className="dgd-meta">
              <span className="jos-label">Grimório em Formação</span>
              <span className="dgd-count tabular-nums">{owned.length} / 6</span>
            </div>
            <div className="dgd-slots-row">
              {Array.from({ length: 6 }).map((_, slotIdx) => {
                const pid = owned[slotIdx];
                const spec = pid ? powersMap[pid] : null;
                const roleTag = slotIdx < 3 ? `Fixo ${slotIdx + 1}` : slotIdx === 3 ? 'Adapt.' : `Res. ${slotIdx - 3}`;
                return (
                  <div
                    key={slotIdx}
                    className={`dgd-socket ${pid ? `filled cat-${spec?.category ?? 'manipulation'}` : slotIdx === owned.length ? 'next-socket' : 'empty'}`}
                  >
                    <span className="dgd-slot-role">{roleTag}</span>
                    {pid ? (
                      <div className="dgd-slot-power">
                        <PowerSigil powerId={pid} size={16} />
                        <span>{spec?.name || pid}</span>
                      </div>
                    ) : (
                      <span className="dgd-slot-empty">{slotIdx === owned.length ? 'Escolhendo...' : 'Vazio'}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {isCoreStage ? (
          <div className="journey-offer-grid three-cols core-tomes-grid">
            {session.starter?.core_offers.map((core, idx) => (
              <div
                key={core.core_id}
                className={`core-tome-card core-card-${core.core_id} anim-stagger-${idx + 1}`}
                data-testid={`core-offer-${core.core_id}`}
              >
                <div className="core-tome-crest">
                  <span className="badge-pill gold">{core.playstyle}</span>
                  <h2 className="core-tome-title">{core.name}</h2>
                  <p className="core-tome-desc">{core.summary}</p>
                </div>

                <div className="jcc-core-powers">
                  {core.powers.map((pid) => {
                    const spec = powersMap[pid];
                    return (
                      <div key={pid} className={`jcc-power-mini cat-${spec?.category ?? 'manipulation'}`}>
                        <div className="jcc-mini-sigil">
                          <PowerSigil powerId={pid} size={32} />
                        </div>
                        <div className="jcc-mini-body">
                          <strong>{spec?.name || pid}</strong>
                          <div className="jcc-mini-sub">{spec?.summary}</div>
                        </div>
                        {spec && (
                          <span className="cost-crystal jcc-mini-cost" title="Custo base de Arcana">
                            <CrystalIcon size={11} filled />
                            <span className="tabular-nums">{spec.base_cost}</span>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="btn btn-primary core-tome-cta"
                  disabled={busy}
                  onClick={() => onPickCore(core.core_id)}
                  data-testid={`btn-pick-core-${core.core_id}`}
                >
                  <PlayIcon size={14} />
                  <span>Adotar {core.name}</span>
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="journey-offer-grid three-cols draft-tomes-grid">
            {session.starter?.draft_offers.map((offer, idx) => {
              const spec = powersMap[offer.power_id];
              if (!spec) return null;
              return (
                <div
                  key={offer.power_id}
                  className={`journey-draft-wrap anim-stagger-${idx + 1}`}
                  data-testid={`draft-offer-${offer.power_id}`}
                >
                  <PowerCard
                    power={spec}
                    interactive
                    disabled={busy}
                    badgeText={localizeArcaneLabel(offer.reason)}
                    badgeClass="versatility"
                    showRulesDetail
                    onClick={() => onPickDraft(offer.power_id)}
                    testId={`btn-pick-starter-power-${offer.power_id}`}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
