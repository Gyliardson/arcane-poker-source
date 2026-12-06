import React, { useEffect, useRef, useState } from 'react';
import { ModalOverlay } from './ModalOverlay';
import { ChoicePicker } from './ChoicePicker';
import './readingModal.css';
import { localeDefinitions, supportedLocales, useI18n, type Locale } from '../i18n';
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
  const { t, locale, changeLocale, formatNumber } = useI18n();
  const [languagePending, setLanguagePending] = useState(false);
  const [languageFailed, setLanguageFailed] = useState(false);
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

  const selectLanguage = async (next: Locale) => {
    setLanguagePending(true);
    setLanguageFailed(false);
    const changed = await changeLocale(next);
    if (changed) setSavedNotice(null);
    setLanguageFailed(!changed);
    setLanguagePending(false);
  };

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
    setSavedNotice(saved ? label : t('settings.saveFailed'));
  };

  useEffect(() => {
    const onProfileChange = (e: Event) => {
      const next = (e as CustomEvent<ReadingProfileId>).detail;
      if (next) setReadingProfileId(next);
    };
    window.addEventListener(READING_PROFILE_EVENT, onProfileChange);
    return () => {
      window.removeEventListener(READING_PROFILE_EVENT, onProfileChange);
    };
  }, []);

  const audioChannels = [
    {
      id: 'master',
      label: t('settings.master'),
      value: Math.round(masterVol * 100),
      step: 5,
      testId: 'slider-master-volume',
      onChange: (val: number) => void saveSetting({ master_volume: val / 100 }, t('settings.volumeSaved', { label: t('settings.master'), percent: formatNumber(val / 100, { style: 'percent' }) })),
    },
    {
      id: 'sfx',
      label: t('settings.sfx'),
      value: Math.round(sfxVol * 100),
      step: 5,
      testId: 'slider-sfx-volume',
      onChange: (val: number) => {
        void saveSetting({ sfx_volume: val / 100 }, t('settings.volumeSaved', { label: t('settings.sfx'), percent: formatNumber(val / 100, { style: 'percent' }) }));
        arcaneAudio.play('ui_click', { volume: 0.75, throttleMs: 120 });
      },
    },
    {
      id: 'ambient',
      label: t('settings.ambient'),
      value: Math.round(ambVol * 100),
      step: 5,
      testId: 'slider-ambient-volume',
      onChange: (val: number) => void saveSetting({ ambient_volume: val / 100 }, t('settings.volumeSaved', { label: t('settings.ambient'), percent: formatNumber(val / 100, { style: 'percent' }) })),
    },
    {
      id: 'music',
      label: t('settings.music'),
      value: Math.round(musicVol * 100),
      step: 1,
      testId: 'slider-music-volume',
      onChange: (val: number) => void saveSetting({ music_volume: val / 100 }, t('settings.volumeSaved', { label: t('settings.music'), percent: formatNumber(val / 100, { style: 'percent' }) })),
    },
  ] as const;

  const activeProfile = ORDERED_READING_PROFILES.find((p) => p.id === readingProfileId);

  return (
    <ModalOverlay
      className="sanctuary-modal-backdrop"
      aria-labelledby="settings-modal-title"
      dismissOnBackdrop
      onDismiss={() => {
        arcaneAudio.play('ui_cancel', { volume: 0.7 });
        onClose();
      }}
      data-testid="settings-modal"
    >
      <div
        className="modal-card settings-modal-card sanctuary-modal vh-brass-clasp reading-modal anim-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <header className="sanctuary-modal-header">
          <div className="sanctuary-modal-title-group">
            <span className="sanctuary-modal-emblem" aria-hidden="true">
              <SettingsIcon size={20} />
            </span>
            <div>
              <h2 id="settings-modal-title" tabIndex={-1} data-dialog-focus className="sanctuary-modal-title">{t('settings.title')}</h2>
              <p className="sanctuary-modal-sub">
                {t('settings.subtitle')}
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
              <span>{saveState === 'saving' ? t('settings.saving') : savedNotice ?? t('settings.saved')}</span>
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.75 });
                onClose();
              }}
            >
              <span>{t('settings.close')}</span>
              <CloseIcon size={13} />
            </button>
          </div>
        </header>

        <div className="settings-sections-stack reading-modal-scroll">
          <section className="settings-section">
            <div className="settings-language">
              <span className="settings-section-title">{t('settings.language')}</span>
              <ChoicePicker testId="settings-language" label={t('settings.language')} value={locale}
                disabled={languagePending} onChange={value => void selectLanguage(value as Locale)}
                options={supportedLocales.map(code => ({
                  id: code,
                  lang: code,
                  badge: code === 'pt-BR' ? 'PT' : code === 'es-419' ? 'ES' : 'EN',
                  label: localeDefinitions[code].name,
                }))} />
            </div>
            {languageFailed && <p role="alert">{t('settings.languageFailure')}</p>}
          </section>

          {/* Category 1: Audio & Soundscape */}
          <section
            className={`settings-section ${muted ? 'is-muted' : ''}`}
            data-testid="audio-settings-panel"
            aria-label={t('settings.audio')}
          >
            <div className="settings-section-head">
              <div>
                <h3 className="settings-section-title">{t('settings.audio')}</h3>
                <p className="settings-section-desc">
                  {t('settings.audioDescription')}
                </p>
              </div>
              <div className="settings-audio-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${muted ? 'btn-danger' : 'btn-secondary'}`}
                  aria-pressed={muted}
                  onClick={() => {
                    const nextMuted = !muted;
                    void saveSetting({ muted: nextMuted }, nextMuted ? t('settings.audioMuted') : t('settings.audioUnmuted'));
                    if (!nextMuted) arcaneAudio.play('ui_select', { volume: 0.85 });
                  }}
                  data-testid="btn-settings-mute"
                >
                  {muted ? <VolumeMuteIcon size={15} /> : <VolumeOnIcon size={15} />}
                  <span>{muted ? t('settings.muted') : t('settings.unmuted')}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-arcane btn-sm"
                  disabled={muted}
                  onClick={() => {
                    arcaneAudio.unlock();
                    arcaneAudio.play('turn_yours', { volume: 0.9 });
                    showFeedback(t('settings.audioSample'));
                  }}
                  data-testid="btn-test-audio"
                >
                  <SparkIcon size={13} />
                  <span>{t('settings.test')}</span>
                </button>
              </div>
            </div>

            {muted && (
              <div className="settings-muted-banner">
                {t('settings.mutedHelp')}
              </div>
            )}

            <div className="audio-sliders-grid">
              {audioChannels.map((ch) => (
                <label key={ch.id} className="audio-slider-row">
                  <span className="audio-slider-label">
                    <span>{ch.label}</span>
                    <strong className="tabular-nums">{formatNumber(ch.value / 100, { style: 'percent' })}</strong>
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
                    style={{ '--slider-pct': `${formatNumber(ch.value / 100, { style: 'percent' })}` } as React.CSSProperties}
                    onChange={(e) => ch.onChange(Number(e.target.value))}
                    data-testid={ch.testId}
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Category 2: Pace & Accessibility */}
          <section className="settings-section" aria-label={t('settings.accessibility')}>
            <div className="settings-section-head compact">
              <div>
                <h3 className="settings-section-title">{t('settings.animation')}</h3>
                <p className="settings-section-desc">
                  {t('settings.motionHelp')}
                </p>
              </div>
            </div>

            <div className="settings-choice-row" role="group" aria-label={t('settings.animationSpeed')}>
              {(
                [
                  { id: 'normal', label: t('settings.normal'), hint: t('settings.normalHint') },
                  { id: 'fast', label: t('settings.fast'), hint: t('settings.fastHint') },
                  { id: 'reduced', label: t('settings.reduced'), hint: t('settings.reducedHint') },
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
                      void saveSetting({ animation_speed: sp.id, reduced_motion: sp.id === 'reduced' }, t('settings.motionSaved', { label: sp.label }));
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
            aria-label={t('settings.reading')}
          >
            <div className="settings-section-head compact">
              <div>
                <h3 className="settings-section-title">{t('settings.readingTitle')}</h3>
                <p className="settings-section-desc">
                  {t('settings.readingHelp')}
                </p>
              </div>
            </div>

            <div className="settings-choice-row" role="group" aria-label={t('settings.readingProfile')}>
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
                      showFeedback(t('settings.readingSaved', { label: t('settings.profiles.' + prof.id) }));
                    }}
                    title={t('settings.profileHints.' + prof.id)}
                    data-testid={`settings-reading-${prof.id}`}
                  >
                    <span className="settings-seg-label">{t('settings.profiles.' + prof.id)}</span>
                  </button>
                );
              })}
            </div>
            {activeProfile && (
              <p className="settings-profile-note">{t('settings.profileHints.' + activeProfile.id)}</p>
            )}
          </section>

          {/* Category 4: Opponent AI Policy */}
          {localTools && <section className="settings-section" aria-label={t('settings.aiTitle')}>
            <div className="settings-section-head compact">
              <div>
                <h3 className="settings-section-title">{t('settings.aiTitle')}</h3>
                <p className="settings-section-desc">
                  {t('settings.aiDesc')}
                </p>
              </div>
            </div>

            <div className="settings-choice-row" role="group" aria-label={t('settings.aiGroup')}>
              {(
                [
                  { id: 'auto', label: t('settings.aiAuto') },
                  { id: 'heuristic_fallback', label: t('settings.aiHeuristic') },
                  { id: 'random_baseline', label: t('settings.aiRandom') },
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
                      void saveSetting({ ai_policy_mode: opt.id }, t('settings.aiSaved', { label: opt.label }));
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
                  {t('settings.aiIncompatible', { count: incompatibleModels.length })}
                </span>
              </div>
            )}
          </section>}
        </div>
      </div>
    </ModalOverlay>
  );
};
