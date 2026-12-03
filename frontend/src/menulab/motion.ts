/**
 * Goal 07.2A - Navigation-transition timing for the experimental menus.
 *
 * These constants describe how long a purely visual "entering a mode" transition runs before the
 * existing mode handler is invoked. They never govern player-facing text exposure; any future
 * temporary text must still flow through `config/cognitiveTiming.ts` (`computeReadingBudget`).
 */
export const LAUNCH_TRANSITION_MS = {
  /** Proposal A: the chosen object glides toward the camera while the room dims. */
  tableObject: 520,
  /** Proposal B: camera push through the doorway into the domain. */
  portalFlight: 780,
  /** Proposal C: the chosen card is played onto the table. */
  cardPlay: 560,
} as const;

/** Extra guard so the transition can never trap the player if a timer is throttled. */
export const LAUNCH_FAILSAFE_MS = 1800;
