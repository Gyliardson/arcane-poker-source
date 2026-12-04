import type { EnemyPublicDTO } from '../types/game';
import type { Translate } from './translate';

const legacyBossIds: Record<string, string> = {
  'Malakor, o Arconte do Baralho': 'boss_arconte',
  'Aurelius, o Cronomante': 'boss_cronomante',
};

export function classicEnemyName(t: Translate, id: string | undefined, name: string): string {
  const bossId = id ?? legacyBossIds[name];
  return bossId?.startsWith('boss_') ? t(`classic.rival.${bossId}.name`, {}, name) : name;
}

export function classicEnemyDetail(t: Translate, enemy: EnemyPublicDTO, field: 'title' | 'flavor'): string {
  // Classic encounter IDs include their position followed by the fixed persona.
  const key = enemy.is_boss ? enemy.enemy_id : enemy.enemy_id.split('_').at(-1);
  return t(`classic.rival.${key}.${field}`, {}, enemy[field]);
}
