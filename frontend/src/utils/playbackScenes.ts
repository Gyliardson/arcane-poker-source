import type { BeatPhase, PlaybackBeat } from './tableChoreography';

const cushions = new Set<BeatPhase>(['action_close', 'neutral_rest', 'opp_chain_step', 'breath', 'handoff_pause']);
const preludes = new Set<BeatPhase>(['turn_to_opp', 'opp_intent', 'spell_launch', 'phase_intro', 'showdown_intro']);

interface PlaybackScene {
  start: number;
  end: number;
  focus: number;
  durationMs: number;
  reaction: boolean;
}

export function groupPlaybackScenes(beats: readonly PlaybackBeat[]): PlaybackScene[] {
  const scenes: PlaybackScene[] = [];
  let pendingStart = 0;
  let pendingDuration = 0;

  for (const [index, beat] of beats.entries()) {
    const last = scenes.at(-1);
    const contiguous = last?.end === index - 1;
    const reaction = beat.phase === 'reaction_cue' || (
      (beat.phase === 'event' || beat.phase === 'spell_impact')
      && (beat.event.kind === 'power_announced' || beat.event.kind === 'reaction_blocked')
    );
    if ((cushions.has(beat.phase) || beat.phase === 'turn_to_me') && !reaction && contiguous && last) {
      last.end = index;
      last.durationMs += beat.durationMs;
      pendingStart = index + 1;
      continue;
    }
    if ((cushions.has(beat.phase) || (preludes.has(beat.phase) && index < beats.length - 1)) && !reaction) {
      pendingDuration += beat.durationMs;
      continue;
    }
    if (last && last.reaction && beat.phase === 'reaction_cue'
      && beats[last.focus].eventIndex === beat.eventIndex) {
      last.end = index;
      last.durationMs += pendingDuration + beat.durationMs;
    } else if (last && !last.reaction && !reaction && (
      (beat.event.kind === 'power_resolved' && beats[last.focus].event.kind === 'power_started'
        && beats[last.focus].event.power_id === beat.event.power_id
        && beats[last.focus].event.actor_is_me === beat.event.actor_is_me)
      || (beat.event.kind === 'pass' && beats[last.focus].event.kind === 'pass'
        && beat.durationMs <= 750 && last.durationMs <= 950)
    )) {
      last.end = index;
      last.focus = index;
      last.durationMs += pendingDuration + beat.durationMs;
    } else {
      scenes.push({ start: pendingStart, end: index, focus: index, durationMs: pendingDuration + beat.durationMs, reaction });
    }
    pendingStart = index + 1;
    pendingDuration = 0;
  }

  if (pendingDuration && beats.length) {
    const last = scenes.at(-1);
    if (last) {
      last.end = beats.length - 1;
      last.durationMs += pendingDuration;
    } else {
      scenes.push({ start: 0, end: beats.length - 1, focus: beats.length - 1, durationMs: pendingDuration, reaction: false });
    }
  }
  return scenes;
}

export function nextSceneBeat(scenes: readonly PlaybackScene[], currentBeat: number): number | undefined {
  return scenes.find(scene => scene.focus > currentBeat)?.focus;
}
