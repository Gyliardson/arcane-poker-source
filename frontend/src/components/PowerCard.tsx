import { useI18n, type Translate } from '../i18n';
import { phaseName, powerCopy, powerName, powerUnavailable } from '../i18n/gameText';
import React from 'react';
import type { Phase, PhaseOrderItemDTO, PowerAvailabilityDTO, PowerCatalogItem } from '../types/game';
import { CrystalIcon, UpgradeStarIcon } from './ArcaneIcons';
import { PowerSigil } from './PowerSigil';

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
  onClick?: React.MouseEventHandler<HTMLElement>;
  testId?: string;
  instructionHighlight?: boolean;
  instructionDescription?: string;
}

function summarizePhaseRange(t: Translate, validPhases: string[], phaseOrder?: PhaseOrderItemDTO[]): string | null {
  if (!phaseOrder || phaseOrder.length === 0) return null;
  const validSet = new Set(validPhases);
  const included = phaseOrder.filter((ph) => validSet.has(ph.id));
  if (included.length === 0 || included.length >= phaseOrder.length) return null;
  if (included.length === 1) return phaseName(t, included[0].id, included[0].label);
  return t('game.phaseRange', { first: phaseName(t, included[0].id, included[0].label), last: phaseName(t, included[included.length - 1].id, included[included.length - 1].label) });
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
  instructionHighlight,
  instructionDescription,
}) => {
  const { t, locale } = useI18n();
  const name = powerName(t, power);
  const rules = powerCopy(t, power, 'rules_detail');
  const disabledReason = powerUnavailable(t, availability);
  const insufficient = availability?.disabled_reason_key
    ? ['availability.insufficientArcana', 'availability.insufficientArcanaReaction'].includes(availability.disabled_reason_key)
    : availability?.disabled_reason?.includes('Arcana');
  const upgradeId = power.upgrade_text_id ?? power.upgrade_id;
  const upgradeName = upgradeId && t('content.upgrade.' + upgradeId + '.name', {}, power.upgrade_name);
  const upgradeSummary = upgradeId && t('content.upgrade.' + upgradeId + '.summary', {}, power.upgrade_summary);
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
  const validPhaseNames = new Intl.ListFormat(locale, { type: 'unit' }).format(
    power.valid_phases.map((phase, index) => phaseName(t, phase, power.valid_phase_labels?.[index] ?? phase)),
  );
  const restrictedRange = summarizePhaseRange(t, power.valid_phases, phaseOrder);
  const phaseHint = t('game.validPhases', { phases: validPhaseNames });
  const detailTooltip = [
    availability && !isAvailable ? disabledReason : null,
    phaseHint,
    rules,
    phaseEffectHint?.text,
    focusCapWarning ? t('game.focusFullHint') : null,
  ].filter(Boolean).join(' ');

  const constellationPhases: PhaseOrderItemDTO[] =
    phaseOrder && phaseOrder.length > 0
      ? phaseOrder
      : power.valid_phases.map((id) => ({
          id: id as Phase,
          label: phaseName(t, id),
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
      data-instruction-highlight={instructionHighlight || undefined}
      aria-describedby={instructionDescription}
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
                {t('game.school.' + power.category)}
                {compact && castCountInHand > 0 && (
                  <span
                    className="power-cast-echo tabular-nums"
                    title={t('game.castsThisHand', { count: castCountInHand })}
                  >
                    &middot; &times;{castCountInHand}
                  </span>
                )}
              </span>
              <span className="power-name">
                {name}
                {power.upgrade_name && (
                  <span className="power-upgrade-seal" title={t('game.upgradeHint', { name: upgradeName ?? power.upgrade_name, summary: upgradeSummary ?? power.upgrade_summary ?? '' })}>
                    <UpgradeStarIcon size={10} />
                  </span>
                )}
              </span>
            </div>

            <div className="power-header-right">
              <span
                className={`cost-crystal ${discounted ? 'discounted' : ''} ${
                  availability && !isAvailable && insufficient ? 'insufficient' : ''
                }`}
                title={discounted ? t('game.discountedCost', { reason: availability?.catalyst_discounted ? t('game.catalyst') : t('game.focus'), base: power.base_cost, cost: effCost }) : t('game.arcanaCost')}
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
              {isInstantPrep && <span className="trait-seal instant">{t('game.instant')}</span>}
              {power.grants_focus && <span className="trait-seal focus">{t('game.oneFocus')}</span>}
              {power.is_reactive && <span className="trait-seal reactive">{t('game.reaction')}</span>}

              {phaseOrder && phaseOrder.length > 0 && (
                <span
                  className="phase-constellation"
                  title={phaseHint}
                  aria-label={phaseHint}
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
              <span className="phase-range-pill" title={phaseHint}>
                {power.valid_phases.length >= 5
                  ? t('game.allPhases')
                  : power.valid_phases.length === 1
                  ? phaseName(t, power.valid_phases[0])
                  : t('game.phaseRange', { first: phaseName(t, power.valid_phases[0]), last: phaseName(t, power.valid_phases[power.valid_phases.length - 1]) })}
              </span>
              {power.grants_focus && <span className="focus-chip">{t('game.oneFocus')}</span>}
              {power.is_reactive && <span className="focus-chip reactive">{t('game.reaction')}</span>}
              {isInstantPrep && <span className="focus-chip instant">{t('game.instant')}</span>}
            </div>
          )}

          <p className="power-summary">{powerCopy(t, power, 'summary')}</p>
        </div>
      </div>

      {copiedSpec && (
        <div className="power-copied-note">
          {t('game.copiedPower', { power: powerName(t, copiedSpec), cost: effCost })}
        </div>
      )}

      {showRulesDetail && (
        <div className="power-rules-detail">
          {rules}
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
            {focusCapWarning && <span className="focus-cap-warn">{t('game.focusFull')}</span>}
          </div>
        )}

      {availability && !isAvailable && disabledReason && (
        <div className="power-disabled-reason" title={disabledReason}>
          {disabledReason}
        </div>
      )}
    </Tag>
  );
};
