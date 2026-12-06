import React from 'react';
import { HUD_SPRITES } from '../../assets/pixelAssets';
import type { JourneyRewardOffer, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { rewardBranchSummary, rewardOfferText } from './journeyContent';
import { useI18n } from '../../i18n';
import {
  ArcaneAdvanceIcon,
  CrystalIcon,
  FragmentShardIcon,
  HeartIcon,
  RerollIcon,
  SparkIcon,
  UpgradeStarIcon,
} from '../ArcaneIcons';
import { ArtifactSigil } from '../ArtifactSigil';
import { PowerSigil } from '../PowerSigil';
import { VoucherShardsArt } from './ChamberScenography';

const CATEGORY_PILL: Record<string, string> = {
  information: 'cyan',
  protection: 'emerald',
  interference: 'purple',
  manipulation: 'gold',
};

function resolveRewardBadgeClass(
  offer: JourneyRewardOffer,
  powersMap: Record<string, PowerCatalogItem>,
): string {
  if (offer.axis === 'power' && typeof offer.payload.power_id === 'string') {
    const cat = powersMap[offer.payload.power_id]?.category;
    return (cat && CATEGORY_PILL[cat]) || 'gold';
  }
  if (offer.axis === 'upgrade') return 'cyan';
  if (offer.axis === 'artifact') return 'gold';
  if (offer.axis === 'fragments') return 'emerald';
  return 'gold';
}

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onClaim: (offerId: string, branchUpgradeId?: string) => void;
  onReroll: () => void;
  onSkip: () => void;
}

export const JourneyRewardScreen: React.FC<Props> = ({
  session,
  powersMap,
  busy,
  onClaim,
  onReroll,
  onSkip,
}) => {
  const { t } = useI18n();
  const reward = session.reward!;
  const summary = session.last_duel_summary;
  const isRelicChamber =
    session.current_node?.kind === 'relic' ||
    reward.source_node_id.includes('relic') ||
    !summary ||
    summary.node_id !== reward.source_node_id;

  const gridColsClass =
    reward.offers.length === 3
      ? 'vh-spoils-cols-3'
      : reward.offers.length <= 2
      ? 'vh-spoils-cols-2'
      : 'vh-spoils-cols-2x2';

  const renderVisual = (offer: JourneyRewardOffer) => {
    if (offer.axis === 'power' && typeof offer.payload.power_id === 'string') {
      return <PowerSigil powerId={offer.payload.power_id} size={48} />;
    }
    if (offer.axis === 'artifact' && typeof offer.payload.artifact_id === 'string') {
      return <ArtifactSigil artifactId={offer.payload.artifact_id} size={46} />;
    }
    if (offer.axis === 'upgrade') {
      if (offer.payload.upgrade_kind === 'power' && typeof offer.payload.power_id === 'string') {
        return <PowerSigil powerId={offer.payload.power_id} size={48} />;
      }
      return <UpgradeStarIcon size={34} />;
    }
    if (Number(offer.payload.heal_lives || 0) > 0) {
      return <HeartIcon size={36} filled />;
    }
    return <VoucherShardsArt size={56} />;
  };

  return (
    <div className="journey-stage-screen" data-testid="journey-reward-screen">
      <div className="sanctuary-chamber-shell reward-vault-shell vh-rewards-table vh-mat-wood anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        <header className="chamber-hero-header vh-rewards-crest-bar">
          <div className="reward-laurel-title">
            <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
            <div>
              <div className="journey-eyebrow">
                <SparkIcon size={14} />
                <span>
                  {isRelicChamber
                    ? t('journey.reward.relic')
                    : reward.is_recovery
                    ? t('journey.reward.recovery')
                    : t('journey.reward.duel')}
                </span>
              </div>
              <h1 className="journey-title">
                {isRelicChamber
                  ? t('journey.reward.choose')
                  : summary?.won
                  ? t('journey.reward.won', { name: t(`journey.enemy.${summary.enemy_id}.name`, {}, summary.enemy_name) })
                  : t('journey.reward.lost', { name: t(`journey.enemy.${summary?.enemy_id}.name`, {}, summary?.enemy_name || t('journey.reward.rival')) })}
              </h1>
              {!isRelicChamber && summary && (
                <div className="reward-payout-strip tabular-nums">
                  <span className="rps-chip">{t('journey.reward.score', { left: summary.scores[0], right: summary.scores[1] })}</span>
                  <span className="rps-chip gold">
                    <FragmentShardIcon size={12} /> {t('journey.shardsGain', { count: summary.payout.total_fragments })}
                  </span>
                  {summary.payout.amulet_bonus > 0 && (
                    <span className="rps-chip emerald">{t('journey.reward.amulet', { count: summary.payout.amulet_bonus })}</span>
                  )}
                  {summary.wager?.wager_id && (
                    <span className={`rps-chip ${summary.wager.won ? 'emerald' : 'crimson'}`}>
                      {t('journey.reward.contract', {
                        name: t(`content.wager.${summary.wager.wager_id}.name`, {}, summary.wager.name ?? ''),
                        count: t(summary.wager.won ? 'journey.shardsGain' : 'journey.shards', {
                          count: summary.wager.won ? summary.wager.payout_fragments : summary.wager.net_fragments,
                        }),
                      })}
                    </span>
                  )}
                </div>
              )}
            </div>
            <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
          </div>

          <div className="journey-header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || !reward.can_reroll}
              onClick={onReroll}
              data-testid="btn-reward-reroll"
            >
              <RerollIcon size={14} />
              <span>
                {reward.next_reroll_cost === null
                  ? t('journey.reward.exhausted', { used: reward.rerolls_used, total: reward.max_rerolls })
                  : reward.next_reroll_cost === 0
                  ? t('journey.reward.free', { remaining: reward.max_rerolls - reward.rerolls_used })
                  : t('journey.reward.refresh', { cost: t('journey.shards', { count: reward.next_reroll_cost }) })}
              </span>
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={onSkip}
              data-testid="btn-reward-skip"
            >
              <span>{t('journey.reward.skip', { gain: t('journey.shardsGain', { count: reward.skip_fragments }) })}</span>
              <ArcaneAdvanceIcon size={14} />
            </button>
          </div>
        </header>

        {/* Sculpted Spoils Table: 4 distinct physical object archetypes */}
        <div className={`vh-spoils-grid ${gridColsClass}`}>
          {reward.offers.map((offer, idx) => {
            const hasBranches = Boolean(offer.branches && offer.branches.length > 1);
            const title = rewardOfferText(t, offer, powersMap, 'title', session.catalogs);
            const claim = t('journey.reward.claim');
            const linkedPower = typeof offer.payload.power_id === 'string' ? powersMap[offer.payload.power_id] : null;
            const isParchmentVoucher = offer.axis === 'cache' || offer.axis === 'fragments';
            const isVelvetReliquary = offer.axis === 'artifact';

            const spoilMatClass = isVelvetReliquary
              ? 'vh-spoil-artifact vh-brass-clasp'
              : isParchmentVoucher
              ? 'vh-spoil-fragments vh-brass-clasp'
              : offer.axis === 'upgrade'
              ? 'vh-spoil-upgrade vh-brass-clasp'
              : `vh-spoil-power vh-brass-clasp cat-${linkedPower?.category ?? 'manipulation'}`;

            return (
              <article
                key={offer.offer_id}
                className={`vh-spoil-card axis-${offer.axis} ${spoilMatClass} anim-stagger-${idx + 1}`}
                data-testid={`reward-offer-${offer.axis}`}
              >
                <div className="rpc-body">
                  <div className={`vh-spoil-pedestal axis-${offer.axis}`}>
                    {renderVisual(offer)}
                  </div>
                  <div className="rpc-info">
                    <div className="rpc-badge-row">
                      <span className={`badge-pill ${resolveRewardBadgeClass(offer, powersMap)}`}>
                        {rewardOfferText(t, offer, powersMap, 'subtitle', session.catalogs)}
                      </span>
                      {linkedPower && offer.axis === 'power' && (
                        <span className="cost-crystal" title={t('journey.baseArcanaCost')}>
                          <CrystalIcon size={11} filled />
                          <span className="tabular-nums">{linkedPower.base_cost}</span>
                        </span>
                      )}
                    </div>
                    <h2 className="rpc-title">{title}</h2>
                    <p className="rpc-desc">{rewardOfferText(t, offer, powersMap, 'detail', session.catalogs)}</p>
                  </div>
                </div>

                {hasBranches && offer.branches ? (
                  <div className="journey-branch-buttons vh-forge-branches">
                    {offer.branches.map((br) => (
                      <button
                        key={br.upgrade_id}
                        type="button"
                        className="btn btn-arcane btn-sm vh-forge-branch-btn"
                        disabled={busy}
                        onClick={() => onClaim(offer.offer_id, br.upgrade_id)}
                        data-testid={`btn-claim-branch-${br.upgrade_id}`}
                      >
                        <strong>{t(`content.upgrade.${br.upgrade_id}.name`, {}, br.name)}</strong>
                        <span className="jbb-sub">{rewardBranchSummary(t, session.catalogs, offer.payload.power_id, br)}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary rpc-cta"
                    disabled={busy}
                    aria-label={t('journey.namedAction', { action: claim, item: title })}
                    onClick={() => onClaim(offer.offer_id)}
                    data-testid={`btn-claim-reward-${offer.axis}`}
                  >
                    <span>{claim}</span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
