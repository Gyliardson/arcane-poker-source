import { useI18n } from '../i18n';
import { ModalOverlay } from './ModalOverlay';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { version as productVersion } from '../../package.json';
import './readingModal.css';
import { api } from '../api/client';
import type { BootstrapDTO, PowerCatalogItem, PowerCategory, RulesReferenceDTO } from '../types/game';
import { ArchetypeEmblem, CheckIcon, CloseIcon, CodexIcon } from './ArcaneIcons';
import { VisualRulesGuide } from './codex/VisualRulesGuide';
import { PowerCard } from './PowerCard';

interface Props {
  bootstrap: BootstrapDTO;
  onClose: () => void;
  initialTab?: CodexTab;
}

const tabs = ['powers', 'rules', 'unlocks'] as const;
type CodexTab = typeof tabs[number];

const categories = ['all', 'manipulation', 'information', 'protection', 'interference'] as const;

export const CodexModal: React.FC<Props> = ({ bootstrap, onClose, initialTab = 'powers' }) => {
  const { t } = useI18n();
  const [tab, setTab] = useState<CodexTab>(initialTab);
  const [reference, setReference] = useState<RulesReferenceDTO | null>();
  const [referenceFailed, setReferenceFailed] = useState(false);
  const [referenceAttempt, setReferenceAttempt] = useState(0);
  const tabId = useId();
  useEffect(() => {
    if (tab !== 'rules' || reference !== undefined) return;
    let active = true;
    setReferenceFailed(false);
    void api.getRulesReference().then(result => {
      if (active) setReference(result);
    }).catch(() => {
      if (active) setReferenceFailed(true);
    });
    return () => { active = false; };
  }, [tab, reference, referenceAttempt]);
  const content = useRef<HTMLDivElement>(null);
  const [catFilter, setCatFilter] = useState<'all' | PowerCategory>('all');
  const [expandedPowers, setExpandedPowers] = useState<PowerCatalogItem[] | null>(null);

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
  useEffect(() => { if (content.current) content.current.scrollTop = 0; }, [tab, catFilter]);

  return (
    <ModalOverlay
      className="sanctuary-modal-backdrop"
      aria-labelledby="codex-modal-title"
      dismissOnBackdrop
      onDismiss={onClose}
      data-testid="codex-modal"
    >
      <div
        className="modal-card codex-modal-card sanctuary-modal vh-brass-clasp anim-modal-enter reading-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sanctuary-modal-header">
          <div className="sanctuary-modal-title-group">
            <span className="sanctuary-modal-emblem" aria-hidden="true">
              <CodexIcon size={20} />
            </span>
            <div>
              <h2 id="codex-modal-title" tabIndex={-1} data-dialog-focus className="sanctuary-modal-title">
                {t('codex.title', { count: totalCount })}
              </h2>
              <p className="sanctuary-modal-sub">
                {t('codex.subtitle', { version: bootstrap.game_version || productVersion, rules: bootstrap.rules_version })}
              </p>
            </div>
          </div>

          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <span>{t('codex.close')}</span>
            <CloseIcon size={13} />
          </button>
        </header>

        <div className="codex-tab-bar" role="tablist" aria-label={t('codex.sections')} onKeyDown={event => {
          const index = tabs.indexOf(tab);
          const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
            : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
            : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
          if (next === null) return;
          event.preventDefault();
          setTab(tabs[next]);
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
        }}>
          {tabs.map(key => (
            <button key={key} type="button" role="tab" id={tabId + key} aria-controls={tabId + 'content'}
              aria-selected={tab === key} tabIndex={tab === key ? 0 : -1}
              className={`codex-tab-btn ${tab === key ? 'is-active' : ''}`}
              onClick={() => setTab(key)}>
              {key === 'powers' ? t('codex.catalog', { count: totalCount }) : key === 'rules' ? t('codex.rules')
                : t('codex.unlocks', { unlocked: unlockedCount, total: bootstrap.unlocks.length })}
            </button>
          ))}
        </div>

        {tab === 'powers' && (
            <div className="codex-filter-row" role="group" aria-label={t('codex.filter')}>
              {categories.map((category) => {
                const count =
                  category === 'all'
                    ? totalCount
                    : catalogPowers.filter((p) => p.category === category).length;
                return (
                  <button
                    key={category}
                    type="button"
                    className={`codex-filter-pill ${catFilter === category ? 'is-active' : ''}`}
                    aria-pressed={catFilter === category}
                    onClick={() => setCatFilter(category)}
                  >
                    <span>{category === 'all' ? t('codex.all') : t('game.school.' + category)}</span>
                    <span className="codex-filter-count tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>
        )}

        <div ref={content} className="reading-modal-scroll codex-scroll" role="tabpanel" id={tabId + 'content'}
          aria-labelledby={tabId + tab} tabIndex={0}>
        {tab === 'powers' && (
          <>
            <div className="codex-summary-strip">{t('codex.summary')}</div>
            <div className="cards-grid-3">
              {filteredPowers.map((p) => (
                <PowerCard
                  key={p.id}
                  power={p}
                  badgeText={
                    p.isStrategicOnly
                      ? t('codex.journey')
                      : p.unlocked
                      ? t('codex.available')
                      : t('codex.unlockable')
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
            {reference ? (
              <VisualRulesGuide reference={reference} />
            ) : reference === undefined && (
              <section className="codex-rules-block" data-testid="codex-hand-reference">
                <h3>{t('onboarding.referenceTitle')}</h3>
                {referenceFailed ? (
                  <button type="button" className="btn btn-secondary btn-sm"
                    onClick={() => setReferenceAttempt(attempt => attempt + 1)}>{t('app.retry')}</button>
                ) : <p role="status">{t('onboarding.referenceLoading')}</p>}
              </section>
            )}

            <section className="codex-rules-block">
              <h3>{t('codex.essentials')}</h3>
              <ul className="codex-rules-list">
                <li>{t('codex.win')}</li>
                <li>{t('codex.sealed')}</li>
                <li>{t('codex.twoPlusThree')}</li>
                <li>{t('codex.priority')}</li>
                <li>{t('codex.grimoire')}</li>
              </ul>

              <details className="codex-advanced-details">
                <summary>{t('codex.advanced')}</summary>
                <ul className="codex-rules-list">
                  <li>{t('codex.omen')}</li>
                  <li>{t('codex.reaction')}</li>
                  <li>{t('codex.silence')}</li>
                  <li>{t('codex.classic')}</li>
                </ul>
              </details>
            </section>

            <section className="codex-rules-block">
              <h3>{t('codex.archetypes')}</h3>
              <div className="codex-archetypes-grid">
                {bootstrap.archetypes.map((a) => (
                  <div key={a.id} className="codex-archetype-row">
                    <ArchetypeEmblem archetypeId={a.id} accentColor={a.accent_color} size={42} />
                    <div>
                      <div className="codex-arch-name" style={{ color: a.accent_color }}>{t('content.archetype.' + a.id + '.name', {}, a.name)}</div>
                      <div className="codex-arch-title">{t('content.archetype.' + a.id + '.title', {}, a.title)}</div>
                      <div className="codex-arch-desc">{t('content.archetype.' + a.id + '.description', {}, a.description)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="codex-rules-block">
              <h3>{t('codex.modifiers')}</h3>
              <div className="codex-modifiers-grid">
                {bootstrap.modifiers.map((m) => (
                  <div key={m.id} className="codex-modifier-row">
                    <strong>{t('content.modifier.' + m.id + '.name', {}, m.name)}</strong>
                    <span>{t('content.modifier.' + m.id + '.description', {}, m.description)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'unlocks' && (
          <div className="codex-unlocks-stack">
            <p className="codex-unlocks-note">
              {t('codex.unlockExplanation')}
            </p>
            {bootstrap.unlocks.map((u) => (
              <div
                key={u.id}
                className={`codex-unlock-row ${u.unlocked ? 'is-unlocked' : ''}`}
              >
                <div>
                  <strong>{t('content.unlock.' + u.id + '.name', {}, u.name)}</strong>
                  <div className="codex-unlock-desc">
                    {t('content.unlock.' + u.id + '.description', {}, u.description)} &middot; <em>{t('codex.unlockCondition', { condition: t('content.unlock.' + u.id + '.condition_text', {}, u.condition_text) })}</em>
                  </div>
                </div>
                <span className={`badge-pill ${u.unlocked ? 'emerald' : ''}`}>
                  {u.unlocked && <CheckIcon size={12} />}
                  <span>{u.unlocked ? t('codex.unlocked') : t('codex.locked')}</span>
                </span>
              </div>
            ))}
          </div>
        )}
        </div>
      </div>
    </ModalOverlay>
  );
};
