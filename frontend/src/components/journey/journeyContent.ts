import type { Translate } from '../../i18n';
import type { ActMapDTO, JourneyConditionalBountyDTO, JourneyEventStateDTO, JourneyMerchantOffer, JourneyNodeDTO, JourneyPowerUpgradeSpec, JourneyPrepService, JourneyRewardOffer, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';

const ROMAN_VALUES = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const;

export function domainName(t: Translate, map: ActMapDTO) {
  const cycle = Math.ceil(map.act_number / 3);
  if (!map.is_procedural || cycle <= 1) return t(`journey.domain.${map.domain_id}.name`, {}, map.domain_name);

  const name = t(`journey.domain.${map.domain_id}.name`, {}, map.domain_name.replace(/ · Eco [IVXLCDM]+$/, ''));
  let remaining = cycle;
  let roman = '';
  for (const [value, glyph] of ROMAN_VALUES) {
    roman += glyph.repeat(Math.floor(remaining / value));
    remaining %= value;
  }
  return t('journey.domain.echo', { name, cycle: roman });
}

export function domainText(t: Translate, map: ActMapDTO, field: 'subtitle' | 'lore' | 'modifier_name' | 'modifier_summary') {
  if (map.is_procedural && (field === 'modifier_name' || field === 'modifier_summary')) {
    const conditionId = map.act_number === 2 ? 'channel_focus' : map.act_number === 3 ? 'reserve_echo' : null;
    if (conditionId) {
      if (field === 'modifier_name') return t(`journey.condition.${conditionId}.name`, {}, map.domain_modifier_name);
      const summary = t(`journey.condition.${conditionId}.summary`, {}, '');
      return summary ? t('journey.domain.conditionSummary', { summary }) : map.domain_modifier_summary;
    }
    if (map.act_number > 3) return t(field === 'modifier_name' ? 'journey.domain.echoRule' : 'journey.domain.echoSummary');
  }
  const prefix = map.is_procedural ? `journey.domain.${map.domain_id}` : `journey.chapter.${map.act_number}`;
  return t(`${prefix}.${field}`, {}, map[`domain_${field}`]);
}

export function nodeText(t: Translate, node: JourneyNodeDTO, field: 'title' | 'subtitle' | 'lore_note' | 'reward_hint') {
  const fallback = node[field] ?? '';
  if (!fallback) return fallback;

  // Generated IDs are unique per procedural map. Type and revealed event IDs
  // carry the stable meaning. Chronicle nodes have fixed IDs.
  const isChronicleNode = /^c[123]_/.test(node.node_id);
  const rawKind = node.raw_kind ?? node.kind;
  const enemy = node.enemy;
  if (field === 'subtitle' && enemy && rawKind !== 'mystery') {
    return t(`journey.enemy.${enemy.enemy_id}.name`, {}, fallback);
  }
  if (field === 'title' && enemy && (rawKind === 'boss' || rawKind === 'challenge')) {
    const name = t(`journey.enemy.${enemy.enemy_id}.name`, {}, enemy.name);
    if (rawKind === 'challenge') return t('journey.node.challengeTitle', { name });
    return isChronicleNode
      ? t('journey.node.chronicleBoss', { name })
      : t('journey.node.actBoss', { act: node.act, name });
  }

  if (isChronicleNode) {
    const translated = t(`journey.node.${node.node_id}.${field}`, {}, '');
    if (translated) return translated;
  }

  const eventId = node.event_id;
  if (rawKind === 'event' && eventId && field !== 'lore_note') {
    return t(`content.event.${eventId}.${field}`, {}, fallback);
  }

  if (rawKind === 'mystery' && node.visibility === 'veiled') {
    if (field === 'reward_hint') return t('journey.node.hiddenReward');
    if (field === 'subtitle') return t('journey.node.hiddenSubtitle');
  }

  return t(`journey.node.kind.${rawKind}.${field}`, {}, fallback);
}

type EventChoice = JourneyEventStateDTO['choices'][number];
type Catalogs = JourneySessionPayloadDTO['catalogs'];

export function eventSceneText(t: Translate, id: string | undefined, field: 'title' | 'subtitle' | 'description', fallback: string) {
  if (!id) return fallback;
  const namespace = id === 'sanctuary' || id === 'preparation' ? 'journey.event.scene' : 'content.event';
  return t(`${namespace}.${id}.${field}`, {}, fallback);
}

function upgradeTextId(catalogs: Catalogs, powerId: string | undefined, upgradeId: string) {
  const power = catalogs?.powers.find(item => item.id === powerId);
  return power?.upgrades.find(upgrade => upgrade.upgrade_id === upgradeId)?.text_id ?? upgradeId;
}

export function rewardBranchSummary(t: Translate, catalogs: Catalogs, powerId: string | undefined, branch: JourneyPowerUpgradeSpec) {
  const id = branch.text_id ?? upgradeTextId(catalogs, powerId, branch.upgrade_id);
  return t(`content.upgrade.${id}.summary`, {}, branch.summary);
}

export function eventChoiceText(t: Translate, choice: EventChoice, vitalityMissing: boolean, catalogs: Catalogs) {
  const payload = choice.payload;
  const kind = payload.kind;
  const choiceKey = `journey.choice.${choice.choice_id}`;
  const title = t(`${choiceKey}.title`, {}, '');
  if (!title) return choice;

  // The Oracle's sealed decision is described by its possible outcomes only.
  const assetId = kind === 'mystery_oracle' ? null : payload.artifact_id ?? payload.upgrade_id ?? payload.receive_id ?? payload.power_id;
  const assetKind = payload.artifact_id || payload.receive_id ? 'artifact' : payload.upgrade_id ? 'upgrade' : 'power';
  const asset = typeof assetId === 'string' && assetId ? t(`content.${assetKind}.${assetId}.name`, {}, '') : '';
  const assetTextId = assetKind === 'upgrade' && typeof assetId === 'string'
    ? upgradeTextId(catalogs, payload.power_id, assetId) : assetId;
  const assetSummary = typeof assetTextId === 'string' && assetTextId ? t(`content.${assetKind}.${assetTextId}.summary`, {}, '') : '';
  const giveId = kind === 'swap_artifact' && typeof payload.give_id === 'string' ? payload.give_id : null;
  const give = giveId ? t(`content.artifact.${giveId}.name`, {}, '') : '';
  const pawn = kind === 'pawn_power' && asset;
  const cost = Number(payload.cost ?? 0);
  const lifeCost = Number(payload.life_cost ?? 0);
  const shards = Number(kind === 'heal_or_fragments'
    ? vitalityMissing ? payload.fragments_with_heal ?? 0 : payload.fallback_fragments ?? 0
    : payload.fragments ?? 0);
  const rolls = Number(kind === 'heal_or_fragments' && !vitalityMissing ? payload.fallback_rerolls ?? 0 : payload.free_rerolls ?? 0);
  const scout = Number(payload.scout ?? 0);
  const heal = kind === 'heal_or_fragments' && vitalityMissing ? Number(payload.heal ?? 0) : 0;
  const focus = Number(payload.rival_focus ?? 0);
  const tracks = Array.isArray(payload.targets) ? payload.targets.length : 0;
  const win = Number(payload.challenge_fragments ?? payload.bounty_fragments ?? payload.win_fragments ?? 0);
  const winRolls = Number(payload.challenge_rerolls ?? payload.win_rerolls ?? 0);
  const loss = Number(payload.loss_penalty ?? 0);
  const reveal = kind === 'reveal_and_scout' && payload.reveal_all !== false;
  const gain = (id: string, params: Record<string, string | number> = {}) => t(`journey.event.gain.${id}`, params);
  const risk = (id: string, params: Record<string, string | number> = {}) => t(`journey.event.risk.${id}`, params);
  const unavailable = (kind === 'pawn_power' && !assetId) || (kind === 'swap_artifact' && !giveId);
  const values = { asset, give, shards, rolls, scout, heal, cost, lifeCost, focus, tracks, win, winRolls, loss };

  let gainSummary: string;
  if (unavailable) gainSummary = gain('unavailable');
  else if (payload.objective === 'keep_formation') gainSummary = gain('oracleChallenge', values);
  else if (payload.objective === 'win_opening_hand') gainSummary = gain('tavernChallenge', values);
  else if (kind === 'mystery_oracle') gainSummary = gain('oracle');
  else if (kind === 'bounty_scout') gainSummary = gain('bounty', values);
  else if (kind === 'conditional_wager') gainSummary = gain('wager', values);
  else if (kind === 'blood_shortcut') gainSummary = gain(payload.target_node_id ? 'shortcutShards' : 'mapShards', values);
  else if (kind === 'open_layer_bridge') gainSummary = gain('bridge', values);
  else if (kind === 'blood_bridge') gainSummary = gain(asset ? 'bridgeAsset' : 'bridgeShards', values);
  else if (heal) gainSummary = gain(shards ? 'vitalityShards' : 'vitality', values);
  else if (reveal) gainSummary = gain(scout ? shards ? 'mapScoutingShards' : 'mapScouting' : shards ? 'mapShards' : 'map', values);
  else if (scout) gainSummary = gain(shards ? 'scoutingShards' : 'scouting', values);
  else if (asset && !pawn) gainSummary = gain(shards ? rolls ? 'assetShardsRolls' : 'assetShards' : rolls ? 'assetRolls' : 'asset', values);
  else if (shards) gainSummary = gain(rolls ? 'shardsRolls' : 'shards', values);
  else if (rolls) gainSummary = gain('rolls', values);
  else gainSummary = choice.gain_summary ?? '';

  let riskSummary: string;
  if (unavailable) riskSummary = risk(kind === 'pawn_power' ? 'noPower' : 'noRelic');
  else if (kind === 'conditional_wager' && loss) riskSummary = risk('wager', values);
  else if (kind === 'mystery_oracle') riskSummary = risk('oracle');
  else if (lifeCost) riskSummary = risk('vitality', values);
  else if (cost) riskSummary = risk('shards', values);
  else if (focus) riskSummary = risk('focus', values);
  else if (pawn) riskSummary = risk('pawn', values);
  else if (give) riskSummary = risk('trade', values);
  else riskSummary = risk('none');

  const blocked = unavailable ? riskSummary : lifeCost
    ? t('journey.event.disabled.vitality', { count: lifeCost + 1 })
    : cost ? t('journey.event.disabled.shards', { cost }) : choice.disabled_reason;
  const detail = kind === 'mystery_oracle' ? '' : t(`${choiceKey}.detail`, {}, assetSummary && !pawn ? assetSummary : '');
  return {
    title,
    subtitle: t(`journey.event.riskLabel.${choice.risk_level}`, {}, choice.subtitle),
    detail,
    gain_summary: gainSummary,
    risk_summary: riskSummary,
    disabled_reason: choice.enabled ? null : blocked,
  };
}

export function pendingBountyText(t: Translate, bounty: JourneyConditionalBountyDTO) {
  const source = bounty.source_event_id
    ? t(`content.event.${bounty.source_event_id}.title`, {}, bounty.source_event)
    : t('journey.bountyDefaultSource');
  const params = {
    source,
    shards: t('journey.shards', { count: bounty.challenge_fragments ?? bounty.win_fragments }),
    winRolls: bounty.challenge_rerolls ?? bounty.win_rerolls,
    loss: bounty.loss_penalty,
  };
  if (bounty.objective === 'keep_formation') return t('journey.bountyKeepFormation', params);
  if (bounty.objective === 'win_opening_hand') return t('journey.bountyWinOpeningHand', params);
  return t('journey.bountyPending', params);
}

export function challengeResults(t: Translate, summary: JourneySessionPayloadDTO['last_duel_summary']) {
  const labels: { text: string; fulfilled: boolean }[] = [];
  const wager = summary?.wager;
  const bounty = summary?.bounty;
  if (wager?.wager_id) {
    const name = t(`content.wager.${wager.wager_id}.name`, {}, wager.name ?? '');
    const shards = wager.won ? wager.payout_fragments : wager.net_fragments;
    labels.push({ text: challengeResultText(t, name, wager.won, shards, wager.bonus_rerolls), fulfilled: wager.won });
  }
  if (bounty?.source && typeof bounty.fulfilled === 'boolean') {
    const name = bounty.source_id ? t(`content.event.${bounty.source_id}.title`, {}, bounty.source) : bounty.source;
    labels.push({
      text: challengeResultText(t, name, bounty.fulfilled, bounty.net_fragments, bounty.bonus_rerolls),
      fulfilled: bounty.fulfilled,
    });
  }
  return labels;
}

function challengeResultText(t: Translate, name: string, fulfilled: boolean, shards: number, rolls: number) {
  if (!fulfilled && shards === 0) return t('journey.reward.challengeMissed', { name });
  return t('journey.reward.contract', { name, count: t('journey.shardsGain', { count: shards }), rolls });
}

function powerSchool(t: Translate, power?: PowerCatalogItem) {
  return power ? t(`journey.school.${power.category}`, {}, '') : '';
}

export function merchantOfferText(t: Translate, offer: JourneyMerchantOffer, powers: Record<string, PowerCatalogItem>, field: 'name' | 'detail' | 'subtitle', catalogs: Catalogs) {
  const fallback = offer[field];
  const power = powers[offer.payload.power_id];
  const params = { school: powerSchool(t, power), power: power ? t(`content.power.${power.id}.name`, {}, power.name) : '' };
  if (offer.kind === 'service') return t(`journey.merchant.service.${offer.target_id}.${field}`, { count: Number(offer.payload.amount ?? 0) }, fallback);
  if (field === 'subtitle') return t(`journey.merchant.kind.${offer.kind}`, params, fallback);
  const kind = offer.kind === 'power' || offer.kind === 'artifact' ? offer.kind : 'upgrade';
  let id = offer.target_id;
  if (field === 'detail' && offer.kind === 'power') id = power?.text_id ?? id;
  if (field === 'detail' && offer.kind === 'power_upgrade') id = upgradeTextId(catalogs, power?.id, id);
  return t(`content.${kind}.${id}.${field === 'detail' ? 'summary' : field}`, {}, fallback);
}

export function rewardOfferText(t: Translate, offer: JourneyRewardOffer, powers: Record<string, PowerCatalogItem>, field: 'title' | 'detail' | 'subtitle', catalogs: Catalogs) {
  if (offer.offer_id === 'cache:adaptation_reserve') {
    return t(`journey.economy.reserve.${field}`, {}, offer[field]);
  }
  const fallback = offer[field];
  const { payload } = offer;
  const power = powers[payload.power_id];
  if (offer.axis === 'cache') {
    const cacheType = offer.offer_id === 'cache:recovery_consolation' && field === 'title' ? 'recoveryCache' : 'cache';
    return t(`journey.reward.${cacheType}.${field}`, {
      shards: t('journey.shards', { count: Number(payload.fragments ?? 0) }),
      rolls: Number(payload.free_rerolls ?? 0),
    }, fallback);
  }
  if (offer.axis === 'upgrade' && offer.branches && offer.branches.length > 1) {
    return t(`journey.reward.branch.${field}`, { power: power ? t(`content.power.${power.id}.name`, {}, power.name) : '' }, fallback);
  }
  if (field === 'subtitle') {
    return t(`journey.reward.axis.${offer.axis}`, { school: powerSchool(t, power) }, fallback);
  }
  let id = payload.upgrade_id ?? payload.artifact_id ?? (field === 'detail' ? power?.text_id : null) ?? payload.power_id;
  if (field === 'detail' && offer.axis === 'upgrade') id = upgradeTextId(catalogs, power?.id, id);
  return t(`content.${offer.axis}.${id}.${field === 'title' ? 'name' : 'summary'}`, {}, fallback);
}

export function journeyOutcomeText(t: Translate, locale: string, session: JourneySessionPayloadDTO) {
  const outcome = session.last_event_outcome;
  if (!outcome) return null;

  let event = outcome.event_title;
  let choice = outcome.title;
  let detail = outcome.outcome_detail;
  const entry = session.history.at(-1);
  if (outcome.event_id && outcome.choice_id) {
    event = eventSceneText(t, outcome.event_id, 'title', outcome.event_title);
    choice = t(`journey.choice.${outcome.choice_id}.title`, {}, outcome.title);
    if (outcome.result) {
      const result = outcome.result;
      const effects: string[] = [];
      for (const [id, value] of [
        ['shards', result.fragments], ['vitality', result.lives_delta], ['refreshes', result.refreshes],
        ['scouting', result.scout], ['routes', result.routes_added], ['rivalFocus', result.rival_focus],
      ] as const) {
        if (value) effects.push(t(`journey.event.result.${id}`, { count: value }));
      }
      if (result.revealed_all) effects.push(t('journey.event.result.map'));
      for (const [kind, id] of [['power', result.power_id], ['artifact', result.artifact_id], ['upgrade', result.upgrade_id]] as const) {
        if (id) {
          const name = t(`content.${kind}.${id}.name`, {}, '');
          if (name) effects.push(kind === 'power' && result.kind === 'pawn_power'
            ? t('journey.event.result.powerSold', { power: name }) : name);
        }
      }
      if (effects.length) {
        detail = t('journey.event.result.summary', { effects: new Intl.ListFormat(locale).format(effects) });
      } else if (result.kind === 'conditional_wager') {
        detail = t('journey.event.result.wager');
      } else {
        detail = t('journey.event.result.noChange');
      }
    }
  } else if (entry?.type === 'act_advance' && session.act_map) {
    event = t('journey.act.travelled', { act: entry.new_act });
    choice = domainName(t, session.act_map);
    detail = t('journey.act.travelResult', { shards: entry.bonus_fragments });
  } else if (entry?.type === 'challenge_declined') {
    const node = session.act_map?.nodes.find(node => node.node_id === entry.node_id);
    if (node) event = nodeText(t, node, 'title');
    choice = t('journey.map.challengeSkipped');
    detail = t('journey.map.challengeReward');
  }
  return { title: t('journey.map.outcomeTitle', { event, choice }), detail };
}


export function artifactSummary(t: Translate, session: JourneySessionPayloadDTO, artifact: string, fallback: string) {
  return session.amulet_discount_only && artifact === 'amuleto_do_mercador'
    ? t('journey.economy.amuletDiscount')
    : t(`content.artifact.${artifact}.summary`, {}, fallback);
}

export function prepServiceText(t: Translate, session: JourneySessionPayloadDTO, service: Omit<JourneyPrepService, 'affordable'>) {
  const power = service.power;
  const powerName = (id: string) => t(`content.power.${id}.name`, {},
    session.catalogs?.powers.find(spec => spec.id === id)?.name || id);
  if (service.kind === 'exchange' && service.outgoing && power) {
    const spec = session.catalogs?.powers.find(item => item.id === power);
    return {
      name: t('journey.service.exchange.name', { outgoing: powerName(service.outgoing), incoming: powerName(power) }),
      detail: t(`content.power.${power}.summary`, {}, spec?.summary || ''),
    };
  }
  if (service.upgrade && power) {
    const upgrade = session.catalogs?.powers.find(item => item.id === power)?.upgrades.find(
      item => item.upgrade_id === service.upgrade,
    );
    const summary = upgrade ? t(`content.upgrade.${upgrade.text_id ?? upgrade.upgrade_id}.summary`, {}, upgrade.summary) : '';
    return {
      name: t(`journey.service.${service.kind}.name`, { power: powerName(power) }),
      detail: service.kind === 'reforge' ? t('journey.service.reforge.detail', { summary }) : summary,
    };
  }
  return {
    name: t(`journey.service.${service.kind}.name`),
    detail: t(`journey.service.${service.kind}.detail`),
  };
}
