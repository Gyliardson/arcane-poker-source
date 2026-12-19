import { ModalOverlay } from './ModalOverlay';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { HUD_SPRITES } from '../assets/pixelAssets';
import { arcaneAudio } from '../audio/AudioEngine';
import { useI18n, type Translate } from '../i18n';
import { handName, powerCopy, powerName } from '../i18n/gameText';
import type { CardDTO, EnemyPublicDTO, HandEvalDTO, HandResultDTO, MatchViewDTO, PowerCatalogItem } from '../types/game';
import { formatHandEvalDisplay } from '../utils/stepEventFormatters';
import { AlertIcon, CardMiniIcon, ChevronsRightIcon, CrownIcon, CrystalIcon, InfoIcon, SparkIcon } from './ArcaneIcons';
import { PlayingCard } from './PlayingCard';
import { PowerSigil } from './PowerSigil';
import './showdownTableMirror.css';

interface Props {
  fallbackFocus: React.RefObject<HTMLElement | null>;
  match: MatchViewDTO;
  handResult: HandResultDTO;
  enemy: EnemyPublicDTO;
  winningCardIds: Set<number>;
  busy: boolean;
  onNextHand: (reservePower?: string) => void;
  powersMap: Record<string, PowerCatalogItem>;
  onContinueAfterMatch: () => void;
  continueMatchLabel?: string;
  actionError?: string | null;
  onReviewTable?: () => void;
  guideOptions?: React.ReactNode;
  guideExplanation?: string;
}

function buildCompositionRecipe(
  handCards: CardDTO[],
  communityCards: CardDTO[],
  evalObj: HandEvalDTO,
) {
  const bestIds = new Set(evalObj.best_five.map((c) => c.id));
  const usedPrivIds = evalObj.used_private_ids
    ? new Set(evalObj.used_private_ids)
    : new Set(handCards.filter((c) => bestIds.has(c.id)).map((c) => c.id));
  const usedCommIds = evalObj.used_community_ids
    ? new Set(evalObj.used_community_ids)
    : new Set(communityCards.filter((c) => bestIds.has(c.id)).map((c) => c.id));

  return { usedPrivIds, usedCommIds };
}

function formatComparison(result: HandResultDTO, t: Translate) {
  const proof = result.comparison_detail;
  if (result.winner === -1) return { tag: t('showdown.tie'), text: t('showdown.equalHands') };
  if (proof?.kind === 'category') {
    const [winner, loser] = result.winner === 0 ? [result.p0_eval, result.p1_eval] : [result.p1_eval, result.p0_eval];
    return { tag: t('showdown.reason'), text: t('showdown.higherCategory', { winner: handName(t, winner), loser: handName(t, loser) }) };
  }
  if (proof?.kind === 'rank') {
    return {
      tag: t('showdown.tiebreaker'),
      text: t('showdown.' + proof.metric, { winner: proof.winning_rank, loser: proof.losing_rank }, t('showdown.comparedRanks')),
    };
  }
  return { tag: t('showdown.reason'), text: t('showdown.comparedRanks') };
}

function getShowdownHeaderData(match: MatchViewDTO, handResult: HandResultDTO, enemy: EnemyPublicDTO, t: Translate) {
  const outcome = match.is_finished
    ? match.winner_is_me
    : handResult.winner === -1 ? null : handResult.winner === 0;
  const outcomeTone = outcome === null ? 'tone-tie' : outcome ? 'tone-victory' : 'tone-defeat';
  const kickerText = match.is_finished
    ? t('showdown.endOfDuel')
    : t('showdown.handNumber', { hand: handResult.hand_number + 1 });
  const headlineText = match.is_finished
    ? outcome === null
      ? t('showdown.duelTied')
      : outcome ? t('showdown.duelWon') : t('showdown.duelLost')
    : handResult.winner === 0
    ? t('showdown.handWon')
    : handResult.winner === 1
    ? t('showdown.rivalWonHand', { rival: enemy.name })
    : t('showdown.handTied');
  return { outcome, outcomeTone, kickerText, headlineText };
}

const Rule23ParchmentCard: React.FC<{ id: string; visible: boolean }> = ({ id, visible }) => {
  const { t } = useI18n();
  return (
    <div className="sp-rule-parchment vh-mat-parchment" role="note" hidden={!visible}>
      <div className="sp-rule-formula" aria-hidden="true">
        <span className="sp-rule-slot priv">1</span>
        <span className="sp-rule-slot priv">2</span>
        <span className="sp-rule-slot out">&times;</span>
        <span className="sp-rule-op">+</span>
        <span className="sp-rule-slot board">1</span>
        <span className="sp-rule-slot board">2</span>
        <span className="sp-rule-slot board">3</span>
        <span className="sp-rule-op">=</span>
        <span className="sp-rule-sum">5</span>
      </div>
      <div className="sp-rule-copy">
        <strong className="sp-rule-title">
          <InfoIcon size={12} />
          <span>{t('showdown.exactRule')}</span>
        </strong>
        <p id={id}>{t('showdown.exactRuleDetail')}</p>
      </div>
    </div>
  );
};

const AdaptationOptionCards: React.FC<{
  match: MatchViewDTO;
  powersMap: Record<string, PowerCatalogItem>;
  selectedReserve: string | null;
  onSelectReserve: (id: string | null) => void;
  busy: boolean;
}> = ({ match, powersMap, selectedReserve, onSelectReserve, busy }) => {
  const { t } = useI18n();
  const grimoire = match.grimoire;
  if (!grimoire) return null;
  const adaptableId = grimoire.formation[3];
  const reserveIds = grimoire.formation.slice(4);
  if (!adaptableId) return null;

  const labelForPower = (id: string) => (powersMap[id] ? powerName(t, powersMap[id]) : t('game.unknownPower'));
  const adaptSpec = powersMap[adaptableId];
  const isKeepSelected = selectedReserve === null;

  return (
    <div
      className="sp-adapt-options layout-stack"
      role="radiogroup"
      aria-label={t('showdown.chooseAdaptable')}
      onKeyDown={event => {
        const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
        if (!backward && event.key !== 'ArrowRight' && event.key !== 'ArrowDown') return;
        const choices = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:enabled')];
        if (!choices.length) return;
        event.preventDefault();
        const next = choices[(choices.indexOf(event.target as HTMLButtonElement) + choices.length + (backward ? -1 : 1)) % choices.length];
        next.focus();
        next.click();
      }}
    >
      <button
        type="button"
        role="radio"
        aria-checked={isKeepSelected}
        tabIndex={isKeepSelected ? 0 : -1}
        className={`sp-adapt-card keep ${isKeepSelected ? 'selected' : ''}`}
        disabled={busy || grimoire.confirmed}
        onClick={() => onSelectReserve(null)}
        data-testid="adapt-keep-current"
      >
        <span className="sp-adapt-sigil-well">
          <PowerSigil powerId={adaptableId} size={32} />
        </span>
        <span className="sp-adapt-info">
          <span className="sp-adapt-role">{t('showdown.keepAdaptable')}</span>
          <strong className="sp-adapt-name">{labelForPower(adaptableId)}</strong>
          {adaptSpec && <span className="sp-adapt-summary">{powerCopy(t, adaptSpec, 'summary')}</span>}
        </span>
        {adaptSpec && (
          <span className="cost-crystal" title={t('showdown.baseArcanaCost')}>
            <CrystalIcon size={11} filled />
            <span className="tabular-nums">{adaptSpec.base_cost}</span>
          </span>
        )}
      </button>

      {reserveIds.map((id, idx) => {
        const resSpec = powersMap[id];
        const isSelected = selectedReserve === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected ? 0 : -1}
            className={`sp-adapt-card reserve ${isSelected ? 'selected' : ''}`}
            disabled={busy || grimoire.confirmed || !grimoire.can_swap}
            onClick={() => onSelectReserve(isSelected ? null : id)}
            data-testid={`adapt-reserve-${id}`}
          >
            <span className="sp-adapt-sigil-well">
              <PowerSigil powerId={id} size={32} />
            </span>
            <span className="sp-adapt-info">
              <span className="sp-adapt-role">{t('showdown.reserve', { number: idx + 1 })}</span>
              <strong className="sp-adapt-name">{labelForPower(id)}</strong>
              {resSpec && <span className="sp-adapt-summary">{powerCopy(t, resSpec, 'summary')}</span>}
            </span>
            {resSpec && (
              <span className="cost-crystal" title={t('showdown.baseArcanaCost')}>
                <CrystalIcon size={11} filled />
                <span className="tabular-nums">{resSpec.base_cost}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export const ShowdownVerdictModal: React.FC<Props> = ({
  fallbackFocus,
  match,
  handResult,
  enemy,
  winningCardIds,
  busy,
  onNextHand,
  powersMap,
  onContinueAfterMatch,
  continueMatchLabel,
  actionError,
  onReviewTable,
  guideOptions,
  guideExplanation,
}) => {
  const { t, formatNumber } = useI18n();
  const [focusMode, setFocusMode] = useState<'both' | 'me' | 'opp'>('both');
  const [hoverSeat, setHoverSeat] = useState<0 | 1 | null>(null);
  const ruleId = useId();
  const titleId = useId();
  const ruleTrigger = useRef<HTMLButtonElement>(null);
  const [ruleExpanded, setRuleExpanded] = useState(false);
  const [selectedReserve, setSelectedReserve] = useState<string | null>(match.grimoire?.confirmed_reserve ?? null);

  useLayoutEffect(() => {
    if (!ruleExpanded) return;
    document.getElementById(ruleId)?.closest('.sp-rule-parchment')?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    });
  }, [ruleExpanded, ruleId]);

  useEffect(() => {
    setSelectedReserve(match.grimoire?.confirmed_reserve ?? null);
  }, [handResult.hand_number, match.grimoire?.confirmed_reserve]);
  const isExact23 = handResult.composition_mode === 'exact_2_plus_3';
  const p0Recipe = buildCompositionRecipe(handResult.p0_hand, handResult.community, handResult.p0_eval);
  const p1Recipe = buildCompositionRecipe(handResult.p1_hand, handResult.community, handResult.p1_eval);
  const comparison = formatComparison(handResult, t);
  const { outcome, outcomeTone, kickerText, headlineText } = getShowdownHeaderData(match, handResult, enemy, t);

  const grimoire = match.grimoire;
  const showAdaptation = grimoire && !match.is_finished && Boolean(grimoire.formation[3]);
  const fixedIds = grimoire ? grimoire.formation.slice(0, 3) : [];
  const labelForPower = (id: string) => (powersMap[id] ? powerName(t, powersMap[id]) : t('game.unknownPower'));
  const reserve = selectedReserve && (grimoire?.confirmed_reserve === selectedReserve
    || (grimoire?.can_swap && grimoire.formation.slice(4).includes(selectedReserve))) ? selectedReserve : null;
  const selectedReserveName = reserve ? labelForPower(reserve) : null;
  const continueLabel = continueMatchLabel ?? (match.winner_is_me
    ? enemy.is_boss ? t('showdown.finishJourney') : t('showdown.claimReward')
    : t('showdown.continueJourney'));

  const detail = handResult.comparison_detail;
  const decisiveWinIds = new Set(detail?.kind === 'rank' ? detail.winning_cards : []);
  const decisiveLoseIds = new Set(detail?.kind === 'rank' ? detail.losing_cards : []);

  const activeFocus: 'both' | 'me' | 'opp' = hoverSeat === 0 ? 'me' : hoverSeat === 1 ? 'opp' : focusMode;

  const isBoardLit = (cardId: number) => {
    if (activeFocus === 'me') return p0Recipe.usedCommIds.has(cardId);
    if (activeFocus === 'opp') return p1Recipe.usedCommIds.has(cardId);
    return p0Recipe.usedCommIds.has(cardId) || p1Recipe.usedCommIds.has(cardId);
  };

  return (
    <ModalOverlay
      aria-labelledby={titleId}
      fallbackFocus={fallbackFocus}
      className="showdown-backdrop"
      data-testid="showdown-overlay"
      onKeyDown={event => {
        if (event.key !== 'Escape' || !ruleExpanded) return;
        event.preventDefault();
        setRuleExpanded(false);
        ruleTrigger.current?.focus();
      }}
    >
      <div
        className={`sp-modal sp-proposal-c ${outcomeTone} vh-brass-clasp anim-modal-enter`}
        data-testid="showdown-table-mirror"
      >
        <div className="sp-c-grid">
          {/* Left: Spatial Table-Mirror Felt Arena (Rival ↑ · Community ↔ · You ↓) */}
          <section className="sp-c-arena vh-mat-felt" aria-label={t('showdown.communityCards')}>
            {/* Interactive 5-Card Spotlight Filter Ribbon */}
            <div className="sp-c-arena-topbar">
              <span className="sp-kicker">{kickerText}</span>
              <div className="sp-c-focus-tabs" role="group" aria-label={t('showdown.communityCards')}>
                <button
                  type="button"
                  className={`sp-focus-tab ${focusMode === 'both' ? 'active' : ''}`}
                  aria-pressed={focusMode === 'both'}
                  onClick={() => setFocusMode('both')}
                >
                  {t('showdown.both')}
                </button>
                <button
                  type="button"
                  className={`sp-focus-tab me ${focusMode === 'me' ? 'active' : ''}`}
                  aria-pressed={focusMode === 'me'}
                  onClick={() => setFocusMode('me')}
                >
                  {t('game.you')}{isExact23 && ' (2+3)'}
                </button>
                <button
                  type="button"
                  className={`sp-focus-tab opp ${focusMode === 'opp' ? 'active' : ''}`}
                  aria-pressed={focusMode === 'opp'}
                  onClick={() => setFocusMode('opp')}
                >
                  {enemy.name}{isExact23 && ' (2+3)'}
                </button>
              </div>
            </div>

            {/* TOP: Rival Private Hand (exact Duel Table orientation) */}
            <div
              className={`sp-c-seat-lane opp ${handResult.winner === 1 ? 'winner' : ''} ${activeFocus === 'me' ? 'lane-dim' : ''}`}
              onMouseEnter={() => setHoverSeat(1)}
              onMouseLeave={() => setHoverSeat(null)}
            >
              <div className="sp-c-seat-plaque">
                <div className="sp-chamber-id">
                  <span className="sp-owner-pill opp">{enemy.name}</span>
                  {handResult.winner === 1 && <span className="badge-pill amber">{t('showdown.winningHand')}</span>}
                </div>
                <strong className="sp-eval-title">{formatHandEvalDisplay(handResult.p1_eval, t)}</strong>
                {isExact23 && <span className="sp-c-formula-tag">{t('showdown.privateRecipe')} + {t('showdown.boardRecipe')}</span>}
              </div>

              <div className="sp-cards-row">
                {handResult.p1_hand.map(c => {
                  const inBest = p1Recipe.usedPrivIds.has(c.id);
                  const isUnused = Boolean(handResult.p1_eval.unused_private_ids?.includes(c.id));
                  const isDecisive = decisiveWinIds.has(c.id) || decisiveLoseIds.has(c.id);
                  return (
                    <div
                      key={c.code}
                      className={`sp-card-wrap ${isDecisive ? 'is-decisive' : ''}`}
                      data-decisive={isDecisive || undefined}
                      data-card-id={c.id}
                      data-used={inBest || undefined}
                    >
                      <PlayingCard
                        card={c}
                        size="sm"
                        unusedNote={isUnused}
                        winningHighlight={handResult.winner === 1 && inBest}
                        subdued={!inBest || activeFocus === 'me'}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* MIDDLE: Central Shared Community Board with Up/Down Ownership Pointers */}
            <div className="sp-c-board-axis">
              <div className="sp-board-strip-head">
                <span className="sp-board-label">{t('showdown.communityCards')}</span>
                {isExact23 && (
                  <span className="sp-legend-row">
                    <span className="sp-leg-item"><i className="legend-dot opp" />{enemy.name}</span>
                    <span className="sp-leg-item"><i className="legend-dot both" />{t('showdown.both')}</span>
                    <span className="sp-leg-item"><i className="legend-dot me" />{t('game.you')}</span>
                  </span>
                )}
              </div>
              <div className="sp-c-board-cards" data-testid="showdown-community">
                {handResult.community.map(c => {
                  const usedByMe = p0Recipe.usedCommIds.has(c.id);
                  const usedByOpp = p1Recipe.usedCommIds.has(c.id);
                  const lit = isBoardLit(c.id);
                  const isDecisive = decisiveWinIds.has(c.id) || decisiveLoseIds.has(c.id);
                  const showOppPin = usedByOpp && activeFocus !== 'me';
                  const showMePin = usedByMe && activeFocus !== 'opp';
                  return (
                    <div
                      key={c.code}
                      className={`sp-c-board-slot ${lit ? 'lit' : 'dim'} ${isDecisive ? 'is-decisive' : ''}`}
                      data-decisive={isDecisive || undefined}
                      data-card-id={c.id}
                      data-used-by-me={usedByMe || undefined}
                      data-used-by-rival={usedByOpp || undefined}
                    >
                      <span className={`sp-c-pin top ${showOppPin ? 'active' : ''}`} aria-hidden="true" />
                      <PlayingCard
                        card={c}
                        size="sm"
                        winningHighlight={winningCardIds.has(c.id) && lit}
                        subdued={!lit}
                      />
                      <span className={`sp-c-pin bottom ${showMePin ? 'active' : ''}`} aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* BOTTOM: Your Private Hand (exact Duel Table orientation) */}
            <div
              className={`sp-c-seat-lane me ${handResult.winner === 0 ? 'winner' : ''} ${activeFocus === 'opp' ? 'lane-dim' : ''}`}
              onMouseEnter={() => setHoverSeat(0)}
              onMouseLeave={() => setHoverSeat(null)}
            >
              <div className="sp-c-seat-plaque">
                <div className="sp-chamber-id">
                  <span className="sp-owner-pill me">{t('showdown.yourHand')}</span>
                  {handResult.winner === 0 && <span className="badge-pill emerald">{t('showdown.winningHand')}</span>}
                </div>
                <strong className="sp-eval-title">{formatHandEvalDisplay(handResult.p0_eval, t)}</strong>
                {isExact23 && <span className="sp-c-formula-tag">{t('showdown.privateRecipe')} + {t('showdown.boardRecipe')}</span>}
              </div>

              <div className="sp-cards-row">
                {handResult.p0_hand.map(c => {
                  const inBest = p0Recipe.usedPrivIds.has(c.id);
                  const isUnused = Boolean(handResult.p0_eval.unused_private_ids?.includes(c.id));
                  const isDecisive = decisiveWinIds.has(c.id) || decisiveLoseIds.has(c.id);
                  return (
                    <div
                      key={c.code}
                      className={`sp-card-wrap ${isDecisive ? 'is-decisive' : ''}`}
                      data-decisive={isDecisive || undefined}
                      data-card-id={c.id}
                      data-used={inBest || undefined}
                    >
                      <PlayingCard
                        card={c}
                        size="sm"
                        unusedNote={isUnused}
                        winningHighlight={handResult.winner === 0 && inBest}
                        subdued={!inBest || activeFocus === 'opp'}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right: Tribunal Verdict Scroll + Grimoire Tactical Preparation + Primary CTA */}
          <aside className="sp-c-folio vh-mat-wood">
            {/* Illuminated Parchment Tribunal Verdict Scroll */}
            <div className={`sp-c-verdict-scroll vh-mat-parchment ${outcomeTone}`}>
              <div className="sp-c-verdict-top">
                <img src={HUD_SPRITES.laurelLeft} width={14} height={28} alt="" aria-hidden="true" className="pixel-art" />
                <div className="sp-c-verdict-icon">
                  {outcome ? <CrownIcon size={18} /> : match.is_finished && outcome === false ? <AlertIcon size={18} /> : <CardMiniIcon size={18} />}
                </div>
                <img src={HUD_SPRITES.laurelRight} width={14} height={28} alt="" aria-hidden="true" className="pixel-art" />
              </div>
              <h2 id={titleId} tabIndex={-1} data-dialog-focus className="sp-c-headline" data-testid="showdown-title">{headlineText}</h2>
              <div className="sp-c-score-row tabular-nums" data-testid="showdown-score">
                <span>{t('game.you')}</span>
                <strong>{formatNumber(match.scores.me)} &ndash; {formatNumber(match.scores.opponent)}</strong>
                <span>{enemy.name}</span>
              </div>

              <div className="sp-c-reason-plate" data-testid="showdown-explanation" data-comparison-kind={detail?.kind}>
                <span className="sp-c-reason-k">
                  <InfoIcon size={12} />
                  <span>{comparison.tag}</span>
                </span>
                <p className="sp-c-reason-v" data-testid="showdown-decisive-factor">{comparison.text}</p>
                {isExact23 && (
                  <button
                    type="button"
                    className={`sp-rule-btn sp-c-rule-toggle ${ruleExpanded ? 'active' : ''}`}
                    aria-expanded={ruleExpanded}
                    aria-controls={ruleId}
                    ref={ruleTrigger}
                    onClick={() => setRuleExpanded(expanded => !expanded)}
                  >
                    {t('showdown.exactRule')}
                  </button>
                )}
              </div>
              {match.is_finished && outcome === null && (
                <p className="sp-c-reason-v">{t('showdown.matchTiedAtLimit', { count: match.hands_to_win_match ?? 0 })}</p>
              )}
              {isExact23 && <Rule23ParchmentCard id={ruleId} visible={ruleExpanded} />}
            </div>

            {/* Grimoire Adaptation Section */}
            {showAdaptation && (
              <section className="sp-c-adapt-block" data-testid="grimoire-adaptation-panel" aria-label={t('showdown.grimoireAdaptation')}>
                <div className="sp-adapt-wing-head compact">
                  <div className="sp-adapt-eyebrow">
                    <SparkIcon size={12} />
                    <span>{t('showdown.adaptForNextHand')}</span>
                  </div>
                  <span className={`badge-pill ${grimoire.confirmed ? 'emerald' : grimoire.can_swap ? 'amber' : ''}`}>
                    {grimoire.confirmed ? t('showdown.lineupConfirmed')
                      : grimoire.can_swap ? t('showdown.swapOptional')
                      : t('showdown.swapFromHand', { hand: grimoire.next_swap_hand })}
                  </span>
                </div>
                <div className="sp-fixed-strip">
                  {fixedIds.map(id => (
                    <span key={id} className="sp-fixed-chip" title={labelForPower(id)}>
                      <PowerSigil powerId={id} size={16} />
                      <span>{labelForPower(id)}</span>
                    </span>
                  ))}
                </div>
                <AdaptationOptionCards
                  match={match}
                  powersMap={powersMap}
                  selectedReserve={reserve}
                  onSelectReserve={id => {
                    arcaneAudio.play(
                      id ? 'grimoire_swap' : selectedReserve ? 'ui_cancel' : 'ui_select',
                      { volume: id || selectedReserve ? 0.78 : 0.65 },
                    );
                    setSelectedReserve(id);
                  }}
                  busy={busy}
                />
              </section>
            )}

            {guideExplanation && (
              <aside className="duel-verdict-instruction" data-testid="duel-verdict-instruction">
                <span className="duel-verdict-note-eyebrow">
                  <SparkIcon size={12} />
                  <span>{t('onboarding.verdictNoteTag')}</span>
                </span>
                <p>{guideExplanation}</p>
              </aside>
            )}
            {actionError && <p role="alert" className="decision-error">{actionError}</p>}
            <footer className={`sp-wing-cta${guideOptions ? ' has-guide-options' : ''}`}>
              {guideOptions}
              {onReviewTable && (
                <button type="button" className="btn btn-secondary showdown-review" disabled={busy}
                  onClick={onReviewTable} data-testid="btn-review-finished-table">
                  {t('grimoire.backToTable')}
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-lg sp-primary-cta"
                disabled={busy}
                data-testid={match.is_finished ? 'btn-continue-after-match' : 'btn-next-hand'}
                onClick={() => {
                  arcaneAudio.play(!match.is_finished && reserve ? 'grimoire_swap' : 'ui_select', { volume: 0.78 });
                  if (match.is_finished) onContinueAfterMatch();
                  else onNextHand(reserve ?? undefined);
                }}
              >
                <span>
                  {match.is_finished ? continueLabel
                    : selectedReserveName ? t('showdown.swapAndNextHand', { spell: selectedReserveName })
                    : t('showdown.nextHand')}
                </span>
                <ChevronsRightIcon size={16} />
              </button>
            </footer>
          </aside>
        </div>
      </div>
    </ModalOverlay>
  );
};
