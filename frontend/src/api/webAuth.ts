import type { AuthError } from '@supabase/auth-js';
import { clearOnboarding } from '../onboarding/progress';
import { PlayerMessageError } from '../i18n/playerError';

export const webBuild = import.meta.env.MODE === 'web';
export const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
export const googleEnabled = import.meta.env.VITE_WEB_GOOGLE_ENABLED === '1';

const CLOSED_SESSION_ERRORS = new Set([
  'session_expired', 'user_not_found', 'refresh_token_not_found',
]);
let client: Promise<import('@supabase/auth-js').GoTrueClient> | undefined;
let owner: string | undefined;

export const currentWebOwner = () => owner;

function auth() {
  return client ??= import('@supabase/auth-js').then(({ GoTrueClient }) => {
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    return new GoTrueClient({
      url: `${import.meta.env.VITE_SUPABASE_URL}/auth/v1`,
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      storageKey: 'arcane-web-account',
      flowType: 'pkce',
      fetch: (input, init) => fetch(input, {
        ...init,
        signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
      }),
    });
  });
}

async function session() {
  const { data, error } = await (await auth()).getSession();
  if (error) throw new PlayerMessageError('app.accountUnavailable');
  return data.session;
}

export async function accessToken() {
  const current = await session();
  if (owner && owner !== current?.user.id) {
    throw new PlayerMessageError('app.sessionChanged');
  }
  if (current) owner = current.user.id;
  return current?.access_token;
}

function isClosedSession(error: AuthError) {
  return error.name === 'AuthSessionMissingError' || CLOSED_SESSION_ERRORS.has(error.code ?? '');
}

export async function renewRejectedSession(rejectedToken: string, deadline?: AbortSignal) {
  const current = await session();
  deadline?.throwIfAborted();
  if (!current || current.user.id !== owner) {
    location.replace('/');
    return;
  }
  if (current.access_token !== rejectedToken) return current.access_token;

  const sdk = await auth();
  const { data, error } = await sdk.refreshSession();
  deadline?.throwIfAborted();
  if (data.session?.user.id === current.user.id) return data.session.access_token;
  if (error && !isClosedSession(error)) return;

  const { data: latest, error: readError } = await sdk.getSession();
  deadline?.throwIfAborted();
  if (readError && !isClosedSession(readError)) return;
  if (latest.session?.user.id === current.user.id) {
    if (latest.session.access_token !== rejectedToken) return latest.session.access_token;
    await sdk.signOut({ scope: 'local' });
  }
  deadline?.throwIfAborted();
  location.replace('/');
}

function withVisitorLock<T>(start: () => Promise<T>, signal?: AbortSignal) {
  return navigator.locks ? navigator.locks.request('arcane-web-visitor', { signal }, start) : start();
}

async function createVisitor(captchaToken?: string) {
  const { data, error } = await (await auth()).signInAnonymously({ options: { captchaToken } });
  if (error || !data.session) throw new PlayerMessageError('app.visitorFailed');
  return data.session;
}

export async function startVisitor(captchaToken?: string) {
  await withVisitorLock(async () => {
    if (await accessToken()) return;
    owner = (await createVisitor(captchaToken)).user.id;
  });
}

export async function feedbackSession(rejected?: { owner: string; token: string }) {
  let current = await session();
  if (rejected && current?.user.id === rejected.owner && current.access_token === rejected.token) {
    const { data, error } = await (await auth()).refreshSession();
    if (error && !isClosedSession(error)) throw new PlayerMessageError('app.accountUnavailable');
    current = data.session;
  }
  return current ? { owner: current.user.id, token: current.access_token } : null;
}

export function startFeedbackVisitor(captchaToken: string) {
  return withVisitorLock(async () => {
    const current = await session();
    if (current && current.user.is_anonymous !== true) throw new PlayerMessageError('app.sessionChanged');
    const visitor = current ?? await createVisitor(captchaToken);
    return { owner: visitor.user.id, token: visitor.access_token };
  }, AbortSignal.timeout(15_000));
}

export async function connectGoogle(anonymous: boolean) {
  await accessToken();
  const sdk = await auth();
  const credentials = { provider: 'google' as const, options: { redirectTo: `${location.origin}/`, skipBrowserRedirect: true } };
  const result = anonymous ? await sdk.linkIdentity(credentials) : await sdk.signInWithOAuth(credentials);
  if (result.error || !result.data.url) throw new PlayerMessageError('app.googleFailed');
  location.assign(result.data.url);
}

export async function signOut() {
  await accessToken();
  const { error } = await (await auth()).signOut({ scope: 'local' });
  if (error) throw new PlayerMessageError('app.signOutFailed');
  location.replace('/');
}

export async function clearDeletedAccount() {
  if (owner) clearOnboarding(owner);
  await (await auth()).signOut({ scope: 'local' });
  location.replace('/');
}

export function consumeOAuthError() {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const code = url.searchParams.get('error_code') ?? fragment.get('error_code');
  if (!code && !url.searchParams.has('error') && !fragment.has('error')) return null;
  for (const key of ['error', 'error_code', 'error_description', 'code']) url.searchParams.delete(key);
  url.hash = '';
  history.replaceState(null, '', url);
  return code === 'identity_already_exists' || code === 'email_exists'
    ? 'account.googleAlreadyLinked'
    : 'account.googleNotConfirmed';
}
