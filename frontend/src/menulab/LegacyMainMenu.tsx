import React, { useState } from 'react';
import { HUD_SPRITES, POWER_MEDALLIONS_MD, SCENE_SPRITES } from '../assets/pixelAssets';
import type { BootstrapDTO, CardDTO, JourneyOverviewDTO } from '../types/game';
import {
  ChevronsRightIcon,
  CodexIcon,
  LabChartIcon,
  PlayIcon,
  SettingsIcon,
  SparkIcon,
  SwordCrossIcon,
} from '../components/ArcaneIcons';
import { PlayingCard } from '../components/PlayingCard';

interface Props {
  bootstrap: BootstrapDTO;
  journeyOverview: JourneyOverviewDTO | null;
  busy: boolean;
  onPlayExpedition: (forceNew?: boolean) => void;
  onPlayChronicle: () => void;
  onPlayGrimoire: () => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
  onOpenDevHub: () => void;
}

const SHOWCASE_ACE: CardDTO = {
  id: 51,
  code: 'AS',
  rank: 14,
  rank_label: 'A',
  suit: 'S',
  suit_symbol: 'S',
  label: 'A♠',
};

const SHOWCASE_KING: CardDTO = {
  id: 37,
  code: 'KH',
  rank: 13,
  rank_label: 'K',
  suit: 'H',
  suit_symbol: 'H',
  label: 'K♥',
};

const SCHOOLS_SHOWCASE = [
  { id: 'manipulation', name: 'Manipulação', sprite: POWER_MEDALLIONS_MD.reescrever_destino },
  { id: 'information', name: 'Informação', sprite: POWER_MEDALLIONS_MD.olho_arcano },
  { id: 'protection', name: 'Proteção', sprite: POWER_MEDALLIONS_MD.escudo_arcano },
  { id: 'interference', name: 'Interferência', sprite: POWER_MEDALLIONS_MD.silencio },
] as const;

/**
 * Historical Goal 07.1 main menu preserved strictly inside the Dev Menu Lab for visual reference.
 * Its CSS horizontal alignment root-cause bug was fixed in overhaul.css (`align-items: center`).
 */
export const LegacyMainMenu: React.FC<Props> = ({
  bootstrap,
  journeyOverview,
  busy,
  onPlayExpedition,
  onPlayChronicle,
  onPlayGrimoire,
  onOpenCodex,
  onOpenSettings,
  onOpenDevHub,
}) => {
  const unlockedPowers = bootstrap.powers.filter((x) => x.unlocked).length;
  const activeExp = journeyOverview?.expedition ?? null;
  const activeChron = journeyOverview?.chronicle ?? null;
  const rec = journeyOverview?.records;
  const [hoveredMode, setHoveredMode] = useState<'expedition' | 'chronicle' | 'grimoire' | null>(null);

  return (
    <div
      className={`menu-screen menu-v2 ${hoveredMode ? `focus-${hoveredMode}` : ''}`}
      data-testid="legacy-main-menu"
    >
      <div className="menu-sanctuary-shell anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />
        <div className="menu-ambient-glow" aria-hidden="true" />

        <img
          src={SCENE_SPRITES.tableSigil}
          alt=""
          aria-hidden="true"
          className="menu-sanctuary-sigil"
          width={384}
          height={384}
          draggable={false}
        />

        <header className="menu-top-ribbon">
          <div className="menu-world-crest">
            <span className="menu-world-dot" aria-hidden="true" />
            <span>Os Domínios do Véu</span>
            <span className="menu-world-sep" aria-hidden="true">&middot;</span>
            <span>5 Fases</span>
            <span className="menu-world-sep" aria-hidden="true">&middot;</span>
            <span>Carta Selada</span>
            <span className="menu-world-sep" aria-hidden="true">&middot;</span>
            <span>Pôquer 2+3</span>
          </div>

          <nav className="menu-secondary-actions" aria-label="Utilitários">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenCodex}>
              <CodexIcon size={15} />
              <span>Códice ({unlockedPowers}/{bootstrap.powers.length})</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenSettings}>
              <SettingsIcon size={15} />
              <span>Configurações</span>
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenDevHub}>
              <LabChartIcon size={15} />
              <span>Arquivo &amp; Dev</span>
            </button>
          </nav>
        </header>

        <main className="menu-portal-stage">
          <div className="menu-portal-left">
            <div className="menu-brand-lockup anim-stagger-1">
              <div className="menu-crest-pedestal">
                <img
                  src={HUD_SPRITES.brandCrest}
                  alt=""
                  aria-hidden="true"
                  className="menu-crest-hero"
                  width={64}
                  height={64}
                  draggable={false}
                />
              </div>
              <div>
                <div className="menu-kicker">Tabuleiro dos Selos Partidos</div>
                <h1 className="menu-title">Arcane Poker</h1>
              </div>
            </div>

            <p className="menu-subtitle anim-stagger-2">
              Desbrave mapas cartográficos ramificados, molde seu grimório 3+1+2 com relíquias e pactos, e manipule o
              destino em duelos arcanos de cinco fases.
            </p>

            <div className="menu-mode-portals anim-stagger-3">
              <div className="menu-featured-row">
                <button
                  type="button"
                  className="mode-portal-card portal-expedition"
                  disabled={busy}
                  onClick={() => onPlayExpedition(false)}
                  onMouseEnter={() => setHoveredMode('expedition')}
                  onMouseLeave={() => setHoveredMode(null)}
                >
                  <div className="portal-icon-socket gold">
                    <PlayIcon size={18} />
                  </div>
                  <div className="portal-copy">
                    <div className="portal-eyebrow">
                      <span>Jornada Roguelike Principal</span>
                      {activeExp && <span className="portal-active-pill">Em curso · Ato {activeExp.act_number}</span>}
                    </div>
                    <strong className="portal-title">
                      {activeExp ? `Continuar Expedição (Ato ${activeExp.act_number})` : 'Expedições'}
                    </strong>
                    <span className="portal-desc">
                      Mapas procedurais por atos, eventos do Véu, relíquias, Empório e recordes pessoais.
                    </span>
                  </div>
                  <span className="portal-cta-arrow" aria-hidden="true">
                    <ChevronsRightIcon size={18} />
                  </span>
                </button>

                {activeExp && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm menu-new-exp-btn"
                    disabled={busy}
                    onClick={() => onPlayExpedition(true)}
                  >
                    <SparkIcon size={13} />
                    <span>Nova Expedição</span>
                  </button>
                )}
              </div>

              <div className="menu-companion-grid">
                <button
                  type="button"
                  className="mode-portal-card portal-chronicle"
                  disabled={busy}
                  onClick={onPlayChronicle}
                  onMouseEnter={() => setHoveredMode('chronicle')}
                  onMouseLeave={() => setHoveredMode(null)}
                >
                  <div className="portal-head-compact">
                    <div className="portal-icon-socket cyan">
                      <SparkIcon size={16} />
                    </div>
                    <span className="portal-eyebrow-compact">
                      {activeChron ? 'Travessia Ativa' : 'Campanha Guiada · 3 Atos'}
                    </span>
                  </div>
                  <strong className="portal-title-sm">
                    {activeChron ? 'Continuar Crônicas' : 'Crônicas · A Primeira Travessia'}
                  </strong>
                  <span className="portal-desc-sm">
                    Percurso autoral pelos três domínios para reunir os Selos Partidos.
                  </span>
                </button>

                <button
                  type="button"
                  className="mode-portal-card portal-duel"
                  disabled={busy}
                  onClick={onPlayGrimoire}
                  onMouseEnter={() => setHoveredMode('grimoire')}
                  onMouseLeave={() => setHoveredMode(null)}
                >
                  <div className="portal-head-compact">
                    <div className="portal-icon-socket brass">
                      <SwordCrossIcon size={16} />
                    </div>
                    <span className="portal-eyebrow-compact">Confronto Direto · MD5</span>
                  </div>
                  <strong className="portal-title-sm">Duelo Independente</strong>
                  <span className="portal-desc-sm">
                    Monte seu grimório 3+1+2 sob medida e desafie qualquer arquétipo.
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div className="menu-diorama-stage anim-stagger-2" aria-hidden="true">
            <img
              src={HUD_SPRITES.candleArcane}
              alt=""
              width={36}
              height={104}
              className="menu-diorama-candle anim-candle"
              draggable={false}
            />

            <div className="menu-altar-disc">
              <div className="menu-altar-ring-outer" />
              <div className="menu-altar-ring-inner" />

              <div className="menu-card-fan">
                <div className="menu-fan-card c1">
                  <PlayingCard card={SHOWCASE_ACE} size="md" />
                </div>
                <div className="menu-fan-card c2">
                  <PlayingCard card={SHOWCASE_KING} size="md" />
                </div>
                <div className="menu-fan-card c3-sealed">
                  <PlayingCard card={null} faceDown sealed sealedImminent size="md" />
                </div>
              </div>

              <div className="menu-altar-caption">2 Abertas + 1 Carta Selada</div>
            </div>

            <div className="menu-schools-row">
              {SCHOOLS_SHOWCASE.map((sc) => (
                <div key={sc.id} className={`menu-school-seal school-${sc.id}`}>
                  <img src={sc.sprite} width={32} height={32} alt="" className="pixel-art" draggable={false} />
                  <span>{sc.name}</span>
                </div>
              ))}
            </div>
          </div>
        </main>

        <footer className="menu-chronicle-ledger tabular-nums anim-stagger-4">
          <div className="ledger-cell">
            <span className="ledger-val">{rec?.best_acts_completed ?? 0}</span>
            <span className="ledger-lbl">Recorde de Atos</span>
          </div>
          <div className="ledger-cell">
            <span className="ledger-val">{rec?.total_duels_won ?? 0}</span>
            <span className="ledger-lbl">Duelos Vencidos</span>
          </div>
          <div className="ledger-cell">
            <span className="ledger-val">{rec?.best_win_streak ?? 0}</span>
            <span className="ledger-lbl">Maior Sequência</span>
          </div>
          <div className="ledger-cell">
            <span className="ledger-val">{rec?.total_bosses_defeated ?? 0}</span>
            <span className="ledger-lbl">Guardiões Derrotados</span>
          </div>
          <div className="ledger-cell">
            <span className="ledger-val">
              {rec?.voluntary_completions ?? 0} / {rec?.chronicles_completed ?? 0}
            </span>
            <span className="ledger-lbl">Retiradas / Crônicas</span>
          </div>
        </footer>
      </div>
    </div>
  );
};
