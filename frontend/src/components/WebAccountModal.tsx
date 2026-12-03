import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { clearDeletedAccount, connectGoogle, googleEnabled, signOut, turnstileSiteKey } from '../api/webAuth';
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

export function WebAccountModal({ account, notice, onClose, onPlay }: {
  account: BootstrapDTO['account'];
  notice?: string | null;
  onClose: () => void;
  onPlay?: (captchaToken: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const challenge = useRef<HTMLDivElement>(null);
  const resetWidget = useRef<() => void>(undefined);
  const [error, setError] = useState(notice ?? null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'signout' | 'delete' | null>(null);
  const [widgetAttempt, setWidgetAttempt] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (!onPlay || !turnstileSiteKey || !challenge.current) return;
    const element = challenge.current;
    const sitekey = turnstileSiteKey;
    let remove: (() => void) | undefined;
    let cancelled = false;
    const unavailable = () => {
      setToken('');
      setError('Não foi possível carregar a verificação. Tente novamente.');
    };
    void loadWidget().then((widget) => {
      if (cancelled) return;
      const id = widget.render(element, {
        sitekey, theme: 'dark', language: 'pt-br', callback: setToken,
        'error-callback': unavailable, 'expired-callback': () => setToken(''),
      });
      resetWidget.current = () => widget.reset(id);
      remove = () => widget.remove(id);
    }).catch(() => { if (!cancelled) unavailable(); });
    return () => {
      cancelled = true;
      resetWidget.current = undefined;
      remove?.();
    };
  }, [onPlay, widgetAttempt]);

  const act = async (operation: () => Promise<void>) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await operation();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível concluir. Tente novamente.');
      if (onPlay) {
        setToken('');
        resetWidget.current?.();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialog} className="modal-card web-account" aria-labelledby="web-account-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <div className="web-account-inner">
        <h2 id="web-account-title">{onPlay ? 'Jogar como visitante' : 'Conta'}</h2>
        {onPlay ? (
          <>
            <p>Seu progresso fica associado a este navegador até você vincular uma conta.</p>
            <div ref={challenge} />
            <button type="button" className="btn btn-primary" disabled={!token || busy}
              onClick={() => void act(() => onPlay(token))}>Continuar</button>
            {error && !token && <button type="button" className="btn btn-secondary" disabled={busy}
              onClick={() => { setError(null); setWidgetAttempt((n) => n + 1); }}>Tentar verificação novamente</button>}
          </>
        ) : (
          <>
            {account === 'visitor' && <p>Você está jogando como visitante. Vincule o Google para retomar seu progresso em outros dispositivos.</p>}
            {account === 'registered' && <p>Sua conta está conectada. Entre com ela em outro dispositivo para retomar seu progresso.</p>}
            {account === 'none' && <p>Escolha um portal para jogar como visitante ou entre para retomar o progresso da sua conta.</p>}
            {!googleEnabled && account !== 'registered' && <p>A entrada com Google está indisponível neste ambiente.</p>}
            {confirm === 'signout' && <p>Ao sair como visitante, você perde o acesso a este progresso. Vincule o Google antes de sair para poder retomá-lo.</p>}
            {confirm === 'delete' && <p>Isso exclui a conta, as jornadas, os recordes e as preferências salvas. A exclusão é permanente.</p>}
            <div className="web-account-actions">
              {!confirm && googleEnabled && account !== 'registered' && <button type="button" className="btn btn-primary" disabled={busy}
                onClick={() => void act(() => connectGoogle(account === 'visitor'))}>
                {account === 'visitor' ? 'Vincular Google' : 'Entrar com Google'}
              </button>}
              {!confirm && account !== 'none' && <button type="button" className="btn btn-secondary" disabled={busy}
                onClick={() => account === 'visitor' ? setConfirm('signout') : void act(signOut)}>Sair</button>}
              {!confirm && account !== 'none' && <button type="button" className="btn btn-ghost" disabled={busy}
                onClick={() => setConfirm('delete')}>Excluir conta e dados</button>}
              {confirm && <button type="button" className="btn btn-primary" disabled={busy}
                onClick={() => void act(confirm === 'signout' ? signOut : async () => {
                  await api.deleteAccount();
                  await clearDeletedAccount();
                })}>{confirm === 'delete' ? 'Confirmar exclusão' : 'Confirmar saída'}</button>}
              {confirm && <button type="button" className="btn btn-secondary" disabled={busy}
                onClick={() => setConfirm(null)}>Cancelar</button>}
            </div>
            <details>
              <summary>Sobre a beta web</summary>
              <p>Arcane Poker é um jogo tático sem apostas nem dinheiro real.</p>
              <ul>
                <li><a href="/about.html">Privacidade, créditos e feedback</a></li>
              </ul>
            </details>
          </>
        )}
        {busy && <p role="status">Aguarde a confirmação do servidor.</p>}
        {error && <p role="alert">{error}</p>}
        <button type="button" className="btn btn-secondary" autoFocus disabled={busy} onClick={onClose}>Fechar</button>
      </div>
    </dialog>
  );
}
