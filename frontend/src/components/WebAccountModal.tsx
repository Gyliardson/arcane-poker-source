import { useEffect, useRef, useState, type RefObject } from 'react';
import { AlertIcon, SparkIcon } from './ArcaneIcons';
import { useModalDialog } from './ModalOverlay';
import { api } from '../api/client';
import { clearDeletedAccount, connectGoogle, googleEnabled, signOut, turnstileSiteKey } from '../api/webAuth';
import { useI18n } from '../i18n';
import { translatePlayerError } from '../i18n/playerError';
import type { BootstrapDTO } from '../types/game';

interface Turnstile {
  render(element: HTMLElement, options: {
    sitekey: string;
    language: string;
    theme: 'dark';
    callback: (token: string) => void;
    'error-callback': () => void;
    'expired-callback': () => void;
  }): string;
  remove(id: string): void;
  reset(id: string): void;
}

let loadingWidget: Promise<Turnstile> | undefined;

function loadWidget() {
  return loadingWidget ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      const widget = (window as Window & { turnstile?: Turnstile }).turnstile;
      if (widget) resolve(widget);
      else reject(new Error());
    };
    script.onerror = () => reject(new Error());
    document.head.appendChild(script);
  }).catch((error) => {
    loadingWidget = undefined;
    throw error;
  });
}

export function WebAccountModal({ account, notice, onClose, onPlay, restoreFocus }: {
  account: BootstrapDTO['account'];
  notice?: string | null;
  restoreFocus?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onPlay?: (captchaToken: string) => Promise<void>;
}) {
  const { locale, t } = useI18n();
  const verifyingVisitor = Boolean(onPlay);
  const widgetLanguage = locale === 'es-419' ? 'es' : locale === 'en' ? 'en' : 'pt-br';
  const dialog = useRef<HTMLDialogElement>(null);
  const challenge = useRef<HTMLDivElement>(null);
  const resetWidget = useRef<() => void>(undefined);
  const [error, setError] = useState<{ key: string; cause?: unknown } | null>(notice ? { key: notice } : null);
  const [widgetUnavailable, setWidgetUnavailable] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'signout' | 'delete' | null>(null);
  const [widgetAttempt, setWidgetAttempt] = useState(0);

  useModalDialog(dialog, { restoreFocus });

  useEffect(() => {
    if (!verifyingVisitor || !turnstileSiteKey || !challenge.current) return;
    const element = challenge.current;
    const sitekey = turnstileSiteKey;
    let remove: (() => void) | undefined;
    let cancelled = false;
    setToken('');
    const unavailable = () => {
      if (cancelled) return;
      setToken('');
      setWidgetUnavailable(true);
    };
    void loadWidget().then((widget) => {
      if (cancelled) return;
      const id = widget.render(element, {
        sitekey, theme: 'dark', language: widgetLanguage,
        callback: (nextToken) => {
          if (cancelled) return;
          setWidgetUnavailable(false);
          setToken(nextToken);
        },
        'error-callback': unavailable,
        'expired-callback': () => { if (!cancelled) setToken(''); },
      });
      resetWidget.current = () => widget.reset(id);
      remove = () => widget.remove(id);
    }).catch(unavailable);
    return () => {
      cancelled = true;
      resetWidget.current = undefined;
      remove?.();
    };
  }, [verifyingVisitor, widgetAttempt, widgetLanguage]);

  const act = async (operation: () => Promise<void>) => {
    if (busy) return;
    setError(null);
    setWidgetUnavailable(false);
    setBusy(true);
    try {
      await operation();
    } catch (failure) {
      setError({ key: 'account.operationFailed', cause: failure });
      if (onPlay) {
        setToken('');
        resetWidget.current?.();
      }
    } finally {
      setBusy(false);
    }
  };

  const errorText = widgetUnavailable ? t('account.verificationUnavailable')
    : error && translatePlayerError(t, error.cause, error.key);

  return (
    <dialog ref={dialog} className="modal-card web-account vh-account-dialog vh-brass-clasp" aria-labelledby="web-account-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <div className="web-account-inner">
        <header className="vh-account-head">
          <span className="sanctuary-modal-emblem" aria-hidden="true">
            <SparkIcon size={18} />
          </span>
          <h2 id="web-account-title">{onPlay ? t('account.playAsGuest') : t('portal.account')}</h2>
        </header>
        {onPlay ? (
          <>
            <p>{googleEnabled ? t('account.guestProgress') : t('account.guestProgressThisBrowser')}</p>
            <div ref={challenge} className="vh-account-challenge-well" />
            <button type="button" className="btn btn-primary" disabled={!token || busy}
              onClick={() => void act(() => onPlay(token))}>{t('account.continue')}</button>
            {errorText && !token && <button type="button" className="btn btn-secondary" disabled={busy}
              onClick={() => { setError(null); setWidgetUnavailable(false); setWidgetAttempt((n) => n + 1); }}>
              {t('account.retryVerification')}
            </button>}
          </>
        ) : (
          <>
            {account === 'visitor' && <p>{googleEnabled ? t('account.guestWithLink') : t('account.guestOnThisBrowser')}</p>}
            {account === 'registered' && <p>{t('account.signedIn')}</p>}
            {account === 'none' && <p>{googleEnabled ? t('account.choosePortalOrSignIn') : t('account.choosePortal')}</p>}
            {!googleEnabled && account !== 'registered' && <p>{t('account.googleUnavailable')}</p>}
            {confirm === 'signout' && <p className="vh-account-confirm-note">{googleEnabled ? t('account.guestSignOutWithLink') : t('account.guestSignOut')}</p>}
            {confirm === 'delete' && (
              <p className="vh-account-danger-note">
                <AlertIcon size={15} />
                <span>{t('account.deleteConsequence')}</span>
              </p>
            )}
            <div className="web-account-actions">
              {!confirm && googleEnabled && account !== 'registered' && <button type="button" className="btn btn-primary" disabled={busy}
                onClick={() => void act(() => connectGoogle(account === 'visitor'))}>
                {account === 'visitor' ? t('account.linkGoogle') : t('account.signInWithGoogle')}
              </button>}
              {!confirm && account !== 'none' && <button type="button" className="btn btn-secondary" disabled={busy}
                onClick={() => account === 'visitor' ? setConfirm('signout') : void act(signOut)}>{t('account.signOut')}</button>}
              {!confirm && account !== 'none' && <button type="button" className="btn btn-ghost vh-account-delete-trigger" disabled={busy}
                onClick={() => setConfirm('delete')}>{t('account.deleteAccount')}</button>}
              {confirm && <button type="button" className={`btn ${confirm === 'delete' ? 'vh-btn-crimson' : 'btn-primary'}`} disabled={busy}
                onClick={() => void act(confirm === 'signout' ? signOut : async () => {
                  await api.deleteAccount();
                  await clearDeletedAccount();
                })}>{confirm === 'delete' ? t('account.confirmDelete') : t('account.confirmSignOut')}</button>}
              {confirm && <button type="button" className="btn btn-secondary" disabled={busy}
                onClick={() => setConfirm(null)}>{t('account.cancel')}</button>}
            </div>
            <details className="vh-account-details">
              <summary>{t('account.aboutWebBeta')}</summary>
              <p>{t('account.gameSummary')}</p>
              <ul>
                <li><a href="/about.html">{t('account.privacyCreditsFeedback')}</a></li>
              </ul>
            </details>
          </>
        )}
        {busy && <p role="status" className="vh-account-status">{t('account.awaitingConfirmation')}</p>}
        {errorText && <p role="alert" className="vh-account-error">{errorText}</p>}
        <button type="button" className="btn btn-secondary" data-dialog-focus disabled={busy} onClick={onClose}>{t('account.close')}</button>
      </div>
    </dialog>
  );
}
