import type { AiEvaluationDTO, AiLabDTO } from '../types/aiLab';
import type {
  ActionDTO,
  BootstrapDTO,
  ExpeditionRecordsDTO,
  GrimoireCatalog,
  GrimoireStart,
  JourneyMode,
  JourneyOverviewDTO,
  JourneySessionPayloadDTO,
  LabCatalogDTO,
  LabSessionPayloadDTO,
  LabTelemetrySummaryDTO,
  PracticeDTO,
  RulesReferenceDTO,
  SessionPayloadDTO,
  UserSettingsDTO,
} from '../types/game';
import { accessToken, renewRejectedSession, webBuild } from './webAuth';
import { PRACTICE_VERSION, type PracticeCommand } from '../onboarding/progress';
import type { MessageParams } from '../i18n';
import { PlayerMessageError } from '../i18n/playerError';
import { readBootstrapProgress, type BootstrapProgress } from './bootstrapProgress';
import { mark, qaSurface, type QaStatus } from './qaTelemetry';

export class ApiConnectionError extends PlayerMessageError {}
class ApiNotFound extends PlayerMessageError {}

const CONNECTION_TIMEOUT_MS = 10_000;
const WEB_BOOTSTRAP_REQUEST_MS = 75_000;
const WEB_BOOTSTRAP_TOTAL_MS = 95_000;
const connectionErrorKey = 'app.connectionError';
const connectionLegacyMessage = 'Não foi possível comunicar com o servidor.';
function connectionFailure(cause?: unknown) {
  return new ApiConnectionError(connectionErrorKey, undefined, { cause, legacyMessage: connectionLegacyMessage });
}
let bootstrapPending: Promise<BootstrapDTO> | undefined;
let isolated = false;
const journeyRevisions = new Map<JourneyMode, string>();
let grimoireRevision: string | undefined;

async function request<T>(
  url: string, options?: RequestInit, bounded = false, timeout = CONNECTION_TIMEOUT_MS, deadline?: AbortSignal,
  onProgress?: (state: BootstrapProgress) => void,
): Promise<T> {
  if (!import.meta.env.ARCANE_ANALYTICS) return performRequest<T>(url, options, bounded, timeout, deadline, onProgress);
  const surface = qaSurface(url);
  if (!surface) return performRequest<T>(url, options, bounded, timeout, deadline, onProgress);
  const started = performance.now();
  let status: QaStatus = 'network';
  try {
    const result = await performRequest<T>(url, options, bounded, timeout, deadline, onProgress, response => {
      status = response >= 500 ? 'server_error' : response >= 400 ? 'client_error' : 'invalid_response';
    });
    status = 'ok';
    return result;
  } catch (error) {
    if (error instanceof Error) {
      const underlying = error.cause instanceof Error ? error.cause : error;
      if (underlying.name === 'TimeoutError' || deadline?.aborted) status = 'timeout';
    }
    throw error;
  } finally {
    mark('api', surface, status, performance.now() - started);
  }
}

async function performRequest<T>(
  url: string, options?: RequestInit, bounded = false, timeout = CONNECTION_TIMEOUT_MS, deadline?: AbortSignal,
  onProgress?: (state: BootstrapProgress) => void,
  observeStatus?: (status: number) => void,
): Promise<T> {
  const token = webBuild ? await accessToken() : undefined;
  const send = async (bearer?: string) => {
    try {
      const requestSignal = bounded ? AbortSignal.timeout(timeout) : undefined;
      const response = await fetch(url, {
        signal: deadline && requestSignal ? AbortSignal.any([deadline, requestSignal]) : requestSignal,
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options?.headers,
          ...(onProgress && webBuild && { Accept: 'application/x-ndjson' }),
          ...(bearer && { Authorization: 'Bearer ' + bearer }),
        },
      });
      return onProgress ? await readBootstrapProgress(response, onProgress) : response;
    } catch (error) {
      if (bounded) throw connectionFailure(error);
      throw error;
    }
  };
  let res = await send(token);
  if (url === '/api/bootstrap' && token && res.status === 401 && !deadline?.aborted) {
    const failure = await res.clone().json().catch(() => null);
    if (typeof failure?.detail === 'string' && !deadline?.aborted) {
      onProgress?.('reconnecting');
      const renewedToken = await renewRejectedSession(token, deadline);
      if (renewedToken && renewedToken !== token) res = await send(renewedToken);
    }
  }
  observeStatus?.(res.status);
  if (!res.ok) {
    const body = await res.json().catch(() => null) as {
      message_key?: unknown;
      message_params?: MessageParams;
      detail?: unknown;
    } | null;
    if (bounded && res.status >= 500) {
      const key = body?.message_key;
      if (key === 'errors.serverBusy' || key === 'errors.progressUnavailable' || key === 'errors.serviceUnavailable') {
        throw new ApiConnectionError(key);
      }
      throw connectionFailure();
    }
    const key = typeof body?.message_key === 'string' && body.message_key.startsWith('errors.')
      ? body.message_key : res.status === 401 ? 'errors.sessionExpired' : 'app.requestFailed';
    const Failure = res.status === 404 ? ApiNotFound
      : bounded && (res.status === 401 || res.status === 412) ? ApiConnectionError : PlayerMessageError;
    throw new Failure(key, body?.message_params, {
      legacyMessage: typeof body?.detail === 'string' ? body.detail : `Erro ${res.status}`,
    });
  }
  if (res.status === 204) return undefined as T;
  try {
    return await res.json() as T;
  } catch (error) {
    if (bounded) throw connectionFailure(error);
    throw error;
  }
}

const labRequest = <T>(path: string, options?: RequestInit) => request<T>(`/api/lab/${path}`, options, true);
export type DuelSurface = 'lab' | 'duel' | 'powers' | 'grimoire';
async function duelRequest(surface: DuelSurface, path: string, options?: RequestInit) {
  const result = await request<LabSessionPayloadDTO>(`/api/${surface}/${path}`, options, true);
  if (surface === 'grimoire') grimoireRevision = result.revision_token;
  return result;
}

function bootstrap(onProgress?: (state: BootstrapProgress) => void) {
  if (bootstrapPending) return bootstrapPending;
  const deadline = webBuild ? AbortSignal.timeout(WEB_BOOTSTRAP_TOTAL_MS) : undefined;
  const load = () => {
    if (!deadline) return request<BootstrapDTO>('/api/bootstrap', undefined, true);
    return new Promise<BootstrapDTO>((resolve, reject) => {
      const onTimeout = () => reject(connectionFailure());
      if (deadline.aborted) return onTimeout();
      deadline.addEventListener('abort', onTimeout, { once: true });
      void request<BootstrapDTO>('/api/bootstrap', undefined, true, WEB_BOOTSTRAP_REQUEST_MS, deadline, onProgress)
        .then(resolve, reject)
        .finally(() => deadline.removeEventListener('abort', onTimeout));
    });
  };
  const pending = navigator.locks ? navigator.locks.request('arcane-bootstrap', { signal: deadline }, load) : load();
  bootstrapPending = Promise.resolve(pending)
    .then((payload) => {
      isolated = payload.local_tools === false;
      return payload;
    })
    .catch((error) => {
      if (deadline?.aborted) throw connectionFailure(error);
      throw error;
    })
    .finally(() => { bootstrapPending = undefined; });
  return bootstrapPending;
}

export function syncJourneyRevision(mode: JourneyMode, payload: JourneySessionPayloadDTO) {
  if (payload.revision_token) journeyRevisions.set(mode, payload.revision_token);
}

async function journeySession(mode: JourneyMode) {
  const payload = await request<JourneySessionPayloadDTO>(`/api/journey/session?mode=${encodeURIComponent(mode)}`, undefined, true);
  syncJourneyRevision(mode, payload);
  return payload;
}

async function journeyCommand(path: string, payload: { mode: JourneyMode } & Record<string, unknown>) {
  const mode = payload.mode;
  if (isolated && !journeyRevisions.has(mode)) await journeySession(mode);
  const revision = journeyRevisions.get(mode);
  const result = await request<JourneySessionPayloadDTO>(`/api/journey/${path}`, {
    method: 'POST',
    headers: revision ? { 'If-Match': revision } : undefined,
    body: JSON.stringify(payload),
  }, true);
  if (result.revision_token) journeyRevisions.set(mode, result.revision_token);
  return result;
}

export const api = {
  bootstrap,
  getRulesReference: () => request<RulesReferenceDTO>('/api/rules/reference', undefined, true).catch(error => {
    if (error instanceof ApiNotFound) return null;
    throw error;
  }),
  practiceChronicles: (history: PracticeCommand[], command?: PracticeCommand) =>
    request<PracticeDTO>('/api/chronicles/practice', {
      method: 'POST', body: JSON.stringify({ version: PRACTICE_VERSION, history, command }),
    }, true),
  deleteAccount: () => request<void>('/api/account/delete', { method: 'POST' }, true),
  updateSettings: (settings: Partial<UserSettingsDTO>) =>
    request<UserSettingsDTO>('/api/settings', {
      method: 'POST',
      body: JSON.stringify(settings),
    }, true),
  startNewRun: (seed?: number) =>
    request<SessionPayloadDTO>('/api/run/new', {
      method: 'POST',
      body: JSON.stringify(seed !== undefined ? { seed } : {}),
    }),
  getCurrentRun: () => request<SessionPayloadDTO>('/api/run/current', undefined, true),
  migrateLegacyRun: () => request<SessionPayloadDTO>('/api/run/migrate-legacy', { method: 'POST' }),
  abandonRun: () => request<{ abandoned: boolean }>('/api/run/abandon', { method: 'POST' }),
  pickDraft: (power_id: string) =>
    request<SessionPayloadDTO>('/api/run/draft', {
      method: 'POST',
      body: JSON.stringify({ power_id }),
    }),
  equipPowers: (power_ids: string[]) =>
    request<SessionPayloadDTO>('/api/run/equip', {
      method: 'POST',
      body: JSON.stringify({ power_ids }),
    }),
  submitAction: (action: ActionDTO) =>
    request<SessionPayloadDTO>('/api/match/action', {
      method: 'POST',
      body: JSON.stringify(action),
    }, true),
  nextHand: () => request<SessionPayloadDTO>('/api/match/next-hand', { method: 'POST' }, true),
  continueAfterMatch: () =>
    request<SessionPayloadDTO>('/api/match/continue', { method: 'POST' }, true),
  rerollReward: () =>
    request<SessionPayloadDTO>('/api/run/reward/reroll', { method: 'POST' }),
  claimReward: (power_id: string | null, replace_power_id?: string | null) =>
    request<SessionPayloadDTO>('/api/run/reward/claim', {
      method: 'POST',
      body: JSON.stringify({ power_id, replace_power_id: replace_power_id ?? null }),
    }),
  chooseEvent: (choice_id: string, replace_power_id?: string | null) =>
    request<SessionPayloadDTO>('/api/run/event/choose', {
      method: 'POST',
      body: JSON.stringify({ choice_id, replace_power_id: replace_power_id ?? null }),
    }),
  getAiLab: () => request<AiLabDTO>('/api/ai/lab'),
  runAiEval: (params: { archetype: string; opponent: string; pairs: number; seed: number }) =>
    request<AiEvaluationDTO>('/api/ai/evaluate', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  getPowerLabCatalog: () => request<{ conditions: import('../types/game').PowerLabConditionDTO[] }>('/api/powers/catalog', undefined, true),
  startPowerLab: (params: import('../types/game').PowerLabStart) =>
    duelRequest('powers', 'start', { method: 'POST', body: JSON.stringify(params) }),
  getLabCatalog: () => labRequest<LabCatalogDTO>('catalog'),
  getGrimoireCatalog: () => request<GrimoireCatalog>('/api/grimoire/catalog', undefined, true),
  startGrimoire: async (params: GrimoireStart, replaceUnreadable = false) => {
    if (isolated && !grimoireRevision) await duelRequest('grimoire', 'session');
    return duelRequest('grimoire', 'start', {
      method: 'POST',
      headers: grimoireRevision ? { 'If-Match': grimoireRevision } : undefined,
      body: JSON.stringify({ ...params, ...(replaceUnreadable && { replace_unreadable: true }) }),
    });
  },
  getDuelSession: (surface: DuelSurface) => duelRequest(surface, 'session'),
  startDuel: (params: { seed?: number; p0_powers?: string[]; opponent_archetype?: string }) =>
    duelRequest('duel', 'start', { method: 'POST', body: JSON.stringify(params) }),
  startLabSession: (params: Record<string, unknown>) =>
    labRequest<LabSessionPayloadDTO>('start', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  submitDuelAction: (surface: DuelSurface, action: ActionDTO, decisionToken?: string) =>
    duelRequest(surface, 'action', {
      method: 'POST',
      body: JSON.stringify({ ...action, decision_token: decisionToken }),
    }),
  nextDuelHand: (surface: DuelSurface, handNumber: number, decisionToken?: string, reservePower?: string) =>
    duelRequest(surface, 'next-hand', { method: 'POST', body: JSON.stringify({
      hand_number: handNumber, decision_token: decisionToken, reserve_power: reservePower,
    }) }),
  restartLabSession: (seed?: number) =>
    labRequest<LabSessionPayloadDTO>('restart', {
      method: 'POST',
      body: JSON.stringify(seed !== undefined ? { seed } : {}),
    }),
  switchLabVariant: (variant_id: string) =>
    labRequest<LabSessionPayloadDTO>('switch-variant', {
      method: 'POST',
      body: JSON.stringify({ variant_id }),
    }),
  getLabTelemetry: () => labRequest<LabTelemetrySummaryDTO>('telemetry'),
  resetLabTelemetry: () => labRequest<{ cleared: boolean }>('telemetry/reset', { method: 'POST' }),
  getJourneyOverview: () => request<JourneyOverviewDTO>('/api/journey/overview', undefined, true),
  getJourneyRecords: () => request<ExpeditionRecordsDTO>('/api/journey/records', undefined, true),
  getJourneySession: journeySession,
  startNewJourney: (seed?: number, mode: JourneyMode = 'expedition', replaceUnreadable = false) =>
    journeyCommand('new', { seed, mode, ...(replaceUnreadable && { replace_unreadable: true }) }),
  abandonJourney: (mode: JourneyMode = 'expedition') =>
    journeyCommand('abandon', { mode }),
  pickJourneyCore: (core_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('starter/core', { core_id, mode }),
  pickJourneyStarterDraft: (power_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('starter/draft', { power_id, mode }),
  travelJourneyMap: (node_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('map/travel', { node_id, mode }),
  declineJourneyChallenge: (mode: JourneyMode = 'expedition') =>
    journeyCommand('prep/decline-challenge', { mode }),
  updateJourneyLoadout: (grimoire_formation?: string[], equipped_artifacts?: string[], mode: JourneyMode = 'expedition') =>
    journeyCommand('prep/loadout', { grimoire_formation: grimoire_formation ?? null, equipped_artifacts: equipped_artifacts ?? null, mode }),
  sellJourneyPower: (power_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('prep/sell-power', { power_id, mode }),
  sellJourneyArtifact: (artifact_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('prep/sell-artifact', { artifact_id, mode }),
  buyJourneyPrepService: (service_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('prep/service', { service_id, mode }),
  startJourneyDuel: (wager_id?: string | null, mode: JourneyMode = 'expedition') =>
    journeyCommand('prep/start-duel', { wager_id: wager_id ?? null, mode }),
  submitJourneyAction: (action: ActionDTO, decisionToken?: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('match/action', { ...action, decision_token: decisionToken ?? null, mode }),
  continueJourneyNextHand: (
    hand_number: number,
    decisionToken?: string,
    reserve_power?: string,
    mode: JourneyMode = 'expedition',
  ) => journeyCommand('match/next-hand', {
    hand_number, decision_token: decisionToken ?? null, reserve_power: reserve_power ?? null, mode,
  }),
  finishJourneyMatch: (mode: JourneyMode = 'expedition') =>
    journeyCommand('match/continue', { mode }),
  claimJourneyReward: (offer_id: string, branch_upgrade_id?: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('reward/claim', { offer_id, branch_upgrade_id: branch_upgrade_id ?? null, mode }),
  rerollJourneyReward: (mode: JourneyMode = 'expedition') =>
    journeyCommand('reward/reroll', { mode }),
  skipJourneyReward: (mode: JourneyMode = 'expedition') =>
    journeyCommand('reward/skip', { mode }),
  buyJourneyMerchant: (offer_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('merchant/buy', { offer_id, mode }),
  rerollJourneyMerchant: (mode: JourneyMode = 'expedition') =>
    journeyCommand('merchant/reroll', { mode }),
  sellMerchantPower: (power_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('merchant/sell-power', { power_id, mode }),
  sellMerchantArtifact: (artifact_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('merchant/sell-artifact', { artifact_id, mode }),
  leaveJourneyMerchant: (mode: JourneyMode = 'expedition') =>
    journeyCommand('merchant/leave', { mode }),
  chooseJourneyEvent: (choice_id: string, mode: JourneyMode = 'expedition') =>
    journeyCommand('event/choose', { choice_id, mode }),
  advanceJourneyAct: (mode: JourneyMode = 'expedition') =>
    journeyCommand('act/advance', { mode }),
  concludeJourneyExpedition: (mode: JourneyMode = 'expedition') =>
    journeyCommand('act/conclude', { mode }),
};
