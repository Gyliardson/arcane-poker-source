import React, { useEffect, useState } from 'react';
import { HUD_SPRITES } from '../assets/pixelAssets';
import { arcaneAudio } from '../audio/AudioEngine';
import { useI18n, type Translate } from '../i18n';
import { handName, powerCopy, powerName } from '../i18n/gameText';
import type { CardDTO, EnemyPublicDTO, HandEvalDTO, HandResultDTO, MatchViewDTO, PowerCatalogItem } from '../types/game';
import { formatHandEvalDisplay } from '../utils/stepEventFormatters';
import { AlertIcon, CardMiniIcon, ChevronsRightIcon, CrownIcon, CrystalIcon, InfoIcon } from './ArcaneIcons';
import { PlayingCard } from './PlayingCard';
import { PowerSigil } from './PowerSigil';

interface Props {
  match: MatchViewDTO;
  handResult: HandResultDTO;
  enemy: EnemyPublicDTO;
  winningCardIds: Set<number>;
  busy: boolean;
  onNextHand: (reservePower?: string) => void;
  powersMap: Record<string, PowerCatalogItem>;
  onContinueAfterMatch: () => void;
  continueMatchLabel?: string;
}

function renderCardChip(c: CardDTO, keyPrefix: string) {
  const isRed = c.suit === 'H' || c.suit === 'D';
  return (
    <span key={`${keyPrefix}-${c.code}`} className={`recipe-card-token ${isRed ? 'red' : ''}`}>
      {c.label}
    </span>
  );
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

  const usedPriv = handCards.filter((c) => usedPrivIds.has(c.id));
  const usedComm = communityCards.filter((c) => usedCommIds.has(c.id));
  return { usedPriv, usedComm, usedPrivIds, usedCommIds };
}

function formatComparison(result: HandResultDTO, t: Translate) {
  if (result.winner === -1) {
    return { tag: t('showdown.tie'), text: t('showdown.equalHands') };
  }
  const [winner, loser] = result.winner === 0 ? [result.p0_eval, result.p1_eval] : [result.p1_eval, result.p0_eval];
  if (winner.category !== loser.category) {
    return {
      tag: t('showdown.reason'),
      text: t('showdown.higherCategory', { winner: handName(t, winner), loser: handName(t, loser) }),
    };
  }

  // Describe the first difference in the evaluator's ordered tiebreakers.
  const index = winner.tiebreakers.findIndex((rank, idx) => loser.tiebreakers[idx] != null && rank !== loser.tiebreakers[idx]);
  if (index < 0) {
    return { tag: t('showdown.reason'), text: result.comparison_explanation || t('showdown.comparedRanks') };
  }
  const rankLabel = (evaluation: HandEvalDTO) => {
    const rank = evaluation.tiebreakers[index];
    return evaluation.best_five.find(card => card.rank === rank)?.rank_label ?? String(rank);
  };
  const params = { winner: rankLabel(winner), loser: rankLabel(loser) };
  let key = 'showdown.higherCard';
  if (index === 0) {
    if (winner.category === 1 || winner.category === 2) key = 'showdown.higherPair';
    if (winner.category === 3 || winner.category === 6) key = 'showdown.higherThree';
    if (winner.category === 7) key = 'showdown.higherFour';
    if (winner.category === 4) key = 'showdown.higherStraight';
    if (winner.category === 8) key = 'showdown.higherStraightFlush';
  } else if (index === 1 && (winner.category === 2 || winner.category === 6)) {
    key = 'showdown.higherSecondPair';
  }
  return { tag: t('showdown.tiebreaker'), text: t(key, params) };
}

export const ShowdownVerdictModal: React.FC<Props> = ({
  match,
  handResult,
  enemy,
  winningCardIds,
  busy,
  onNextHand,
  powersMap,
  onContinueAfterMatch,
  continueMatchLabel,
}) => {
  const { locale, t, formatNumber } = useI18n();
  const isExact23 = handResult.composition_mode === 'exact_2_plus_3';
  const p0Recipe = buildCompositionRecipe(handResult.p0_hand, handResult.community, handResult.p0_eval);
  const p1Recipe = buildCompositionRecipe(handResult.p1_hand, handResult.community, handResult.p1_eval);
  const [selectedReserve, setSelectedReserve] = useState<string | null>(match.grimoire?.confirmed_reserve ?? null);

  useEffect(() => {
    setSelectedReserve(match.grimoire?.confirmed_reserve ?? null);
  }, [handResult.hand_number, match.grimoire?.confirmed_reserve]);

  const grimoire = match.grimoire;
  const adaptableId = grimoire?.formation[3] ?? null;
  const reserveIds = grimoire ? grimoire.formation.slice(4) : [];
  const labelForPower = (id: string) => powersMap[id] ? powerName(t, powersMap[id]) : t('game.unknownPower');
  const fixedNames = grimoire ? new Intl.ListFormat(locale === 'en-XA' ? 'pt-BR' : locale).format(
    grimoire.formation.slice(0, 3).map(labelForPower),
  ) : '';
  const selectedReserveName = selectedReserve ? labelForPower(selectedReserve) : null;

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
  const comparison = formatComparison(handResult, t);

  return (
    <div className="modal-backdrop" data-testid="showdown-overlay">
      <div className={`modal-card showdown-modal ${outcomeTone} ${match.is_finished ? 'verdict-final' : 'verdict-hand'} anim-modal-enter`}>
        {/* Heraldic Tribunal Header */}
        <div className="showdown-tribunal-header">
          <img
            src={HUD_SPRITES.laurelLeft}
            width={16}
            height={32}
            alt=""
            aria-hidden="true"
            className="scoreboard-laurel"
          />
          <div className="showdown-title-block">
            <div className="showdown-crest-icon">
              {outcome ? (
                <CrownIcon size={22} />
              ) : match.is_finished && outcome === false ? (
                <AlertIcon size={22} />
              ) : (
                <CardMiniIcon size={22} />
              )}
            </div>
            <div className="showdown-kicker">{kickerText}</div>
            <h2 className="showdown-headline" data-testid="showdown-title">
              {headlineText}
            </h2>
          </div>
          <img
            src={HUD_SPRITES.laurelRight}
            width={16}
            height={32}
            alt=""
            aria-hidden="true"
            className="scoreboard-laurel"
          />
        </div>

        {/* Carved Match Score Strip */}
        <div className="showdown-score-ribbon tabular-nums">
          <span>{t('game.you')}</span>
          <strong className="showdown-score-val">{formatNumber(match.scores.me)}</strong>
          <span className="showdown-score-dash">&ndash;</span>
          <strong className="showdown-score-val">{formatNumber(match.scores.opponent)}</strong>
          <span>{enemy.name}</span>
        </div>

        {/* Structured Scannable Verdict Breakdown (Rule Seal + Side-by-Side Hands + Decisive Reason + On-Demand Detail) */}
        {match.is_finished && outcome === null && (
          <p className="showdown-explanation-callout">
            {t('showdown.matchTiedAtLimit', { count: match.hands_to_win_match ?? 0 })}
          </p>
        )}
        <div className="showdown-verdict-breakdown" data-testid="showdown-explanation">
          <div className="svb-top-row">
            <span className="svb-rule-seal">
              {isExact23 ? t('showdown.exactRule') : t('showdown.freeRule')}
            </span>

            <div className="svb-hands-compare">
              <div className={`svb-hand-chip me ${handResult.winner === 0 ? 'winner' : ''}`}>
                <span className="svb-who">{t('game.you')}</span>
                <strong className="svb-eval">{formatHandEvalDisplay(handResult.p0_eval, t)}</strong>
                {isExact23 && (
                  <span className="svb-mini-cards">
                    {p0Recipe.usedPriv.map((c) => renderCardChip(c, 'svb0'))}
                  </span>
                )}
              </div>

              <span className="svb-vs" aria-hidden="true">{t('showdown.versus')}</span>

              <div className={`svb-hand-chip opp ${handResult.winner === 1 ? 'winner' : ''}`}>
                <span className="svb-who">{enemy.name}</span>
                <strong className="svb-eval">{formatHandEvalDisplay(handResult.p1_eval, t)}</strong>
                {isExact23 && (
                  <span className="svb-mini-cards">
                    {p1Recipe.usedPriv.map((c) => renderCardChip(c, 'svb1'))}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="svb-reason-row">
            <span className={`svb-reason-tag ${handResult.winner === 0 ? 'me' : handResult.winner === 1 ? 'opp' : 'tie'}`}>
              <InfoIcon size={12} />
              <span>{comparison.tag}</span>
            </span>
            <span className="svb-reason-text">{comparison.text}</span>
            {isExact23 && (
              <details className="svb-rule-details">
                <summary>{t('showdown.rule')}</summary>
                <p>{t('showdown.exactRuleDetail')}</p>
              </details>
            )}
          </div>
        </div>

        {/* Dual Duelist Comparison Chambers */}
        <div className="showdown-versus-grid">
          {/* Player Side */}
          <div
            className={`showdown-side-box side-me ${
              handResult.winner === 0 ? 'winner' : handResult.winner === 1 ? 'runner-up' : 'tied'
            }`}
          >
            <div className="showdown-side-header">
              <span className="showdown-side-who me">{t('showdown.yourHand')}</span>
              <strong className="showdown-eval-name">{formatHandEvalDisplay(handResult.p0_eval, t)}</strong>
              {handResult.winner === 0 && <span className="badge-pill emerald">{t('showdown.winningHand')}</span>}
            </div>

            <div className="showdown-private-cards">
              {handResult.p0_hand.map((c) => {
                const inBest = p0Recipe.usedPrivIds.has(c.id);
                const isUnused23 = Boolean(handResult.p0_eval.unused_private_ids?.includes(c.id));
                return (
                  <PlayingCard
                    key={c.code}
                    card={c}
                    size="md"
                    unusedNote={isUnused23}
                    winningHighlight={handResult.winner === 0 && inBest}
                    subdued={!inBest}
                  />
                );
              })}
            </div>

            {isExact23 && (
              <div className="showdown-recipe-strip" aria-label={t('showdown.yourRecipe')}>
                <span className="recipe-group">
                  <span className="recipe-lbl">{t('showdown.privateRecipe')}</span>
                  {p0Recipe.usedPriv.map((c) => renderCardChip(c, 'p0p'))}
                </span>
                <span className="recipe-plus">+</span>
                <span className="recipe-group">
                  <span className="recipe-lbl">{t('showdown.boardRecipe')}</span>
                  {p0Recipe.usedComm.map((c) => renderCardChip(c, 'p0c'))}
                </span>
              </div>
            )}
          </div>

          {/* Opponent Side */}
          <div
            className={`showdown-side-box side-opp ${
              handResult.winner === 1 ? 'winner' : handResult.winner === 0 ? 'runner-up' : 'tied'
            }`}
          >
            <div className="showdown-side-header">
              <span className="showdown-side-who opp">{enemy.name}</span>
              <strong className="showdown-eval-name">{formatHandEvalDisplay(handResult.p1_eval, t)}</strong>
              {handResult.winner === 1 && <span className="badge-pill amber">{t('showdown.winningHand')}</span>}
            </div>

            <div className="showdown-private-cards">
              {handResult.p1_hand.map((c) => {
                const inBest = p1Recipe.usedPrivIds.has(c.id);
                const isUnused23 = Boolean(handResult.p1_eval.unused_private_ids?.includes(c.id));
                return (
                  <PlayingCard
                    key={c.code}
                    card={c}
                    size="md"
                    unusedNote={isUnused23}
                    winningHighlight={handResult.winner === 1 && inBest}
                    subdued={!inBest}
                  />
                );
              })}
            </div>

            {isExact23 && (
              <div className="showdown-recipe-strip" aria-label={t('showdown.rivalRecipe', { rival: enemy.name })}>
                <span className="recipe-group">
                  <span className="recipe-lbl">{t('showdown.privateRecipe')}</span>
                  {p1Recipe.usedPriv.map((c) => renderCardChip(c, 'p1p'))}
                </span>
                <span className="recipe-plus">+</span>
                <span className="recipe-group">
                  <span className="recipe-lbl">{t('showdown.boardRecipe')}</span>
                  {p1Recipe.usedComm.map((c) => renderCardChip(c, 'p1c'))}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Community Board Felt Arena Strip with Dual-Owner 2+3 Traceability */}
        <div className="showdown-board-block">
          <div className="showdown-board-caption">
            <span>{t('showdown.communityCards')}</span>
            {isExact23 && (
              <span className="showdown-legend">
                <span className="legend-dot me" /> {t('game.you')}
                <span className="legend-dot opp" /> {enemy.name}
                <span className="legend-dot both" /> {t('showdown.both')}
              </span>
            )}
          </div>
          <div className="showdown-board-strip">
            {handResult.community.map((c) => {
              const usedByMe = p0Recipe.usedCommIds.has(c.id);
              const usedByOpp = p1Recipe.usedCommIds.has(c.id);
              const ownerTag: 'me' | 'opp' | 'both' | null =
                usedByMe && usedByOpp ? 'both' : usedByMe ? 'me' : usedByOpp ? 'opp' : null;
              const isWinCard = winningCardIds.has(c.id);
              return (
                <PlayingCard
                  key={c.code}
                  card={c}
                  size="sm"
                  winningHighlight={isWinCard}
                  subdued={!usedByMe && !usedByOpp}
                  showdownOwnerTag={isExact23 ? ownerTag : null}
                />
              );
            })}
          </div>
        </div>

        {/* User-Controlled Continuation & Always-Visible Grimoire Adaptation */}
        {grimoire && !match.is_finished && adaptableId && (
          <section
            className="pixel-panel-inset grimoire-adaptation-panel"
            data-testid="grimoire-adaptation-panel"
            aria-label={t('showdown.grimoireAdaptation')}
          >
            <div className="grimoire-adapt-header">
              <div className="grimoire-adapt-title-wrap">
                <strong className="grimoire-adapt-title">{t('showdown.adaptForNextHand')}</strong>
                <span className="grimoire-adapt-fixed" title={t('showdown.fixedSpells', { spells: fixedNames })}>
                  {t('showdown.fixedSpells', { spells: fixedNames })}
                </span>
              </div>
              <span className={`badge-pill ${grimoire.confirmed ? 'emerald' : grimoire.can_swap ? 'amber' : ''}`}>
                {grimoire.confirmed
                  ? t('showdown.lineupConfirmed')
                  : grimoire.can_swap
                  ? t('showdown.swapOptional')
                  : t('showdown.swapFromHand', { hand: grimoire.next_swap_hand })}
              </span>
            </div>

            <div className="grimoire-adapt-options" role="radiogroup" aria-label={t('showdown.chooseAdaptable')}>
              {(() => {
                const adaptSpec = powersMap[adaptableId];
                const isKeepSelected = selectedReserve === null;
                return (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isKeepSelected}
                    className={`grimoire-adapt-card keep ${isKeepSelected ? 'selected' : ''}`}
                    disabled={busy || grimoire.confirmed}
                    onClick={() => {
                      arcaneAudio.play('ui_select', { volume: 0.65 });
                      setSelectedReserve(null);
                    }}
                    data-testid="adapt-keep-current"
                  >
                    <PowerSigil powerId={adaptableId} size={32} />
                    <div className="grimoire-adapt-card-info">
                      <span className="grimoire-adapt-role">{t('showdown.keepAdaptable')}</span>
                      <strong className="grimoire-adapt-name">{labelForPower(adaptableId)}</strong>
                    </div>
                    {adaptSpec && (
                      <span className="cost-crystal" title={t('showdown.baseArcanaCost')}>
                        <CrystalIcon size={12} filled />
                        <span className="tabular-nums">{adaptSpec.base_cost}</span>
                      </span>
                    )}
                  </button>
                );
              })()}

              {reserveIds.map((id, idx) => {
                const resSpec = powersMap[id];
                const isSelected = selectedReserve === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`grimoire-adapt-card reserve ${isSelected ? 'selected' : ''}`}
                    disabled={busy || !grimoire.can_swap}
                    onClick={() => {
                      arcaneAudio.play(isSelected ? 'ui_cancel' : 'grimoire_swap', { volume: 0.78 });
                      setSelectedReserve((prev) => (prev === id ? null : id));
                    }}
                    data-testid={`adapt-reserve-${id}`}
                    title={resSpec && powerCopy(t, resSpec, 'summary')}
                  >
                    <PowerSigil powerId={id} size={32} />
                    <div className="grimoire-adapt-card-info">
                      <span className="grimoire-adapt-role">{t('showdown.reserve', { number: idx + 1 })}</span>
                      <strong className="grimoire-adapt-name">{labelForPower(id)}</strong>
                    </div>
                    {resSpec && (
                      <span className="cost-crystal" title={t('showdown.baseArcanaCost')}>
                        <CrystalIcon size={12} filled />
                        <span className="tabular-nums">{resSpec.base_cost}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}
        <div className="showdown-footer-cta">
          {match.is_finished ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play('ui_select', { volume: 0.78 });
                onContinueAfterMatch();
              }}
              data-testid="btn-continue-after-match"
            >
              <span>
                {continueMatchLabel
                  ? continueMatchLabel
                  : match.winner_is_me
                  ? enemy.is_boss
                    ? t('showdown.finishJourney')
                    : t('showdown.claimReward')
                  : t('showdown.continueJourney')}
              </span>
              <ChevronsRightIcon size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play(selectedReserve ? 'grimoire_swap' : 'ui_select', { volume: 0.78 });
                onNextHand((grimoire ? selectedReserve : undefined) ?? undefined);
              }}
              data-testid="btn-next-hand"
            >
              <span>{selectedReserveName ? t('showdown.swapAndNextHand', { spell: selectedReserveName }) : t('showdown.nextHand')}</span>
              <ChevronsRightIcon size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
