import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import type { BootstrapDTO, PowerCatalogItem, PowerCategory } from '../types/game';
import { ArchetypeEmblem, CheckIcon, CloseIcon, CodexIcon } from './ArcaneIcons';
import { PowerCard } from './PowerCard';

interface Props {
  bootstrap: BootstrapDTO;
  onClose: () => void;
}

type CodexTab = 'powers' | 'rules' | 'unlocks';

const CATEGORY_META: { id: 'all' | PowerCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'manipulation', label: 'Manipulação' },
  { id: 'information', label: 'Informação' },
  { id: 'protection', label: 'Proteção' },
  { id: 'interference', label: 'Interferência' },
];

export const CodexModal: React.FC<Props> = ({ bootstrap, onClose }) => {
  const [tab, setTab] = useState<CodexTab>('powers');
  const [catFilter, setCatFilter] = useState<'all' | PowerCategory>('all');
  const [expandedPowers, setExpandedPowers] = useState<PowerCatalogItem[] | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Fetch the complete 18-power catalog used by Expedições, Crônicas e Duelo Independente
  useEffect(() => {
    let active = true;
    api
      .getGrimoireCatalog()
      .then((cat) => {
        if (active && Array.isArray(cat.powers) && cat.powers.length > 0) {
          setExpandedPowers(cat.powers);
        }
      })
      .catch(() => {
        // Fallback silently to bootstrap.powers when catalog endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const catalogPowers = useMemo(() => {
    const classicById = new Map(bootstrap.powers.map((p) => [p.id, p]));
    if (!expandedPowers || expandedPowers.length === 0) {
      return bootstrap.powers.map((p) => ({ ...p, isStrategicOnly: false }));
    }
    return expandedPowers.map((p) => {
      const classic = classicById.get(p.id);
      return {
        ...p,
        unlocked: classic ? classic.unlocked : true,
        isStrategicOnly: !classic,
      };
    });
  }, [bootstrap.powers, expandedPowers]);

  const filteredPowers =
    catFilter === 'all'
      ? catalogPowers
      : catalogPowers.filter((p) => p.category === catFilter);

  const totalCount = catalogPowers.length;
  const unlockedCount = bootstrap.unlocks.filter((u) => u.unlocked).length;

  return (
    <div
      className="modal-backdrop sanctuary-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="codex-modal-title"
      onClick={onClose}
      data-testid="codex-modal"
    >
      <div
        className="modal-card codex-modal-card sanctuary-modal anim-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sanctuary-modal-header">
          <div className="sanctuary-modal-title-group">
            <span className="sanctuary-modal-emblem" aria-hidden="true">
              <CodexIcon size={20} />
            </span>
            <div>
              <h2 id="codex-modal-title" className="sanctuary-modal-title">
                Códice Arcano &mdash; Regras &amp; {totalCount} Poderes
              </h2>
              <p className="sanctuary-modal-sub">
                Jogo v{bootstrap.game_version || '0.5.3'} &middot; Motor v{bootstrap.rules_version} &middot; 5 Fases &middot; Carta Selada &middot; Pôquer 2+3
              </p>
            </div>
          </div>

          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <span>Fechar</span>
            <CloseIcon size={13} />
          </button>
        </header>

        {/* Clean Architectural Navigation Tabs */}
        <div className="codex-tab-bar" role="tablist" aria-label="Seções do Códice">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'powers'}
            className={`codex-tab-btn ${tab === 'powers' ? 'is-active' : ''}`}
            onClick={() => setTab('powers')}
          >
            Catálogo ({totalCount} Poderes)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            className={`codex-tab-btn ${tab === 'rules' ? 'is-active' : ''}`}
            onClick={() => setTab('rules')}
          >
            Regras, Arquétipos e Modificadores
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'unlocks'}
            className={`codex-tab-btn ${tab === 'unlocks' ? 'is-active' : ''}`}
            onClick={() => setTab('unlocks')}
          >
            Desbloqueios Clássicos ({unlockedCount}/{bootstrap.unlocks.length})
          </button>
        </div>

        {tab === 'powers' && (
          <>
            <div className="codex-summary-strip">
              <strong>Ritmo do Duelo:</strong> 5 fases (<em>Abertura &rarr; Flop &rarr; Turn &rarr; River &rarr; Despertar</em>),
              mão de <strong>2 cartas abertas + 1 Carta Selada</strong>, formação <strong>3+1+2</strong> no Grimório e
              Avaliação <strong>2+3</strong> no Showdown. <strong>Foco Arcano</strong> reduz em 1 o custo da próxima Manipulação direta (mín. 1).
            </div>

            <div className="codex-filter-row" role="group" aria-label="Filtrar por escola arcana">
              {CATEGORY_META.map((cf) => {
                const count =
                  cf.id === 'all'
                    ? totalCount
                    : catalogPowers.filter((p) => p.category === cf.id).length;
                return (
                  <button
                    key={cf.id}
                    type="button"
                    className={`codex-filter-pill ${catFilter === cf.id ? 'is-active' : ''}`}
                    aria-pressed={catFilter === cf.id}
                    onClick={() => setCatFilter(cf.id)}
                  >
                    <span>{cf.label}</span>
                    <span className="codex-filter-count tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="cards-grid-3">
              {filteredPowers.map((p) => (
                <PowerCard
                  key={p.id}
                  power={p}
                  badgeText={
                    p.isStrategicOnly
                      ? 'Jornada · 18 Poderes'
                      : p.unlocked
                      ? 'Disponível'
                      : 'Desbloqueável (Clássica)'
                  }
                  badgeClass={p.isStrategicOnly ? 'info' : p.unlocked ? 'synergy' : 'wildcard'}
                  showRulesDetail
                />
              ))}
            </div>
          </>
        )}

        {tab === 'rules' && (
          <div className="codex-rules-stack">
            <section className="codex-rules-block">
              <h3>Essencial do Duelo (5 Fases &amp; Carta Selada)</h3>
              <ul className="codex-rules-list">
                <li><strong>Vitória:</strong> confrontos principais são <strong>Melhor de 5 mãos decisivas</strong> (empates reais não pontuam).</li>
                <li><strong>Carta Selada:</strong> cada duelista recebe 2 cartas abertas + 1 carta selada que desperta no <strong>Despertar</strong> (5ª fase).</li>
                <li><strong>Regra 2+3:</strong> no Showdown, a mão final usa exatamente <strong>2 cartas privadas + 3 comunitárias</strong>.</li>
                <li><strong>Ação e Prioridade:</strong> 1 ação normal por fase (Passar, Concentrar +1 Arcana 1x por mão, ou lançar Poder). Quem fecha a fase em 2º abre a próxima.</li>
                <li><strong>Grimório 3+1+2:</strong> 3 poderes fixos + 1 adaptável ativos na mão e 2 reservas para adaptar entre mãos.</li>
              </ul>

              <details className="codex-advanced-details">
                <summary>Detalhes avançados: Preparo Instantâneo, Reações, Silêncio e Modo Clássico</summary>
                <ul className="codex-rules-list">
                  <li><strong>Presságio (Preparo Instantâneo):</strong> não consome sua ação normal nem transfere prioridade; concede previsão do topo e +1 Foco (respeita Silêncio e limite de poderes por mão).</li>
                  <li><strong>Reação Defensiva (Escudo / Âncora):</strong> pode responder a poderes hostis se você ainda não agiu na fase e não estiver Silenciado.</li>
                  <li><strong>Silêncio:</strong> impede lançar poderes e reações até sua próxima ação normal (ainda permite Passar ou Concentrar).</li>
                  <li><strong>Campanha Clássica (Arquivo &amp; Dev):</strong> preservada em Melhor de 3 a partir do Flop com os 12 poderes originais.</li>
                </ul>
              </details>
            </section>

            <section className="codex-rules-block">
              <h3>Arquétipos Adversários</h3>
              <div className="codex-archetypes-grid">
                {bootstrap.archetypes.map((a) => (
                  <div key={a.id} className="codex-archetype-row">
                    <ArchetypeEmblem archetypeId={a.id} accentColor={a.accent_color} size={42} />
                    <div>
                      <div className="codex-arch-name" style={{ color: a.accent_color }}>{a.name}</div>
                      <div className="codex-arch-title">{a.title}</div>
                      <div className="codex-arch-desc">{a.description}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="codex-rules-block">
              <h3>Modificadores de Mesa</h3>
              <div className="codex-modifiers-grid">
                {bootstrap.modifiers.map((m) => (
                  <div key={m.id} className="codex-modifier-row">
                    <strong>{m.name}</strong>
                    <span>{m.description}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'unlocks' && (
          <div className="codex-unlocks-stack">
            <p className="codex-unlocks-note">
              Estes desbloqueios acompanham a progressão histórica da Campanha Clássica (Arquivo &amp; Dev). Em Expedições, Crônicas e Duelo Independente, o catálogo de 18 poderes é explorado diretamente via Draft, Recompensas e Empório.
            </p>
            {bootstrap.unlocks.map((u) => (
              <div
                key={u.id}
                className={`codex-unlock-row ${u.unlocked ? 'is-unlocked' : ''}`}
              >
                <div>
                  <strong>{u.name}</strong>
                  <div className="codex-unlock-desc">
                    {u.description} &middot; <em>Condição: {u.condition_text}</em>
                  </div>
                </div>
                <span className={`badge-pill ${u.unlocked ? 'emerald' : ''}`}>
                  {u.unlocked && <CheckIcon size={12} />}
                  <span>{u.unlocked ? 'Desbloqueado' : 'Bloqueado'}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
