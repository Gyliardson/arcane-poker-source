import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { AlertIcon, CloseIcon, PlayIcon } from './ArcaneIcons';
import { useModalDialog } from './ModalOverlay';
import {
  DoorExitIcon,
  GoogleSealIcon,
  GothicPortalCrestArt,
  QuillFeedbackIcon,
  ScrollDocIcon,
  TrashSealIcon,
  resolveAccountTone,
} from './WebAccountArt';
import './webAccountModal.css';
import { api } from '../api/client';
import { loadWidget, widgetLocale } from '../api/turnstile';
import { clearDeletedAccount, connectGoogle, googleEnabled, signOut, turnstileSiteKey } from '../api/webAuth';
import { useI18n } from '../i18n';
import { translatePlayerError } from '../i18n/playerError';
import type { BootstrapDTO } from '../types/game';
import type { PortalKind } from './menu/PortalGateArt';

type TabId = 'session' | 'channels';

export function WebAccountModal({ account, notice, onClose, onPlay, restoreFocus, destinationPortal }: {
  account: BootstrapDTO['account'];
  notice?: string | null;
  restoreFocus?: RefObject<HTMLButtonElement | null>;
  destinationPortal?: PortalKind;
  onClose: () => void;
  onPlay?: (captchaToken: string) => Promise<void>;
}) {
  const { locale, t } = useI18n();
  const verifyingVisitor = Boolean(onPlay);
  const widgetLanguage = widgetLocale(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const challenge = useRef<HTMLDivElement>(null);
  const resetWidget = useRef<() => void>(undefined);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const signOutTriggerRef = useRef<HTMLButtonElement>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const tabSessionRef = useRef<HTMLButtonElement>(null);
  const tabChannelsRef = useRef<HTMLButtonElement>(null);

  const [activeTab, setActiveTab] = useState<TabId>('session');
  const [error, setError] = useState<{ key: string; cause?: unknown } | null>(notice ? { key: notice } : null);
  const [widgetUnavailable, setWidgetUnavailable] = useState(false);
  const [challengeExpired, setChallengeExpired] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'signout' | 'delete' | null>(null);
  const [widgetAttempt, setWidgetAttempt] = useState(0);
  const prevConfirmRef = useRef<'signout' | 'delete' | null>(null);

  useModalDialog(dialog, { restoreFocus });

  // Confirmation focus discipline: focus safe Cancel on open, return to originating trigger on cancel
  useEffect(() => {
    const prev = prevConfirmRef.current;
    prevConfirmRef.current = confirm;
    if (confirm && prev !== confirm) {
      cancelBtnRef.current?.focus({ preventScroll: true });
    } else if (!confirm && prev === 'signout') {
      signOutTriggerRef.current?.focus({ preventScroll: true });
    } else if (!confirm && prev === 'delete') {
      deleteTriggerRef.current?.focus({ preventScroll: true });
    }
  }, [confirm]);

  // Keep Session tab active whenever a confirmation, busy state, or entry mode starts
  useEffect(() => {
    if (confirm || busy || verifyingVisitor) {
      setActiveTab('session');
    }
  }, [confirm, busy, verifyingVisitor]);

  useEffect(() => {
    if (!verifyingVisitor || !turnstileSiteKey || !challenge.current) return;
    const element = challenge.current;
    const sitekey = turnstileSiteKey;
    const useCompactSize = () => element.clientWidth < 300;
    const compact = useCompactSize();
    let remove: (() => void) | undefined;
    let cancelled = false;
    // Turnstile's normal widget is 300px wide. A narrowed altar uses its compact variant.
    const observer = new ResizeObserver(() => {
      if (!cancelled && useCompactSize() !== compact) setWidgetAttempt((attempt) => attempt + 1);
    });
    observer.observe(element);
    setToken('');
    setChallengeExpired(false);
    const unavailable = () => {
      if (cancelled) return;
      setToken('');
      setWidgetUnavailable(true);
    };
    void loadWidget().then((widget) => {
      if (cancelled) return;
      const id = widget.render(element, {
        sitekey,
        theme: 'dark',
        language: widgetLanguage,
        size: compact ? 'compact' : 'normal',
        callback: (nextToken) => {
          if (cancelled) return;
          setWidgetUnavailable(false);
          setChallengeExpired(false);
          setToken(nextToken);
        },
        'error-callback': unavailable,
        'expired-callback': () => {
          if (!cancelled) {
            setToken('');
            setChallengeExpired(true);
          }
        },
      });
      resetWidget.current = () => widget.reset(id);
      remove = () => widget.remove(id);
    }).catch(unavailable);
    return () => {
      cancelled = true;
      observer.disconnect();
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

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (confirm || busy) return;
      const next: TabId =
        event.key === 'Home'
          ? 'session'
          : event.key === 'End'
          ? 'channels'
          : activeTab === 'session'
          ? 'channels'
          : 'session';
      setActiveTab(next);
      (next === 'session' ? tabSessionRef : tabChannelsRef).current?.focus();
    }
  };

  const errorText = widgetUnavailable
    ? t('account.verificationUnavailable')
    : error && translatePlayerError(t, error.cause, error.key);

  const tone = resolveAccountTone(account, verifyingVisitor, confirm);
  const statusBadge = verifyingVisitor
    ? t('account.badgeEntry')
    : account === 'registered'
    ? t('account.badgeRegistered')
    : account === 'visitor'
    ? t('account.badgeVisitor')
    : t('account.badgeNone');

  const identityBody =
    account === 'visitor'
      ? googleEnabled
        ? t('account.guestWithLink')
        : t('account.guestOnThisBrowser')
      : account === 'registered'
      ? t('account.signedIn')
      : googleEnabled
      ? t('account.choosePortalOrSignIn')
      : t('account.choosePortal');

  const destinationLabel =
    destinationPortal === 'chronicle'
      ? t('portal.chronicles')
      : destinationPortal === 'duel'
      ? t('portal.duel')
      : destinationPortal === 'expedition'
      ? t('portal.expedition')
      : null;

  const isVerified = Boolean(token);
  const showRetryChallenge = verifyingVisitor && !isVerified && (Boolean(errorText) || challengeExpired);

  return (
    <dialog
      ref={dialog}
      className={`web-account-altar vh-brass-clasp tone-${tone}`}
      aria-labelledby="web-account-title"
      data-testid="web-account-modal"
      onCancel={(event) => {
        event.preventDefault();
        if (busy) return;
        if (confirm) {
          setError(null);
          setConfirm(null);
        } else {
          onClose();
        }
      }}
    >
      <div className="wa-shell">
        <button
          type="button"
          className="wa-icon-close"
          aria-label={t('account.closeDialogAria')}
          disabled={busy}
          onClick={onClose}
        >
          <CloseIcon size={15} />
        </button>

        {/* Sculpted Gothic Arch Header */}
        <header className="wa-crown">
          <GothicPortalCrestArt tone={tone} />
          <div className="wa-crown-copy">
            <span className={`wa-status-badge tone-${tone}`}>{statusBadge}</span>
            <h2 id="web-account-title" className="wa-title">
              {verifyingVisitor ? t('account.playAsGuest') : t('portal.account')}
            </h2>
          </div>
        </header>

        {/* Segmented Brass Switcher (Account Mode Only) */}
        {!verifyingVisitor && (
          <div className="wa-tabs" role="tablist" aria-label={t('portal.account')}>
            <button
              ref={tabSessionRef}
              id="wa-tab-session"
              type="button"
              role="tab"
              aria-selected={activeTab === 'session'}
              aria-controls="wa-panel-session"
              tabIndex={activeTab === 'session' ? 0 : -1}
              className={`wa-tab ${activeTab === 'session' ? 'is-active' : ''}`}
              disabled={busy}
              onClick={() => setActiveTab('session')}
              onKeyDown={handleTabKeyDown}
            >
              {t('account.tabSession')}
            </button>
            <button
              ref={tabChannelsRef}
              id="wa-tab-channels"
              type="button"
              role="tab"
              aria-selected={activeTab === 'channels'}
              aria-controls="wa-panel-channels"
              tabIndex={activeTab === 'channels' ? 0 : -1}
              className={`wa-tab ${activeTab === 'channels' ? 'is-active' : ''}`}
              disabled={busy || Boolean(confirm)}
              onClick={() => setActiveTab('channels')}
              onKeyDown={handleTabKeyDown}
            >
              {t('account.tabAboutFeedback')}
            </button>
          </div>
        )}

        {/* Main Body */}
        <div className="wa-body">
          {verifyingVisitor ? (
            <div className="wa-entry-altar">
              {destinationLabel && (
                <div className="wa-dest-pill" data-testid="web-account-destination">
                  <PlayIcon size={13} />
                  <span>{t('account.destinationPrefix')}</span>
                  <strong>{destinationLabel}</strong>
                </div>
              )}

              <p className="wa-lead">
                {googleEnabled ? t('account.guestProgress') : t('account.guestProgressThisBrowser')}
              </p>

              <div className="wa-turnstile-pedestal">
                <div ref={challenge} className="wa-turnstile-well" />
                <p className={`wa-prereq ${isVerified ? 'is-ready' : ''}`}>
                  {isVerified
                    ? t('account.prerequisiteReady')
                    : challengeExpired
                    ? t('account.verificationExpired')
                    : t('account.prerequisiteHint')}
                </p>
              </div>

              {errorText && (
                <div role="alert" className="wa-alert">
                  <AlertIcon size={15} />
                  <span>{errorText}</span>
                </div>
              )}

              {busy && (
                <p role="status" className="wa-busy-bar">
                  <span className="wa-busy-dot" aria-hidden="true" />
                  <span>{t('account.awaitingConfirmation')}</span>
                </p>
              )}

              <div className="wa-entry-btns">
                <button
                  type="button"
                  className="btn btn-lg btn-primary wa-full"
                  disabled={!isVerified || busy}
                  onClick={() => onPlay && void act(() => onPlay(token))}
                >
                  {t('account.continue')}
                </button>
                {showRetryChallenge && (
                  <button
                    type="button"
                    className="btn btn-secondary wa-full wa-touch"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setWidgetUnavailable(false);
                      setChallengeExpired(false);
                      setWidgetAttempt((n) => n + 1);
                    }}
                  >
                    {t('account.retryVerification')}
                  </button>
                )}
              </div>
            </div>
          ) : activeTab === 'session' ? (
            <div id="wa-panel-session" role="tabpanel" aria-labelledby="wa-tab-session" className="wa-panel">
              {/* Tier 1: Continuity Deck */}
              <section className={`wa-continuity-deck ${account !== 'none' ? 'vh-mat-felt' : 'wa-deck-dormant'}`}>
                <p className="wa-deck-text">{identityBody}</p>

                {!confirm && googleEnabled && account !== 'registered' && (
                  <button
                    type="button"
                    className="btn btn-lg btn-primary wa-full"
                    disabled={busy}
                    onClick={() => void act(() => connectGoogle(account === 'visitor'))}
                  >
                    <GoogleSealIcon size={16} />
                    <span>{account === 'visitor' ? t('account.linkGoogle') : t('account.signInWithGoogle')}</span>
                  </button>
                )}

                {!googleEnabled && account !== 'registered' && (
                  <p className="wa-unavailable-note">{t('account.googleUnavailable')}</p>
                )}
              </section>

              {errorText && (
                <div role="alert" className="wa-alert">
                  <AlertIcon size={15} />
                  <span>{errorText}</span>
                </div>
              )}

              {busy && (
                <p role="status" className="wa-busy-bar">
                  <span className="wa-busy-dot" aria-hidden="true" />
                  <span>{t('account.awaitingConfirmation')}</span>
                </p>
              )}

              {/* Tier 2: Confirmation Seal OR Recessed Vault Actions */}
              {confirm ? (
                <section className={`wa-confirm-altar ${confirm === 'delete' ? 'vh-mat-velvet is-delete' : 'is-signout'}`}>
                  <div className="wa-confirm-head">
                    <AlertIcon size={16} />
                    <span>
                      {confirm === 'delete' ? t('account.confirmDeleteHeading') : t('account.confirmSignOutHeading')}
                    </span>
                  </div>
                  <p className="wa-confirm-text">
                    {confirm === 'delete'
                      ? t('account.deleteConsequence')
                      : googleEnabled
                      ? t('account.guestSignOutWithLink')
                      : t('account.guestSignOut')}
                  </p>
                  <div className="wa-confirm-row">
                    <button
                      ref={cancelBtnRef}
                      type="button"
                      className="btn btn-secondary wa-touch"
                      disabled={busy}
                      onClick={() => {
                        setError(null);
                        setConfirm(null);
                      }}
                    >
                      {t('account.cancel')}
                    </button>
                    <button
                      type="button"
                      className={`btn wa-touch ${confirm === 'delete' ? 'vh-btn-crimson' : 'btn-primary'}`}
                      disabled={busy}
                      onClick={() => void act(confirm === 'signout' ? signOut : async () => {
                        await api.deleteAccount();
                        await clearDeletedAccount();
                      })}
                    >
                      {confirm === 'delete' ? t('account.confirmDelete') : t('account.confirmSignOut')}
                    </button>
                  </div>
                </section>
              ) : (
                account !== 'none' && (
                  <div>
                    <div className="wa-diamond-rule" aria-hidden="true">
                      <span />
                      <i />
                      <span />
                    </div>
                    <div className="wa-vault-actions">
                      <button
                        ref={signOutTriggerRef}
                        type="button"
                        className="btn btn-secondary wa-touch"
                        disabled={busy}
                        onClick={() => {
                          if (account === 'visitor') {
                            setError(null);
                            setConfirm('signout');
                          } else {
                            void act(signOut);
                          }
                        }}
                      >
                        <DoorExitIcon size={15} />
                        <span>{t('account.signOut')}</span>
                      </button>
                      <button
                        ref={deleteTriggerRef}
                        type="button"
                        className="btn btn-ghost vh-account-delete-trigger wa-touch"
                        disabled={busy}
                        onClick={() => {
                          setError(null);
                          setConfirm('delete');
                        }}
                      >
                        <TrashSealIcon size={15} />
                        <span>{t('account.deleteAccount')}</span>
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          ) : (
            <div id="wa-panel-channels" role="tabpanel" aria-labelledby="wa-tab-channels" className="wa-panel">
              <div className="wa-beta-sheet vh-mat-parchment">
                <span className="wa-parchment-eyebrow">{t('account.aboutWebBeta')}</span>
                <p className="wa-beta-copy">{t('account.gameSummary')}</p>
              </div>

              <nav className="wa-dest-cards" aria-label={t('account.channelsAria')}>
                <a href="/about.html" className="wa-dest-card">
                  <span className="wa-dest-icon" aria-hidden="true">
                    <ScrollDocIcon size={18} />
                  </span>
                  <span className="wa-dest-text">
                    <strong>{t('account.privacyCredits')}</strong>
                    <small>{t('account.privacyCreditsDesc')}</small>
                  </span>
                </a>

                <a href="/feedback?from=account" className="wa-dest-card is-feedback">
                  <span className="wa-dest-icon" aria-hidden="true">
                    <QuillFeedbackIcon size={18} />
                  </span>
                  <span className="wa-dest-text">
                    <strong>{t('portal.feedback')}</strong>
                    <small>{t('account.feedbackDesc')}</small>
                  </span>
                </a>
              </nav>
            </div>
          )}
        </div>

        {/* Calm Footer with Quick Links + Reachable Close */}
        <footer className="wa-footer">
          {!verifyingVisitor && activeTab === 'session' && (
            <nav className="wa-quick-links" aria-label={t('account.channelsAria')}>
              <a href="/about.html">{t('account.privacyCredits')}</a>
              <span aria-hidden="true">·</span>
              <a href="/feedback?from=account">{t('portal.feedback')}</a>
            </nav>
          )}
          <button
            type="button"
            className="btn btn-secondary wa-touch wa-close-btn"
            data-dialog-focus
            disabled={busy}
            onClick={onClose}
          >
            {t('account.close')}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
