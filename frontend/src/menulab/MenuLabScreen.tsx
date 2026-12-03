import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import type { BootstrapDTO, JourneyOverviewDTO } from '../types/game';
import { LegacyMainMenu } from './LegacyMainMenu';
import { useReducedMotionFlag } from './hooks';
import { PROPOSALS } from './types';
import type { ProposalId, ProposalMeta } from './types';
import { useMenuModel } from './useMenuModel';
import './menulab.css';

const ProposalA = lazy(() => import('./proposalA/ProposalA'));
const ProposalB = lazy(() => import('./proposalB/ProposalB'));
const ProposalC = lazy(() => import('./proposalC/ProposalC'));

interface Props {
  bootstrap: BootstrapDTO;
  journeyOverview: JourneyOverviewDTO | null;
  busy: boolean;
  animationSpeed: 'normal' | 'fast' | 'reduced';
  onPlayExpedition: (forceNew?: boolean) => void;
  onPlayChronicle: () => void;
  onPlayGrimoire: () => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
  onOpenDevHub: () => void;
  onExitLab: () => void;
}

const STORAGE_KEY = 'arcane-menulab-proposal';

function readInitialProposal(): ProposalId {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('p');
    if (fromUrl && PROPOSALS.some((p) => p.id === fromUrl)) return fromUrl as ProposalId;
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    if (stored && PROPOSALS.some((p) => p.id === stored)) return stored as ProposalId;
  } catch {
    // storage may be unavailable; fall through to the first proposal
  }
  return 'a';
}

function readChromeFlag(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('chrome') !== '0';
  } catch {
    return true;
  }
}

/**
 * Isolated art-direction laboratory for the main menu (Goal 07.2A).
 * Route: `/?view=menulab&p=a|b|c|current` (add `&chrome=0` to hide the switcher for captures).
 * It never replaces the official menu and it owns no gameplay state.
 */
export const MenuLabScreen: React.FC<Props> = (props) => {
  const { animationSpeed, onExitLab, ...menuInput } = props;
  const [proposal, setProposal] = useState<ProposalId>(readInitialProposal);
  const [chromeVisible, setChromeVisible] = useState<boolean>(readChromeFlag);
  const reducedMotion = useReducedMotionFlag(animationSpeed === 'reduced');
  const model = useMenuModel(menuInput);

  const select = useCallback((id: ProposalId) => {
    setProposal(id);
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, proposal);
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'menulab');
      url.searchParams.set('p', proposal);
      window.history.replaceState(null, '', url);
    } catch {
      // non-fatal: URL sync is a convenience for sharing a proposal link
    }
  }, [proposal]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const t = ev.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const idx = Number(ev.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < PROPOSALS.length) {
        select(PROPOSALS[idx].id);
      } else if (ev.key === 'h' || ev.key === 'H') {
        setChromeVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select]);

  const active = useMemo<ProposalMeta>(() => PROPOSALS.find((p) => p.id === proposal) ?? PROPOSALS[1], [proposal]);

  return (
    <div
      className={`ml-host${reducedMotion ? ' ml-reduced' : ''}`}
      data-testid="menu-lab"
      data-proposal={proposal}
    >
      <Suspense fallback={<div className="ml-loading" role="status">Carregando proposta...</div>}>
        {proposal === 'current' && <LegacyMainMenu {...menuInput} />}
        {proposal === 'a' && <ProposalA model={model} reducedMotion={reducedMotion} />}
        {proposal === 'b' && <ProposalB model={model} reducedMotion={reducedMotion} />}
        {proposal === 'c' && <ProposalC model={model} reducedMotion={reducedMotion} />}
      </Suspense>

      {chromeVisible ? (
        <nav className="ml-bar" aria-label="Laboratório de direção de arte" data-testid="menu-lab-bar">
          <span className="ml-bar-label">Goal 07.2A</span>
          <div className="ml-bar-tabs" role="group" aria-label="Propostas de menu">
            {PROPOSALS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                className="ml-tab"
                aria-pressed={p.id === proposal}
                title={`${p.name} - ${p.tagline} (tecla ${i + 1})`}
                data-testid={`menu-lab-tab-${p.id}`}
                onClick={() => select(p.id)}
              >
                <span className="ml-tab-key">{i + 1}</span>
                {p.id === 'current' ? 'Atual' : `${p.shortLabel} · ${p.name.split(' ').slice(-1)[0]}`}
              </button>
            ))}
          </div>
          <button type="button" className="ml-bar-btn" onClick={() => setChromeVisible(false)} title="Ocultar barra (tecla H)">
            Ocultar
          </button>
          <button type="button" className="ml-bar-btn" onClick={onExitLab} data-testid="menu-lab-exit" title="Voltar ao menu oficial">
            Sair
          </button>
          <span className="ml-bar-name" aria-live="polite">
            {active.name}
          </span>
        </nav>
      ) : (
        <button
          type="button"
          className="ml-peek"
          onClick={() => setChromeVisible(true)}
          aria-label="Mostrar barra do laboratório (tecla H)"
          data-testid="menu-lab-peek"
        />
      )}
    </div>
  );
};

export default MenuLabScreen;
