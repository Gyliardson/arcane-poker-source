import React, { useEffect, useRef, useState } from 'react';
import { arcaneAudio } from '../audio/AudioEngine';
import {
  ORDERED_READING_PROFILES,
  READING_PROFILE_EVENT,
  resolveActiveReadingProfileId,
  setActiveReadingProfileId,
  type ReadingProfileId,
} from '../config/cognitiveTiming';
import type { IncompatibleModelNoticeDTO, UserSettingsDTO } from '../types/game';
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  SettingsIcon,
  SparkIcon,
  VolumeMuteIcon,
  VolumeOnIcon,
} from './ArcaneIcons';

interface Props {
  settings: UserSettingsDTO;
  incompatibleModels?: IncompatibleModelNoticeDTO[];
  localTools?: boolean;
  onUpdate: (patch: Partial<UserSettingsDTO>) => Promise<boolean>;
  onClose: () => void;
}

export const SettingsModal: React.FC<Props> = ({
  settings,
  incompatibleModels = [],
  localTools = true,
  onUpdate,
  onClose,
}) => {
  const masterVol = settings.master_volume ?? 0.85;
  const sfxVol = settings.sfx_volume ?? 0.90;
  const ambVol = settings.ambient_volume ?? 0.35;
  const musicVol = settings.music_volume ?? 0.28;
  const muted = Boolean(settings.muted);
  const [readingProfileId, setReadingProfileId] = useState<ReadingProfileId>(() =>
    resolveActiveReadingProfileId(),
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'failed'>('saved');
  const noticeRevision = useRef(0);

  const showFeedback = (label: string) => {
    noticeRevision.current += 1;
    setSaveState('saved');
    setSavedNotice(label);
  };

  const saveSetting = async (patch: Partial<UserSettingsDTO>, label: string) => {
    const revision = ++noticeRevision.current;
    setSaveState('saving');
    const saved = await onUpdate(patch);
    if (revision !== noticeRevision.current) return;
    setSaveState(saved ? 'saved' : 'failed');
    setSavedNotice(saved ? label : 'Alteração não salva');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        arcaneAudio.play('ui_cancel', { volume: 0.7 });
        onClose();
      }
    };
    const onProfileChange = (e: Event) => {
      const next = (e as CustomEvent<ReadingProfileId>).detail;
      if (next) setReadingProfileId(next);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(READING_PROFILE_EVENT, onProfileChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(READING_PROFILE_EVENT, onProfileChange);
    };
  }, [onClose]);

  const audioChannels = [
    {
      id: 'master',
      label: 'Volume Geral',
      value: Math.round(masterVol * 100),
      step: 5,
      testId: 'slider-master-volume',
      onChange: (val: number) => void saveSetting({ master_volume: val / 100 }, `Volume geral: ${val}%`),
    },
    {
      id: 'sfx',
      label: 'Efeitos Sonoros (SFX)',
      value: Math.round(sfxVol * 100),
      step: 5,
      testId: 'slider-sfx-volume',
      onChange: (val: number) => {
        void saveSetting({ sfx_volume: val / 100 }, `Efeitos sonoros: ${val}%`);
        arcaneAudio.play('ui_click', { volume: 0.75, throttleMs: 120 });
      },
    },
    {
      id: 'ambient',
      label: 'Ambientação Arcana',
      value: Math.round(ambVol * 100),
      step: 5,
      testId: 'slider-ambient-volume',
      onChange: (val: number) => void saveSetting({ ambient_volume: val / 100 }, `Ambientação: ${val}%`),
    },
    {
      id: 'music',
      label: 'Música Atmosférica',
      value: Math.round(musicVol * 100),
      step: 1,
      testId: 'slider-music-volume',
      onChange: (val: number) => void saveSetting({ music_volume: val / 100 }, `Música: ${val}%`),
    },
  ] as const;

  const activeProfile = ORDERED_READING_PROFILES.find((p) => p.id === readingProfileId);

  return (
    <div
      className="modal-backdrop sanctuary-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
      data-testid="settings-modal"
    >
      <div
        className="modal-card settings-modal-card sanctuary-modal anim-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <header className="sanctuary-modal-header">
          <div className="sanctuary-modal-title-group">
            <span className="sanctuary-modal-emblem" aria-hidden="true">
              <SettingsIcon size={20} />
            </span>
            <div>
              <h2 id="settings-modal-title" className="sanctuary-modal-title">Configurações</h2>
              <p className="sanctuary-modal-sub">
                Preferências aplicadas imediatamente e salvas no seu perfil local.
              </p>
            </div>
          </div>

          <div className="sanctuary-modal-head-actions">
            <span
              className={`settings-save-pill ${savedNotice ? 'is-live' : ''}`}
              role="status"
              aria-live="polite"
              data-testid="settings-save-feedback"
            >
              {saveState === 'saved' && <CheckIcon size={12} />}
              {saveState === 'failed' && <AlertIcon size={12} />}
              <span>{saveState === 'saving' ? 'Salvando…' : savedNotice ?? 'Salvo automaticamente'}</span>
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.75 });
                onClose();
              }}
            >
              <span>Fechar</span>
              <CloseIcon size={13} />
            </button>
          </div>
        </header>

        <div className="settings-sections-stack">
          {/* Category 1: Audio & Soundscape */}
          <section
            className={`settings-section ${muted ? 'is-muted' : ''}`}
            data-testid="audio-settings-panel"
            aria-label="Áudio e Ambientação Sonora"
          >
            <div className="settings-section-head">
              <div>
                <h3 className="settings-section-title">Áudio e Ambientação Sonora</h3>
                <p className="settings-section-desc">
                  Controle independente para cartas, poderes, atmosfera dos domínios e música de duelo.
                </p>
              </div>
              <div className="settings-audio-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${muted ? 'btn-danger' : 'btn-secondary'}`}
                  aria-pressed={muted}
                  onClick={() => {
                    const nextMuted = !muted;
                    void saveSetting({ muted: nextMuted }, nextMuted ? 'Áudio silenciado' : 'Áudio reativado');
                    if (!nextMuted) arcaneAudio.play('ui_select', { volume: 0.85 });
                  }}
                  data-testid="btn-settings-mute"
                >
                  {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
                  <span>{muted ? 'Silenciado' : 'Som Ativo'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-arcane btn-sm"
                  disabled={muted}
                  onClick={() => {
                    arcaneAudio.unlock();
                    arcaneAudio.play('turn_yours', { volume: 0.9 });
                    showFeedback('Sinal sonoro reproduzido');
                  }}
                  data-testid="btn-test-audio"
                >
                  <SparkIcon size={13} />
                  <span>Testar</span>
                </button>
              </div>
            </div>

            {muted && (
              <div className="settings-muted-banner">
                Todos os canais de áudio estão silenciados. Clique em <strong>Silenciado</strong> para restaurar os controles.
              </div>
            )}

            <div className="audio-sliders-grid">
              {audioChannels.map((ch) => (
                <label key={ch.id} className="audio-slider-row">
                  <span className="audio-slider-label">
                    <span>{ch.label}</span>
                    <strong className="tabular-nums">{ch.value}%</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={ch.step}
                    value={ch.value}
                    aria-label={ch.label}
                    disabled={muted}
                    className="audio-slider"
                    style={{ '--slider-pct': `${ch.value}%` } as React.CSSProperties}
                    onChange={(e) => ch.onChange(Number(e.target.value))}
                    data-testid={ch.testId}
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Category 2: Pace & Accessibility */}
          <section className="settings-section" aria-label="Movimento e Acessibilidade">
            <div className="settings-section-head compact">
              <div>
                <h3 className="settings-section-title">Animações e Movimento Reduzido</h3>
                <p className="settings-section-desc">
                  Em <strong>Movimento Reduzido</strong>, animações CSS são desativadas e resumos permanecem legíveis até sua próxima ação.
                </p>
              </div>
            </div>

            <div className="settings-choice-row" role="group" aria-label="Velocidade das animações">
              {(
                [
                  { id: 'normal', label: 'Normal', hint: 'Ritmo cerimonial padrão' },
                  { id: 'fast', label: 'Rápida', hint: 'Transições ágeis' },
                  { id: 'reduced', label: 'Movimento Reduzido', hint: '0 animações · leitura fixa' },
                ] as const
              ).map((sp) => {
                const active = settings.animation_speed === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    className={`settings-seg-btn ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => {
                      arcaneAudio.play('ui_click', { volume: 0.75 });
                      void saveSetting({ animation_speed: sp.id, reduced_motion: sp.id === 'reduced' }, `Modo de animação · ${sp.label}`);
                    }}
                  >
                    <span className="settings-seg-label">{sp.label}</span>
                    <span className="settings-seg-hint">{sp.hint}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Category 3: Reading Pace */}
          <section
            className="settings-section"
            data-testid="reading-profile-settings-panel"
            aria-label="Ritmo de Leitura"
          >
            <div className="settings-section-head compact">
              <div>
                <h3 className="settings-section-title">Ritmo de Leitura no Duelo</h3>
                <p className="settings-section-desc">
                  Ajusta o tempo de permanência dos avisos no modo Normal. Durante o duelo, use <kbd>P</kbd> (pausar), <kbd>Passo &gt;</kbd> e <kbd>Espaço</kbd> (avançar).
                </p>
              </div>
            </div>

            <div className="settings-choice-row" role="group" aria-label="Perfil de leitura">
              {ORDERED_READING_PROFILES.map((prof) => {
                const active = readingProfileId === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    className={`settings-seg-btn ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => {
                      arcaneAudio.play('ui_click', { volume: 0.75 });
                      setActiveReadingProfileId(prof.id);
                      setReadingProfileId(prof.id);
                      showFeedback(`Ritmo de leitura · ${prof.name}`);
                    }}
                    title={prof.description}
                    data-testid={`settings-reading-${prof.id}`}
                  >
                    <span className="settings-seg-label">{prof.name}</span>
                  </button>
                );
              })}
            </div>
            {activeProfile && (
              <p className="settings-profile-note">{activeProfile.description}</p>
            )}
          </section>

          {/* Category 4: Opponent AI Policy */}
          {localTools && <section className="settings-section" aria-label="Política dos Adversários">
            <div className="settings-section-head compact">
              <div>
                <h3 className="settings-section-title">Política dos Adversários</h3>
                <p className="settings-section-desc">
                  Por padrão, o jogo utiliza os modelos treinados (PPO) por arquétipo com fallback seguro.
                </p>
              </div>
            </div>

            <div className="settings-choice-row" role="group" aria-label="Política de IA">
              {(
                [
                  { id: 'auto', label: 'Automático (PPO)' },
                  { id: 'heuristic_fallback', label: 'Fallback Heurístico' },
                  { id: 'random_baseline', label: 'Baseline Aleatório' },
                ] as const
              ).map((opt) => {
                const active = settings.ai_policy_mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`settings-seg-btn ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => {
                      arcaneAudio.play('ui_click', { volume: 0.75 });
                      void saveSetting({ ai_policy_mode: opt.id }, `Adversários · ${opt.label}`);
                    }}
                  >
                    <span className="settings-seg-label">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {incompatibleModels.length > 0 && (
              <div className="settings-alert-box">
                <AlertIcon size={15} />
                <span>
                  {incompatibleModels.length} checkpoint(s) PPO de regras anteriores foram isolados com segurança; o modo Automático usa o Fallback Heurístico até novo treino em v1.1.0.
                </span>
              </div>
            )}
          </section>}
        </div>
      </div>
    </div>
  );
};
