/** Loaded only by disposable QA and explicit staging builds. */
import { accessToken, currentWebOwner } from './webAuth';
type Signal = 'navigation' | 'api' | 'reconnect' | 'guide_start' | 'guide_complete' | 'guide_skip' | 'rules_open';
type Surface = 'portal' | 'journey' | 'combat' | 'practice' | 'rules';
export type QaStatus = 'ok' | 'network' | 'timeout' | 'server_error' | 'client_error' | 'invalid_response' | 'started' | 'failed';
type Observation = { id: string; signal: Signal; surface: Surface; status: QaStatus; ms?: number; attempt?: string };

const local = import.meta.env.MODE === 'qa';
const endpoint = local ? '/api/qa/telemetry' : '/api/analytics-stage/batch';
const statusEndpoint = local ? endpoint : '/api/analytics-stage/status';
let admittedOwner: string | undefined;
const batchSize = 16;
const waiting: Observation[] = [];
let setup: Promise<void> | undefined;
let enabled: boolean | undefined;
let flushing = false;
let timer: number | undefined;
let accepted = 0;

function id() {
  return crypto.randomUUID().replaceAll('-', '');
}

function schedule() {
  if (enabled && waiting.length && timer === undefined && !flushing) {
    timer = window.setTimeout(() => { void flush(); }, 1000);
  }
}

async function flush(leaving = false) {
  window.clearTimeout(timer);
  timer = undefined;
  if (!enabled || (!leaving && flushing) || !waiting.length) return;
  if (leaving) {
    while (waiting.length) {
      const events = waiting.splice(0, batchSize);
      if (local) {
        const body = JSON.stringify({ events });
        void fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
          .catch(() => {});
      } else {
        void post(events, true);
      }
    }
    return;
  }
  flushing = true;
  const events = waiting.splice(0, batchSize);
  try {
    await post(events);
  } finally {
    flushing = false;
    schedule();
  }
}

async function post(events: Observation[], critical = false) {
  const body = JSON.stringify({ events });
  for (let i = 0; i < (critical ? 2 : 1); i += 1) {
    try {
      const token = local ? undefined : await accessToken();
      if (!local && (!token || currentWebOwner() !== admittedOwner)) {
        enabled = false;
        waiting.length = 0;
        return;
      }
      const response = await fetch(endpoint, {
        method: 'POST', headers: { ...(token && { Authorization: 'Bearer ' + token }), 'Content-Type': 'application/json' },
        body, signal: AbortSignal.timeout(2000), keepalive: critical,
      });
      if (response.ok || response.status < 500) return;
    } catch {
      // A single replay of a critical marker retains the same event ID.
    }
  }
}

function configure() {
  setup ??= (async () => {
    const token = local ? undefined : await accessToken();
    if (!local && !token) return;
    admittedOwner = local ? undefined : currentWebOwner();
    return fetch(statusEndpoint, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
      cache: 'no-store', signal: AbortSignal.timeout(2000),
    });
  })()
    .then(async result => {
      if (!result) {
        setup = undefined;
        return;
      }
      enabled = result.ok && (await result.json()).enabled === true;
      if (!enabled) return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') void flush(true);
      });
      window.addEventListener('pagehide', () => { void flush(true); });
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      if (navigation) {
        const record = () => {
          if (navigation.domInteractive > 0) mark('navigation', 'portal', 'ok', navigation.domInteractive);
        };
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', record, { once: true });
        } else record();
      }
    })
    .catch(() => { enabled = false; })
    .finally(() => {
      if (!enabled) waiting.length = 0;
      schedule();
    });
}

export function mark(signal: Signal, surface: Surface, status: QaStatus = 'ok', ms?: number, attempt?: string) {
  try {
    configure();
    if (enabled === false || accepted >= 240 || waiting.length >= 48) return;
    if (ms !== undefined && (!Number.isFinite(ms) || ms < 0 || ms > 86_400_000)) return;
    const event = { id: id(), signal, surface, status, ms: ms === undefined ? undefined : Math.round(ms), attempt };
    accepted += 1;
    if (signal === 'reconnect') {
      void setup?.then(async () => {
        if (enabled) await post([event], true);
      });
      return;
    }
    waiting.push(event);
    schedule();
  } catch {
    // Telemetry must never change the outcome of a player interaction.
  }
}

export function qaSurface(path: string): Surface | undefined {
  if (path === '/api/bootstrap') return 'portal';
  if (path.startsWith('/api/grimoire/')) return 'combat';
  if (path.startsWith('/api/journey/match/') || path === '/api/journey/prep/start-duel') return 'combat';
  if (path.startsWith('/api/journey/')) return 'journey';
  if (path === '/api/chronicles/practice') return 'practice';
  if (path === '/api/rules/reference') return 'rules';
}

export function qaRetry(): string | undefined {
  try { return id(); } catch { return undefined; }
}

const attemptKey = 'arcane-qa-telemetry-attempt';

export function qaAttempt(start = false): string | undefined {
  if (!enabled) return undefined;
  try {
    if (start) {
      const attempt = id();
      sessionStorage.setItem(attemptKey, attempt);
      return attempt;
    }
    return sessionStorage.getItem(attemptKey) ?? undefined;
  } catch {
    return undefined;
  }
}

export function forgetQaAttempt() {
  try { sessionStorage.removeItem(attemptKey); } catch { /* Browser storage is optional. */ }
}
