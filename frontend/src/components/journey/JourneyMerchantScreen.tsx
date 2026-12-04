import React from 'react';
import type { JourneyArtifactSpec, JourneyMerchantOffer, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { merchantOfferText } from './journeyContent';
import { useI18n } from '../../i18n';
import {
  ChevronsRightIcon,
  FragmentShardIcon,
  HeartIcon,
  MerchantScaleIcon,
  RerollIcon,
  UpgradeStarIcon,
} from '../ArcaneIcons';
import { ArtifactSigil } from '../ArtifactSigil';
import { PowerSigil } from '../PowerSigil';

const CATEGORY_PILL: Record<string, string> = {
  information: 'cyan',
  protection: 'emerald',
  interference: 'purple',
  manipulation: 'gold',
};

function resolveOfferBadgeClass(
  offer: JourneyMerchantOffer,
  powersMap: Record<string, PowerCatalogItem>,
): string {
  if (offer.kind === 'power') {
    const cat = powersMap[String(offer.payload.power_id)]?.category;
    return (cat && CATEGORY_PILL[cat]) || 'gold';
  }
  if (offer.kind === 'power_upgrade') return 'cyan';
  if (offer.kind === 'artifact') return 'gold';
  if (offer.target_id === 'heal_life') return 'emerald';
  return 'amber';
}

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  artifactsMap: Record<string, JourneyArtifactSpec>;
  busy: boolean;
  onBuy: (offerId: string) => void;
  onReroll: () => void;
  onSellPower: (powerId: string) => void;
  onSellArtifact: (artifactId: string) => void;
  onLeave: () => void;
}

export const JourneyMerchantScreen: React.FC<Props> = ({
  session,
  powersMap,
  artifactsMap,
  busy,
  onBuy,
  onReroll,
  onSellPower,
  onSellArtifact,
  onLeave,
}) => {
  const { t, formatNumber } = useI18n();
  const merchant = session.merchant!;
  const build = session.build!;
  const canSellPowers = build.power_collection.length > 6;

  return (
    <div className="journey-stage-screen" data-testid="journey-merchant-screen">
      <div className="sanctuary-chamber-shell merchant-bazaar-shell anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        <header className="chamber-hero-header merchant-counter-head">
          <div className="merchant-brand-group">
            <div className="merchant-scale-emblem" aria-hidden="true">
              <MerchantScaleIcon size={28} />
            </div>
            <div>
              <div className="journey-eyebrow">
                <span>{t('journey.merchant.eyebrow')}</span>
              </div>
              <h1 className="journey-title">{t('journey.merchant.title')}</h1>
              <div className="merchant-purse-strip tabular-nums">
                <span className="merchant-purse-pill">
                  <FragmentShardIcon size={14} />
                  <span>{t('journey.merchant.balance')}</span>
                  <strong>{t('journey.shards', { count: build.fragments })}</strong>
                </span>
                {merchant.discount_pct > 0 && (
                  <span className="badge-pill emerald">{t('journey.merchant.discount', { discount: formatNumber(merchant.discount_pct / 100, { style: 'percent' }), artifact: t('content.artifact.amuleto_do_mercador.name', {}, t('journey.merchant.amulet')) })}</span>
                )}
              </div>
            </div>
          </div>

          <div className="journey-header-actions">
            {merchant.reroll_unavailable_reason ? (
              <p className="merchant-reroll-note" role="status">{t('journey.merchant.sameStock')}</p>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || !merchant.can_reroll}
                onClick={onReroll}
                data-testid="btn-merchant-reroll"
              >
                <RerollIcon size={14} />
                <span>
                  {merchant.next_reroll_cost === null
                    ? t('journey.merchant.exhausted', { used: merchant.rerolls_used, total: merchant.max_rerolls })
                    : merchant.next_reroll_cost === 0
                    ? t('journey.merchant.free', { remaining: merchant.max_rerolls - merchant.rerolls_used, total: merchant.max_rerolls })
                    : t('journey.merchant.refresh', { cost: t('journey.shards', { count: merchant.next_reroll_cost }) })}
                </span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={onLeave}
              data-testid="btn-merchant-leave"
            >
              <span>{t('journey.merchant.leave')}</span>
              <ChevronsRightIcon size={15} />
            </button>
          </div>
        </header>

        <div className="journey-merchant-grid merchant-cases-grid">
          {merchant.offers.map((offer, idx) => {
            const affordable = build.fragments >= offer.price;
            const collectionBlocked = offer.kind === 'power' && build.power_collection.length >= build.collection_max_size;
            const name = merchantOfferText(t, offer, powersMap, 'name', session.catalogs);
            const action = t(offer.purchased ? 'journey.merchant.bought' : collectionBlocked ? 'journey.merchant.collectionFull' : affordable ? 'journey.merchant.buy' : 'journey.merchant.noFunds');
            return (
              <div
                key={offer.offer_id}
                className={`merchant-display-case journey-shop-card kind-${offer.kind} ${offer.purchased ? 'purchased' : ''} anim-stagger-${(idx % 6) + 1}`}
                data-testid={`merchant-offer-${offer.offer_id}`}
              >
                <div className="jrc-top">
                  <div className="jrc-icon-box merchant-socket">
                    {offer.kind === 'power' || offer.kind === 'power_upgrade' ? (
                      <PowerSigil powerId={String(offer.payload.power_id)} size={32} />
                    ) : offer.kind === 'artifact' ? (
                      <ArtifactSigil artifactId={offer.target_id} size={28} />
                    ) : offer.target_id === 'heal_life' ? (
                      <HeartIcon size={24} filled />
                    ) : (
                      <UpgradeStarIcon size={24} />
                    )}
                  </div>
                  <div className="jrc-head-meta">
                    <span className={`badge-pill ${resolveOfferBadgeClass(offer, powersMap)}`}>
                      {merchantOfferText(t, offer, powersMap, 'subtitle', session.catalogs)}
                    </span>
                    <h2 className="jcc-title" style={{ marginTop: 4, fontSize: '1rem' }}>{name}</h2>
                  </div>
                </div>

                <p className="jcc-desc">{merchantOfferText(t, offer, powersMap, 'detail', session.catalogs)}</p>

                <div className="jsc-buy-foot">
                  <span className={`jsc-price tabular-nums ${!affordable && !offer.purchased ? 'unaffordable' : ''}`}>
                    <FragmentShardIcon size={14} />
                    {offer.price < offer.base_price && <s className="price-strike">{formatNumber(offer.base_price)}</s>}
                    <strong>{formatNumber(offer.price)}</strong>
                  </span>
                  <button
                    type="button"
                    className={`btn btn-sm ${offer.purchased ? 'btn-ghost' : affordable && !collectionBlocked ? 'btn-arcane' : 'btn-ghost'}`}
                    disabled={busy || offer.purchased || !affordable || collectionBlocked}
                    aria-label={t('journey.namedAction', { action, item: name })}
                    onClick={() => onBuy(offer.offer_id)}
                    data-testid={`btn-buy-${offer.offer_id}`}
                  >
                    {action}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {(canSellPowers || build.owned_artifacts.length > 0) && (
          <div className="merchant-sell-bench" data-testid="merchant-sell-drawer">
            <div className="j-block-label">{t('journey.merchant.sell')}</div>
            <div className="journey-sell-items">
              {canSellPowers &&
                build.vault_powers.map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy}
                    onClick={() => onSellPower(pid)}
                    data-testid={`merchant-sell-power-${pid}`}
                  >
                    <PowerSigil powerId={pid} size={16} />
                    <span>{t('journey.merchant.sellItem', { item: t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid), refund: build.power_upgrades[pid] ? 30 : 20 })}</span>
                  </button>
                ))}
              {build.owned_artifacts.map((aid) => {
                const art = artifactsMap[aid];
                const refund = art ? Math.floor(art.price / 2) : 25;
                return (
                  <button
                    key={aid}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy}
                    onClick={() => onSellArtifact(aid)}
                    data-testid={`merchant-sell-artifact-${aid}`}
                  >
                    <ArtifactSigil artifactId={aid} size={16} />
                    <span>{t('journey.merchant.sellItem', { item: t(`content.artifact.${aid}.name`, {}, art?.name || aid), refund })}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
