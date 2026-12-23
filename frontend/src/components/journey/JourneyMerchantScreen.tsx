import React, { useState } from 'react';
import type { JourneyArtifactSpec, JourneyMerchantOffer, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { artifactSummary, merchantOfferText } from './journeyContent';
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
import { MerchantPortraitArt, MerchantWaxSeal } from './ChamberScenography';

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
  const offerDetail = (offer: JourneyMerchantOffer) => offer.kind === 'artifact'
    ? artifactSummary(t, session, offer.target_id, offer.detail)
    : merchantOfferText(t, offer, powersMap, 'detail', session.catalogs);
  const merchant = session.merchant!;
  const build = session.build!;
  const purchasedCount = merchant.offers.filter(offer => offer.purchased).length;
  const [receipts, setReceipts] = useState({ count: purchasedCount, pulse: 0 });
  if (purchasedCount !== receipts.count) {
    setReceipts({ count: purchasedCount, pulse: receipts.pulse + Number(purchasedCount > receipts.count) });
  }
  const canSellPowers = build.power_collection.length > 6;

  const powerOffers = merchant.offers.filter((o) => o.kind === 'power');
  const relicOffers = merchant.offers.filter((o) => o.kind === 'artifact');
  const serviceOffers = merchant.offers.filter((o) => o.kind !== 'power' && o.kind !== 'artifact');
  const hasShowcase = powerOffers.length > 0 || relicOffers.length > 0;
  const hasServices = serviceOffers.length > 0;

  const renderPriceAndBuy = (offer: JourneyMerchantOffer, onParchment = false) => {
    const affordable = build.fragments >= offer.price;
    const collectionBlocked = offer.kind === 'power' && build.power_collection.length >= build.collection_max_size;
    const name = merchantOfferText(t, offer, powersMap, 'name', session.catalogs);
    const action = t(
      offer.purchased
        ? 'journey.merchant.bought'
        : collectionBlocked
        ? 'journey.merchant.collectionFull'
        : affordable
        ? 'journey.merchant.buy'
        : 'journey.merchant.noFunds',
    );
    const btnClass = offer.purchased
      ? 'btn-ghost'
      : affordable && !collectionBlocked
      ? onParchment
        ? 'vh-btn-emerald'
        : 'btn-primary'
      : 'btn-ghost';

    return (
      <div className="jsc-buy-foot">
        <span className={`jsc-price tabular-nums ${!affordable && !offer.purchased ? 'unaffordable' : ''}`}>
          <FragmentShardIcon size={14} />
          {offer.price < offer.base_price && <s className="price-strike">{formatNumber(offer.base_price)}</s>}
          <strong>{formatNumber(offer.price)}</strong>
        </span>
        <button
          type="button"
          className={`btn btn-sm ${btnClass}`}
          disabled={busy || offer.purchased || !affordable || collectionBlocked}
          aria-label={t('journey.namedAction', { action, item: name })}
          onClick={() => onBuy(offer.offer_id)}
          data-testid={`btn-buy-${offer.offer_id}`}
        >
          {action}
        </button>
      </div>
    );
  };

  return (
    <div className="journey-stage-screen vh-stage-wide" data-testid="journey-merchant-screen">
      <div className="sanctuary-chamber-shell merchant-bazaar-shell vh-merchant-emporium vh-mat-wood anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        {/* Compact Merchant Host Counter Bar */}
        <header className="vh-merchant-host-bar">
          <div className="vh-merchant-host-identity">
            <div className="vh-merchant-portrait-frame">
              <MerchantPortraitArt className="vh-merchant-portrait-svg" />
            </div>
            <div className="vh-merchant-host-meta">
              <div className="journey-eyebrow">
                <SparkIcon size={13} />
                <span>{t('journey.merchant.eyebrow')}</span>
              </div>
              <h1 className="journey-title">{t('journey.merchant.title')}</h1>
              <div className="merchant-purse-strip tabular-nums">
                <span className="merchant-purse-pill">
                  {receipts.pulse > 0 && (
                    <span key={receipts.pulse} className="merchant-purse-pulse" aria-hidden="true" />
                  )}
                  <FragmentShardIcon size={14} />
                  <span>{t('journey.merchant.balance')}</span>
                  <strong>{t('journey.shards', { count: build.fragments })}</strong>
                </span>
                {merchant.discount_pct > 0 && (
                  <span className="badge-pill emerald">
                    {t('journey.merchant.discount', {
                      discount: formatNumber(merchant.discount_pct / 100, { style: 'percent' }),
                      artifact: t('content.artifact.amuleto_do_mercador.name', {}, t('journey.merchant.amulet')),
                    })}
                  </span>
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
              <ArcaneAdvanceIcon size={15} />
            </button>
          </div>
        </header>

        {/* Adaptive 2-Tier Counter vs. Ledger Layout (PT-21: Dynamic stock balance without stretched voids) */}
        <div className={`vh-merchant-zones vh-merchant-adaptive ${hasShowcase && hasServices ? 'layout-split' : 'layout-single'}`}>
          {hasShowcase && (
            <div className="vh-merch-showcase-col">
              {powerOffers.length > 0 && (
                <section className="vh-merch-zone vh-merch-zone-powers vh-mat-felt vh-brass-clasp" aria-label={t('journey.merchant.section.powers')}>
                  <div className="vh-merch-zone-head">
                    <h2 className="vh-merch-zone-title">{t('journey.merchant.section.powers')}</h2>
                    <span className="vh-merch-zone-count tabular-nums">{powerOffers.length}</span>
                  </div>
                  <div className={`vh-merch-shelf count-${Math.min(4, powerOffers.length)}`}>
                    {powerOffers.map((offer, idx) => {
                      const pid = String(offer.payload.power_id);
                      const spec = powersMap[pid];
                      const name = merchantOfferText(t, offer, powersMap, 'name', session.catalogs);
                      return (
                        <article
                          key={offer.offer_id}
                          className={`vh-merch-item vh-merch-power-card cat-${spec?.category ?? 'manipulation'} ${offer.purchased ? 'purchased' : ''} anim-stagger-${(idx % 4) + 1}`}
                          data-testid={`merchant-offer-${offer.offer_id}`}
                        >
                          <div className="vh-merch-item-top">
                            <div className="vh-merch-medallion-ring">
                              <PowerSigil powerId={pid} size={48} />
                            </div>
                            <div className="vh-merch-item-meta">
                              <div className="vh-merch-badge-row">
                                <span className={`badge-pill ${resolveOfferBadgeClass(offer, powersMap)}`}>
                                  {merchantOfferText(t, offer, powersMap, 'subtitle', session.catalogs)}
                                </span>
                                {spec && (
                                  <span className="cost-crystal" title={t('journey.baseArcanaCost')}>
                                    <CrystalIcon size={11} filled />
                                    <span className="tabular-nums">{spec.base_cost}</span>
                                  </span>
                                )}
                              </div>
                              <h3 className="vh-merch-item-title">{name}</h3>
                              <p className="vh-merch-item-desc">{offerDetail(offer)}</p>
                            </div>
                          </div>
                          {renderPriceAndBuy(offer, false)}
                          {offer.purchased && <MerchantWaxSeal onParchment={false} label={t('journey.merchant.waxSeal')} />}
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}

              {relicOffers.length > 0 && (
                <section className="vh-merch-zone vh-merch-zone-relics vh-mat-velvet vh-brass-clasp" aria-label={t('journey.merchant.section.relics')}>
                  <div className="vh-merch-zone-head">
                    <h2 className="vh-merch-zone-title">{t('journey.merchant.section.relics')}</h2>
                    <span className="vh-merch-zone-count tabular-nums">{relicOffers.length}</span>
                  </div>
                  <div className={`vh-merch-shelf count-${Math.min(4, relicOffers.length)}`}>
                    {relicOffers.map((offer, idx) => {
                      const name = merchantOfferText(t, offer, powersMap, 'name', session.catalogs);
                      return (
                        <article
                          key={offer.offer_id}
                          className={`vh-merch-item vh-merch-relic-card ${offer.purchased ? 'purchased' : ''} anim-stagger-${(idx % 4) + 1}`}
                          data-testid={`merchant-offer-${offer.offer_id}`}
                        >
                          <div className="vh-merch-relic-pedestal">
                            <div className="vh-merch-relic-socket">
                              <ArtifactSigil artifactId={offer.target_id} size={44} />
                            </div>
                            <div className="vh-merch-item-meta">
                              <span className="badge-pill gold">
                                {merchantOfferText(t, offer, powersMap, 'subtitle', session.catalogs)}
                              </span>
                              <h3 className="vh-merch-item-title">{name}</h3>
                            </div>
                          </div>
                          <p className="vh-merch-item-desc">{offerDetail(offer)}</p>
                          {renderPriceAndBuy(offer, false)}
                          {offer.purchased && <MerchantWaxSeal onParchment={false} label={t('journey.merchant.waxSeal')} />}
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {hasServices && (
            <section className="vh-merch-zone vh-merch-zone-services vh-mat-parchment vh-brass-clasp" aria-label={t('journey.merchant.section.services')}>
              <div className="vh-merch-zone-head">
                <h2 className="vh-merch-zone-title">{t('journey.merchant.section.services')}</h2>
                <span className="vh-merch-zone-count tabular-nums">{serviceOffers.length}</span>
              </div>
              <div className="vh-merch-ledger-list">
                {serviceOffers.map((offer, idx) => {
                  const name = merchantOfferText(t, offer, powersMap, 'name', session.catalogs);
                  return (
                    <article
                      key={offer.offer_id}
                      className={`vh-merch-ledger-entry ${offer.purchased ? 'purchased' : ''} anim-stagger-${(idx % 4) + 1}`}
                      data-testid={`merchant-offer-${offer.offer_id}`}
                    >
                      <div className="vh-merch-ledger-head">
                        <div className="vh-merch-ledger-icon">
                          {offer.kind === 'power_upgrade' ? (
                            <PowerSigil powerId={String(offer.payload.power_id)} size={32} />
                          ) : offer.target_id === 'heal_life' ? (
                            <HeartIcon size={22} filled />
                          ) : (
                            <UpgradeStarIcon size={22} />
                          )}
                        </div>
                        <div className="vh-merch-item-meta">
                          <span className="vh-merch-ledger-kicker">
                            {merchantOfferText(t, offer, powersMap, 'subtitle', session.catalogs)}
                          </span>
                          <h3 className="vh-merch-ledger-title">{name}</h3>
                        </div>
                      </div>
                      <p className="vh-merch-ledger-desc">{offerDetail(offer)}</p>
                      {renderPriceAndBuy(offer, true)}
                      {offer.purchased && <MerchantWaxSeal onParchment={true} label={t('journey.merchant.waxSeal')} />}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {(canSellPowers || build.owned_artifacts.length > 0) && (
          <div className="merchant-sell-bench vh-merch-sell-bar" data-testid="merchant-sell-drawer">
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
