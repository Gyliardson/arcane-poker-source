import type { JourneyEnemyDTO } from '../../types/game';

export default function JourneyRivalSpecialty({ enemy }: { enemy: JourneyEnemyDTO }) {
  const ability = enemy.guardian_ability;
  if (!enemy.power_upgrades?.length && !enemy.counterplay && !ability) return null;
  return (
    <div className="journey-rival-specialty">
      {enemy.power_upgrades?.map((upgrade) => (
        <p key={upgrade.upgrade_id}>
          <span className="jrs-tag">Aprimoramento</span> <strong>{upgrade.name}</strong> &middot; {upgrade.summary}
        </p>
      ))}
      {enemy.counterplay && (
        <p>
          <span className="jrs-tag jrs-counter">Contrajogo</span> {enemy.counterplay}
        </p>
      )}
      {ability && (
        <>
          <p>
            <span className="jrs-tag jrs-guardian">Guardião</span> <strong>{ability.name}</strong> &middot; {ability.summary}
          </p>
          {ability.counterplay && (
            <p>
              <span className="jrs-tag jrs-counter">Contrajogo</span> {ability.counterplay}
            </p>
          )}
        </>
      )}
    </div>
  );
}
