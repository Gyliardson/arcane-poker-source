import { useI18n } from '../../i18n';
import type { JourneyEnemyDTO } from '../../types/game';

export default function JourneyRivalSpecialty({ enemy }: { enemy: JourneyEnemyDTO }) {
  const { t } = useI18n();
  const ability = enemy.guardian_ability;
  if (!enemy.power_upgrades?.length && !enemy.counterplay && !ability) return null;
  return (
    <div className="journey-rival-specialty">
      {enemy.power_upgrades?.map((upgrade) => (
        <p key={upgrade.upgrade_id}>
          <span className="jrs-tag">{t('journey.rival.upgrade')}</span> <strong>{t(`content.upgrade.${upgrade.upgrade_id}.name`, {}, upgrade.name)}</strong> &middot; {t(`content.upgrade.${upgrade.upgrade_id}.summary`, {}, upgrade.summary)}
        </p>
      ))}
      {enemy.counterplay && (
        <p>
          <span className="jrs-tag jrs-counter">{t('journey.rival.counter')}</span> {t(`journey.enemy.${enemy.enemy_id}.counterplay`, {}, enemy.counterplay)}
        </p>
      )}
      {ability && (
        <>
          <p>
            <span className="jrs-tag jrs-guardian">{t('journey.rival.guardian')}</span> <strong>{t(`content.guardian.${ability.id}.name`, {}, ability.name)}</strong> &middot; {t(`content.guardian.${ability.id}.summary`, {}, ability.summary)}
          </p>
          {ability.counterplay && (
            <p>
              <span className="jrs-tag jrs-counter">{t('journey.rival.counter')}</span> {t(`content.guardian.${ability.id}.counterplay`, {}, ability.counterplay)}
            </p>
          )}
        </>
      )}
    </div>
  );
}
