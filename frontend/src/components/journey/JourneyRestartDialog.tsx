import { useI18n } from '../../i18n';
import { AlertIcon } from '../ArcaneIcons';
import { ModalOverlay } from '../ModalOverlay';

interface Props {
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function JourneyRestartDialog({ busy, onCancel, onConfirm }: Props) {
  const { t } = useI18n();
  return (
    <ModalOverlay
      className="sanctuary-modal-backdrop"
      role="alertdialog"
      aria-labelledby="journey-restart-title"
      aria-describedby="journey-restart-description"
      onDismiss={busy ? undefined : onCancel}
      data-testid="journey-restart-dialog"
    >
      <div className="modal-card sanctuary-modal vh-alert-dialog vh-brass-clasp anim-modal-enter" style={{ maxWidth: 520 }}>
        <div className="vh-alert-dialog-head">
          <span className="vh-alert-dialog-emblem" aria-hidden="true">
            <AlertIcon size={20} />
          </span>
          <h2 id="journey-restart-title" className="sanctuary-modal-title">{t('journey.restartConfirmTitle')}</h2>
        </div>
        <p id="journey-restart-description" className="vh-alert-dialog-desc">{t('journey.restartConfirmDescription')}</p>
        <div className="power-lab-actions vh-alert-dialog-actions">
          <button type="button" className="btn btn-secondary" data-dialog-focus disabled={busy} onClick={onCancel}>
            {t('table.cancel')}
          </button>
          <button type="button" className="btn vh-btn-crimson" disabled={busy} onClick={onConfirm}>
            {t('journey.restart')}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
