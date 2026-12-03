import React from 'react';
import type { Phase, PhaseOrderItemDTO, PowerAvailabilityDTO, PowerCatalogItem } from '../types/game';
import { CrystalIcon, UpgradeStarIcon } from './ArcaneIcons';
import { PowerSigil } from './PowerSigil';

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
  despertar: 'Despertar',
  revelacao: 'Revelação',
  convergencia: 'Convergência',
  ascensao: 'Ascensão',
  destino: 'Destino',
};

interface Props {
  power: PowerCatalogItem;
  availability?: PowerAvailabilityDTO;
  allPowersMap?: Record<string, PowerCatalogItem>;
  /** Current table phase order used to render the compact Phase Constellation in the duel dock. */
  phaseOrder?: PhaseOrderItemDTO[];
  currentPhase?: Phase;
  /** How many times this power has already been cast in the current hand (reusable echo mark). */
  castCountInHand?: number;
  selected?: boolean;
  interactive?: boolean;
  disabled?: boolean;
  compact?: boolean;
  badgeText?: string;
  badgeClass?: string;
  extraNote?: string;
  phaseEffectHint?: { text: string; tone: 'instant' | 'advance' | 'turn' | 'react' } | null;
  focusCapWarning?: boolean;
  showRulesDetail?: boolean;
  onClick?: () => void;
  testId?: string;
}

function summarizePhaseRange(validPhases: string[], phaseOrder?: PhaseOrderItemDTO[]): string | null {
  if (!phaseOrder || phaseOrder.length === 0) return null;
  const validSet = new Set(validPhases);
  const included = phaseOrder.filter((ph) => validSet.has(ph.id));
  if (included.length === 0 || included.length >= phaseOrder.length) return null;
  if (included.length === 1) return included[0].label;
  return `${included[0].label}–${included[included.length - 1].label}`;
}

export const PowerCard: React.FC<Props> = ({
  power,
  availability,
  allPowersMap,
  phaseOrder,
  currentPhase,
  castCountInHand = 0,
  selected = false,
  interactive = false,
  disabled = false,
  compact = false,
  badgeText,
  badgeClass,
  extraNote,
  phaseEffectHint = null,
  focusCapWarning = false,
  showRulesDetail = false,
  onClick,
  testId,
}) => {
  const isAvailable = availability ? availability.available : true;
  const effCost = availability ? availability.effective_cost : power.base_cost;
  const discounted = Boolean(availability?.focus_discounted || availability?.catalyst_discounted);
  const copiedSpec =
    availability?.copied_power_id && allPowersMap
      ? allPowersMap[availability.copied_power_id]
      : null;

  const isInstantPrep =
    availability?.consumes_phase_action === false || power.consumes_phase_action === false;

  const classes = [
    'power-card',
    `cat-${power.category}`,
    compact ? 'compact' : '',
    interactive ? 'interactive' : '',
    selected ? 'selected' : '',
    discounted && isAvailable ? 'focus-empowered' : '',
    availability && !isAvailable ? 'unavailable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const Tag = interactive ? 'button' : 'div';
  const validPhaseNames = (power.valid_phase_labels && power.valid_phase_labels.length > 0
    ? power.valid_phase_labels
    : power.valid_phases.map((ph) => PHASE_LABELS[ph] || ph)
  ).join(', ');
  const restrictedRange = summarizePhaseRange(power.valid_phases, phaseOrder);

  const fullHintText = [
    phaseEffectHint?.text ? `Fluxo: ${phaseEffectHint.text}.` : '',
    focusCapWarning ? 'Aviso: seu Foco Arcano já está no máximo (1/1).' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const detailTooltip =
    availability && !isAvailable && availability.disabled_reason
      ? `${availability.disabled_reason} — Fases: ${validPhaseNames}. ${power.rules_detail}`
      : [`Fases: ${validPhaseNames}.`, power.rules_detail, fullHintText].filter(Boolean).join(' ');

  const constellationPhases: PhaseOrderItemDTO[] =
    phaseOrder && phaseOrder.length > 0
      ? phaseOrder
      : power.valid_phases.map((id) => ({
          id: id as Phase,
          label: PHASE_LABELS[id] || id,
          target_community_count: 0,
        }));
  const validPhaseSet = new Set(power.valid_phases);

  return (
    <Tag
      type={interactive ? 'button' : undefined}
      className={classes}
      onClick={interactive ? onClick : undefined}
      disabled={interactive ? disabled || Boolean(availability && !isAvailable) : undefined}
      data-testid={testId}
      title={detailTooltip}
    >
      {badgeText && <span className={`role-badge ${badgeClass || ''}`}>{badgeText}</span>}

      <div className="power-card-body">
        <div className="power-medallion-socket" aria-hidden="true">
          <div className="power-medallion-wrap">
            <PowerSigil powerId={power.id} size={compact ? 32 : 48} className="power-medallion-img" />
          </div>
        </div>

        <div className="power-content">
          <div className="power-card-header">
            <div className="power-title-stack">
              <span className="power-school-eyebrow">
                {CATEGORY_LABELS[power.category] || power.category}
                {compact && castCountInHand > 0 && (
                  <span
                    className="power-cast-echo tabular-nums"
                    title={`Conjurado ${castCountInHand}x nesta mão`}
                  >
                    &middot; &times;{castCountInHand}
                  </span>
                )}
              </span>
              <span className="power-name">
                {power.name}
                {power.upgrade_name && (
                  <span className="power-upgrade-seal" title={`${power.upgrade_name}: ${power.upgrade_summary || ''}`}>
                    <UpgradeStarIcon size={10} />
                  </span>
                )}
              </span>
            </div>

            <div className="power-header-right">
              <span
                className={`cost-crystal ${discounted ? 'discounted' : ''} ${
                  availability && !isAvailable && availability.disabled_reason?.includes('Arcana') ? 'insufficient' : ''
                }`}
                title={discounted ? `Custo reduzido por ${availability?.catalyst_discounted ? 'Catalisador' : 'Foco Arcano'} (de ${power.base_cost} para ${effCost})` : 'Custo de Arcana'}
              >
                <CrystalIcon size={14} filled />
                {discounted && <span className="cost-strike">{power.base_cost}</span>}
                <span className="tabular-nums">{effCost}</span>
              </span>
            </div>
          </div>

          {/* Compact Duel Dock vs Expanded Tome Card: Clean single-source phase indicator (zero duplicate phase walls!) */}
          {compact ? (
            <div className="power-traits-bar">
              {isInstantPrep && <span className="trait-seal instant">Instantâneo</span>}
              {power.grants_focus && <span className="trait-seal focus">+1 Foco</span>}
              {power.is_reactive && <span className="trait-seal reactive">Reação</span>}

              {phaseOrder && phaseOrder.length > 0 && (
                <span
                  className="phase-constellation"
                  title={`Fases válidas: ${validPhaseNames}`}
                  aria-label={`Fases válidas: ${validPhaseNames}`}
                >
                  {constellationPhases.map((ph) => {
                    const allowed = validPhaseSet.has(ph.id);
                    const isNow = currentPhase === ph.id;
                    return (
                      <span
                        key={ph.id}
                        className={[
                          'constellation-node',
                          allowed ? 'allowed' : 'locked',
                          isNow ? 'current' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      />
                    );
                  })}
                  {restrictedRange && <span className="constellation-range">{restrictedRange}</span>}
                </span>
              )}
            </div>
          ) : (
            <div className="power-meta-row power-meta-clean">
              <span className="phase-range-pill" title={`Fases válidas: ${validPhaseNames}`}>
                {power.valid_phases.length >= 5
                  ? 'Todas as fases'
                  : power.valid_phases.length === 1
                  ? (PHASE_LABELS[power.valid_phases[0]] || power.valid_phases[0])
                  : `${PHASE_LABELS[power.valid_phases[0]] || power.valid_phases[0]}–${PHASE_LABELS[power.valid_phases[power.valid_phases.length - 1]] || power.valid_phases[power.valid_phases.length - 1]}`}
              </span>
              {power.grants_focus && <span className="focus-chip">+1 Foco</span>}
              {power.is_reactive && <span className="focus-chip reactive">Reação</span>}
              {isInstantPrep && <span className="focus-chip instant">Instantâneo</span>}
            </div>
          )}

          <p className="power-summary">{power.summary}</p>
        </div>
      </div>

      {copiedSpec && (
        <div className="power-copied-note">
          Copia agora: <strong>{copiedSpec.name}</strong> (custo {effCost})
        </div>
      )}

      {showRulesDetail && (
        <div className="power-rules-detail">
          {power.rules_detail}
        </div>
      )}

      {extraNote && !showRulesDetail && <div className="power-extra-note">{extraNote}</div>}

      {!showRulesDetail &&
        !(compact && copiedSpec) &&
        (phaseEffectHint || focusCapWarning) &&
        (!availability || isAvailable) && (
          <div className={`power-flow-hint ${phaseEffectHint?.tone || 'turn'}`}>
            {phaseEffectHint && <span>{phaseEffectHint.text}</span>}
            {phaseEffectHint && focusCapWarning && <span>&middot;</span>}
            {focusCapWarning && <span className="focus-cap-warn">Foco 1/1</span>}
          </div>
        )}

      {availability && !isAvailable && availability.disabled_reason && (
        <div className="power-disabled-reason" title={availability.disabled_reason}>
          {availability.disabled_reason}
        </div>
      )}
    </Tag>
  );
};
