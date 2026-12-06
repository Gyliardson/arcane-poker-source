import React from 'react';
import { domainName, domainText } from './journeyContent';
import { useI18n } from '../../i18n';
import { HUD_SPRITES } from '../../assets/pixelAssets';
import type { ActMapDTO, JourneyArtifactSpec, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { CrownIcon, FlagIcon, FragmentShardIcon, HeartIcon, PlayIcon, SparkIcon, UpgradeStarIcon } from '../ArcaneIcons';
import { ArtifactSigil } from '../ArtifactSigil';
import { PowerSigil } from '../PowerSigil';
import { ActSealArchArt, DomainWatermarkCrest, type DomainVisualTheme } from './ChamberScenography';

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  artifactsMap: Record<string, JourneyArtifactSpec>;
  busy: boolean;
  onAdvanceAct: () => void;
  onConcludeVoluntarily: () => void;
}

const DOMAIN_ORDER: readonly { id: string; theme: DomainVisualTheme }[] = [
  { id: 'claustro_esmeralda', theme: 'emerald' },
  { id: 'observatorio_ambar', theme: 'amber' },
  { id: 'abismo_ametista', theme: 'amethyst' },
];

const ROMAN_VALUES = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
] as const;

function toRoman(n: number): string {
  let remaining = Math.max(1, Math.floor(n));
  let out = '';
  for (const [val, sym] of ROMAN_VALUES) {
    out += sym.repeat(Math.floor(remaining / val));
    remaining %= val;
  }
  return out;
}

function resolveNextDomainSpec(currentTheme?: string, actNum = 1): { id: string; theme: DomainVisualTheme } {
  if (currentTheme === 'emerald') return DOMAIN_ORDER[1];
  if (currentTheme === 'amber') return DOMAIN_ORDER[2];
  if (currentTheme === 'amethyst') return DOMAIN_ORDER[0];
  return DOMAIN_ORDER[actNum % DOMAIN_ORDER.length];
}

export const JourneyActCompleteScreen: React.FC<Props> = ({
  session,
  powersMap,
  artifactsMap,
  busy,
  onAdvanceAct,
  onConcludeVoluntarily,
}) => {
  const { t, formatNumber } = useI18n();
  const build = session.build!;
  const actNum = session.act_number ?? 1;
  const nextActNum = actNum + 1;
  const nextActRoman = toRoman(nextActNum);
  const actMap = session.act_map;
  const bossSummary = session.last_duel_summary;
  const passage = session.chronicle_passage;
  const passageDomain = passage ? t(`journey.passage.${passage.id ?? actNum}.domain`, {}, passage.domain) : '';
  const nextSpec = resolveNextDomainSpec(actMap?.domain_theme, actNum);
  const nextTheme = nextSpec.theme;

  // Build an authoritative synthetic descriptor strictly from known static domain rules (zero invented data)
  const nextDomainMap: ActMapDTO = {
    act_number: nextActNum,
    act_roman: nextActRoman,
    domain_id: nextSpec.id,
    domain_name: passageDomain || '',
    domain_subtitle: '',
    domain_theme: nextTheme,
    domain_lore: '',
    domain_modifier_id: '',
    domain_modifier_name: '',
    domain_modifier_summary: '',
    is_procedural: !passage,
    total_layers: 5,
    current_layer: 0,
    current_node_id: null,
    entry_node_ids: [],
    boss_node_id: '',
    available_node_ids: [],
    completed_node_ids: [],
    visited_path: [],
    nodes: [],
    edges: [],
  };

  const nextTitle = passage ? passageDomain : domainName(t, nextDomainMap);
  const nextSubtitle = domainText(t, nextDomainMap, 'subtitle');
  const nextLore = passage
    ? t(`journey.passage.${passage.id ?? actNum}.text`, {}, passage.text)
    : domainText(t, nextDomainMap, 'lore');
  const nextRuleName = domainText(t, nextDomainMap, 'modifier_name');
  const nextRuleSummary = domainText(t, nextDomainMap, 'modifier_summary');
  const vitalityAfterCrossing = passage
    ? Math.min(session.max_lives, session.lives + 1)
    : session.lives;
  const vitalityHealed = passage && vitalityAfterCrossing > session.lives;

  return (
    <div className="journey-stage-screen" data-testid="journey-act-complete-screen">
      <div className="sanctuary-chamber-shell ceremony-chamber-shell act-complete-chamber vh-act-complete vh-mat-trophy anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        {/* Monumental Shattered-Seal Arch Banner */}
        <header className="vh-ceremony-arch-hero">
          <div className="vh-act-arch-frame">
            <ActSealArchArt nextTheme={nextTheme} className="vh-act-arch-svg" />
          </div>
          <div className="vh-ceremony-arch-copy">
            <div className="vh-ceremony-laurel-row">
              <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
              <div className="journey-eyebrow">
                <CrownIcon size={15} />
                <span>{t('journey.act.guardianDefeated', { act: actMap?.act_roman || actNum })}</span>
              </div>
              <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
            </div>
            <h1 className="journey-title">{t('journey.act.sealBroken', { domain: actMap ? domainName(t, actMap) : '' })}</h1>
            {bossSummary && (
              <p className="journey-subtitle tabular-nums">
                {t('journey.act.victory', {
                  enemy: t(`journey.enemy.${bossSummary.enemy_id}.name`, {}, bossSummary.enemy_name),
                  left: bossSummary.scores[0],
                  right: bossSummary.scores[1],
                })}
              </p>
            )}
          </div>
        </header>

        <div className="ceremony-kpi-strip tabular-nums anim-stagger-1">
          <div className="ceremony-kpi-tile">
            <span>{t('journey.actsCompleted')}</span>
            <strong>{session.acts_completed ?? actNum}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>{t('journey.duelsWon')}</span>
            <strong>{session.duels_won ?? 0}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>{t('journey.vitality')}</span>
            <strong>{session.lives}/{session.max_lives}</strong>
          </div>
          <div className="ceremony-kpi-tile gold">
            <span>{t('journey.act.shards')}</span>
            <strong>{formatNumber(build.fragments)}</strong>
          </div>
        </div>

        <div className="journey-prep-grid vh-ceremony-material-split anim-stagger-2">
          <section className="ceremony-subcard vh-ceremony-felt vh-mat-felt">
            <h2 className="jcc-title">{t('journey.act.nextLineup')}</h2>
            <div className="vh-formation-rack">
              <div className="vh-formation-group">
                <span className="j-block-label">{t('grimoire.active')}</span>
                <div className="vh-formation-grid active-4">
                  {build.grimoire_formation.slice(0, 4).map((pid, idx) => (
                    <div
                      key={`${pid}-${idx}`}
                      className={`vh-formation-slot ${idx === 3 ? 'is-adaptable' : 'is-fixed'}`}
                    >
                      <PowerSigil powerId={pid} size={16} />
                      <div className="vh-formation-slot-copy">
                        <span className="vh-formation-slot-name">
                          <span>{t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid)}</span>
                          {build.power_upgrades[pid] && <UpgradeStarIcon size={11} />}
                        </span>
                        <span className="vh-formation-slot-role">
                          {idx === 3 ? t('grimoire.adaptable') : t('grimoire.fixedSlot', { slot: idx + 1 })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {build.grimoire_formation.length > 4 && (
                <div className="vh-formation-group">
                  <span className="j-block-label">{t('grimoire.reserves')}</span>
                  <div className="vh-formation-grid reserve-2">
                    {build.grimoire_formation.slice(4, 6).map((pid, idx) => (
                      <div key={`${pid}-res-${idx}`} className="vh-formation-slot is-reserve">
                        <PowerSigil powerId={pid} size={16} />
                        <div className="vh-formation-slot-copy">
                          <span className="vh-formation-slot-name">
                            <span>{t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid)}</span>
                            {build.power_upgrades[pid] && <UpgradeStarIcon size={11} />}
                          </span>
                          <span className="vh-formation-slot-role">
                            {t('grimoire.reserveSlot', { slot: idx + 1 })}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="ceremony-relics-row vh-relics-bar">
              <div className="vh-relics-bar-head">
                <span className="j-block-label">{t('journey.relicCount', { current: build.equipped_artifacts.length, total: build.max_equipped_artifacts })}</span>
                {build.equipped_artifacts.length === 0 && (
                  <span className="vh-relics-empty-note">{t('journey.noRelics')}</span>
                )}
              </div>
              <div className="vh-relic-sockets-row">
                {build.equipped_artifacts.map((aid) => (
                  <span key={aid} className="journey-relic-pill vh-relic-plaque">
                    <ArtifactSigil artifactId={aid} size={16} />
                    <span>{t(`content.artifact.${aid}.name`, {}, artifactsMap[aid]?.name || aid)}</span>
                  </span>
                ))}
                {Array.from({ length: Math.max(0, build.max_equipped_artifacts - build.equipped_artifacts.length) }).map((_, i) => (
                  <span key={`empty-relic-${i}`} className="vh-relic-socket-empty" aria-hidden="true" />
                ))}
              </div>
            </div>
          </section>

          {/* Right: Travel Grimoire Folio Page (HF-11) */}
          <section className={`ceremony-subcard vh-ceremony-parchment vh-travel-folio vh-mat-parchment vh-brass-clasp theme-next-${nextTheme}`}>
            <DomainWatermarkCrest theme={nextTheme} className="vh-travel-watermark" />

            <div className="vh-travel-folio-inner">
              <header className="vh-travel-head">
                <div className="vh-travel-kicker-row">
                  <span className="vh-travel-eyebrow">
                    <SparkIcon size={12} />
                    <span>{passage ? t('journey.map.chronicle') : t('journey.map.expedition', { act: nextActRoman })}</span>
                  </span>
                  <span className="vh-travel-chapter-seal">{nextActRoman}</span>
                </div>
                <h2 className="vh-travel-title">{nextTitle}</h2>
                {nextSubtitle && <div className="vh-travel-subtitle">{nextSubtitle}</div>}
              </header>

              {nextLore && <blockquote className="vh-travel-lore">{nextLore}</blockquote>}

              {nextRuleName && (
                <div className="vh-travel-rule-box">
                  <span className="vh-travel-rule-kicker">{t('journey.map.domainRule')}</span>
                  <strong className="vh-travel-rule-name">{nextRuleName}</strong>
                  {nextRuleSummary && <p className="vh-travel-rule-summary">{nextRuleSummary}</p>}
                </div>
              )}

              <div className="vh-travel-ledger-cols tabular-nums">
                <div className="vh-travel-metric gain">
                  <span className="vh-travel-metric-k">{t('journey.act.shards')}</span>
                  <strong className="vh-travel-metric-v">
                    <FragmentShardIcon size={13} />
                    <span>{formatNumber(15, { signDisplay: 'always' })}</span>
                  </strong>
                </div>
                <div className={`vh-travel-metric ${vitalityHealed ? 'gain' : session.lives <= 1 ? 'warn' : 'steady'}`}>
                  <span className="vh-travel-metric-k">{t('journey.vitality')}</span>
                  <strong className="vh-travel-metric-v">
                    <HeartIcon size={13} filled />
                    <span>
                      {vitalityAfterCrossing}/{session.max_lives}
                      {vitalityHealed ? ` (${formatNumber(1, { signDisplay: 'always' })})` : ''}
                    </span>
                  </strong>
                </div>
              </div>

              <div className="vh-travel-footer-notes">
                <p className="vh-travel-provision-note">
                  {passage ? t('journey.act.crossing') : t('journey.act.advanceDetail', { act: nextActNum })}
                </p>
                {!passage && (
                  <p className="vh-travel-retreat-note">
                    <FlagIcon size={12} />
                    <span>{t('journey.act.finishDetail')}</span>
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>

        <footer className={`ceremony-actions-bar anim-stagger-3${passage ? '' : ' vh-act-actions-paired'}`}>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={busy}
            onClick={onAdvanceAct}
            data-testid="btn-advance-act"
          >
            <PlayIcon size={15} />
            <span>{passage ? t('journey.act.follow', { domain: passageDomain }) : t('journey.act.advance', { act: nextActNum })}</span>
          </button>

          {!passage && (
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              disabled={busy}
              onClick={onConcludeVoluntarily}
              data-testid="btn-conclude-expedition"
            >
              <FlagIcon size={14} />
              <span>{t('journey.act.conclude')}</span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
