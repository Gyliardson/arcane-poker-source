import React from 'react';
import { useI18n } from '../i18n';
import type { EventPillState } from '../utils/stepEventFormatters';
import { PowerSigil } from './PowerSigil';
import { ShieldIcon, SparkIcon } from './ArcaneIcons';

interface Props {
  callout: EventPillState;
  isPlayingBack: boolean;
  onSkip: () => void;
  exiting?: boolean;
  compact?: boolean;
  inlineSkip?: boolean;
}

export const SpellCastCallout: React.FC<Props> = ({
  callout,
  isPlayingBack,
  onSkip,
  exiting = false,
  compact = false,
  inlineSkip = false,
}) => {
  const { t } = useI18n();
  const isMirrorCopy =
    callout.sourcePowerId === 'espelho' &&
    callout.powerId &&
    callout.powerId !== 'espelho';

  const anchorClass =
    callout.actorSide === 'opponent'
      ? 'side-opponent'
      : callout.actorSide === 'player'
      ? 'side-player'
      : 'side-table';

  return (
    <div
      key={callout.key}
      className={[
        'spell-cast-callout',
        `cat-${callout.category}`,
        anchorClass,
        callout.isBlocked ? 'is-blocked' : '',
        compact ? 'is-compact-action' : '',
        exiting ? 'anim-callout-exit' : 'anim-callout-enter',
      ]
        .filter(Boolean)
        .join(' ')}
      role="status"
      aria-live="polite"
      data-testid="arcane-event-pill"
    >
      <span className="callout-brass-notch left" aria-hidden="true" />
      <div className="callout-sigil-cluster" aria-hidden="true">
        {isMirrorCopy ? (
          <>
            <PowerSigil powerId="espelho" size={compact ? 16 : 32} />
            <span className="callout-mirror-arrow">&rarr;</span>
            <PowerSigil powerId={callout.powerId!} size={compact ? 16 : 32} />
          </>
        ) : callout.powerId ? (
          <PowerSigil powerId={callout.powerId} size={compact ? 16 : 32} />
        ) : callout.category === 'protection' ? (
          <ShieldIcon size={compact ? 16 : 20} />
        ) : (
          <SparkIcon size={compact ? 14 : 18} />
        )}
      </div>

      <div className="callout-copy">
        <strong className="callout-title">{callout.title}</strong>
        {callout.detail && <div className="callout-detail">{callout.detail}</div>}
      </div>

      {inlineSkip && isPlayingBack && (
        <button
          type="button"
          className="skip-playback-btn"
          onClick={onSkip}
          title={t('board.skipHint')}
          data-testid="btn-skip-playback"
        >
          {t('board.skip')}
        </button>
      )}
      <span className="callout-brass-notch right" aria-hidden="true" />
    </div>
  );
};
