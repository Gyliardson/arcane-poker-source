import { useMemo } from 'react';
import type { BootstrapDTO, JourneyOverviewDTO } from '../types/game';
import type { MenuModel } from './types';

export interface MenuModelInput {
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

/**
 * Builds the single view-model every proposal renders. Keeping copy and data here guarantees the
 * three concepts differ in art direction and interaction, not in what the player is told.
 */
export function useMenuModel(input: MenuModelInput): MenuModel {
  const {
    bootstrap,
    journeyOverview,
    busy,
    onPlayExpedition,
    onPlayChronicle,
    onPlayGrimoire,
    onOpenCodex,
    onOpenSettings,
    onOpenDevHub,
  } = input;

  return useMemo<MenuModel>(() => {
    const unlocked = bootstrap.powers.filter((p) => p.unlocked).length;
    const exp = journeyOverview?.expedition ?? null;
    const chron = journeyOverview?.chronicle ?? null;
    const rec = journeyOverview?.records;

    const records = {
      bestActs: rec?.best_acts_completed ?? 0,
      duelsWon: rec?.total_duels_won ?? 0,
      bestStreak: rec?.best_win_streak ?? 0,
      bossesDefeated: rec?.total_bosses_defeated ?? 0,
      voluntaryEnds: rec?.voluntary_completions ?? 0,
      chroniclesCompleted: rec?.chronicles_completed ?? 0,
    };

    return {
      modes: {
        expedition: {
          id: 'expedition',
          title: exp ? 'Continuar Expedição' : 'Expedições',
          kicker: exp ? `Ato ${exp.act_number} em curso` : 'A jornada principal',
          blurb: 'Mapas, eventos do Véu, relíquias e Empório.',
          inProgress: Boolean(exp),
          progressLabel: exp ? `Ato ${exp.act_number}` : null,
          disabled: busy,
          testId: 'btn-play-expedition',
          onSelect: () => onPlayExpedition(false),
        },
        chronicle: {
          id: 'chronicle',
          title: chron ? 'Continuar Crônicas' : 'Crônicas',
          kicker: chron ? 'Travessia em curso' : 'Campanha em 3 atos',
          blurb: 'A Primeira Travessia pelos três domínios.',
          inProgress: Boolean(chron),
          progressLabel: null,
          disabled: busy,
          testId: 'btn-play-chronicle',
          onSelect: onPlayChronicle,
        },
        duel: {
          id: 'duel',
          title: 'Duelo Independente',
          kicker: 'Partida rápida',
          blurb: 'Monte o grimório 3+1+2 e desafie um arquétipo.',
          inProgress: false,
          progressLabel: null,
          disabled: busy,
          testId: 'btn-play-grimoire',
          onSelect: onPlayGrimoire,
        },
      },
      newExpedition: exp
        ? {
            label: 'Nova Expedição',
            testId: 'btn-new-expedition',
            disabled: busy,
            onSelect: () => onPlayExpedition(true),
          }
        : null,
      utilities: [
        {
          id: 'codex',
          label: `Códice (${unlocked}/12)`,
          testId: 'btn-open-codex',
          title: 'Poderes e regras do Véu.',
          onSelect: onOpenCodex,
        },
        {
          id: 'settings',
          label: 'Configurações',
          testId: 'btn-open-settings',
          title: 'Áudio, ritmo e acessibilidade.',
          onSelect: onOpenSettings,
        },
        {
          id: 'dev',
          label: 'Arquivo & Dev',
          testId: 'btn-open-dev-hub',
          title: 'Arquivo histórico e laboratórios de diagnóstico.',
          onSelect: onOpenDevHub,
        },
      ],
      records,
      recordsSummary:
        `Duelos vencidos: ${records.duelsWon}. Recorde de atos: ${records.bestActs}. ` +
        `Maior sequência: ${records.bestStreak}. Guardiões derrotados: ${records.bossesDefeated}. ` +
        `Crônicas concluídas: ${records.chroniclesCompleted}.`,
    };
  }, [
    bootstrap,
    journeyOverview,
    busy,
    onPlayExpedition,
    onPlayChronicle,
    onPlayGrimoire,
    onOpenCodex,
    onOpenSettings,
    onOpenDevHub,
  ]);
}
