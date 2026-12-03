import type { AuthError } from '@supabase/auth-js';

export const webBuild = import.meta.env.MODE === 'web';
export const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
export const googleEnabled = import.meta.env.VITE_WEB_GOOGLE_ENABLED === '1';

const ACCOUNT_UNAVAILABLE = 'Não foi possível acessar a conta. Tente novamente.';
const CLOSED_SESSION_ERRORS = new Set([
  'session_expired', 'user_not_found', 'refresh_token_not_found',
]);
let client: Promise<import('@supabase/auth-js').GoTrueClient> | undefined;
let owner: string | undefined;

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
  if (error) throw new Error(ACCOUNT_UNAVAILABLE);
  return data.session;
}

export async function accessToken() {
  const current = await session();
  if (owner && owner !== current?.user.id) {
    throw new Error('A sessão mudou. Atualize a página para continuar.');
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

export async function startVisitor(captchaToken?: string) {
  const start = async () => {
    if (await accessToken()) return;
    const { data, error } = await (await auth()).signInAnonymously({ options: { captchaToken } });
    if (error || !data.session) throw new Error('Não foi possível iniciar como visitante. Tente novamente.');
    owner = data.session.user.id;
  };
  await (navigator.locks ? navigator.locks.request('arcane-web-visitor', start) : start());
}

export async function connectGoogle(anonymous: boolean) {
  await accessToken();
  const sdk = await auth();
  const credentials = { provider: 'google' as const, options: { redirectTo: `${location.origin}/`, skipBrowserRedirect: true } };
  const result = anonymous ? await sdk.linkIdentity(credentials) : await sdk.signInWithOAuth(credentials);
  if (result.error || !result.data.url) throw new Error('Não foi possível abrir o Google. Tente novamente.');
  location.assign(result.data.url);
}

export async function signOut() {
  await accessToken();
  const { error } = await (await auth()).signOut({ scope: 'local' });
  if (error) throw new Error('Não foi possível encerrar a sessão. Tente novamente.');
  location.replace('/');
}

export async function clearDeletedAccount() {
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
    ? 'Esta conta Google já pertence a outro perfil. Seu progresso de visitante continua nesta sessão.'
    : 'O Google não confirmou a operação. Você pode tentar novamente.';
}
