// The run is a finite state machine, and this file is the whole of it:
//
//   Loading → Ready → Playing ⇄ Paused → Settlement → Loading
//
// Loading is the world being built (textures, icons, city, HUD). Ready is the
// start screen, waiting for the player. Playing is the night being driven.
// Paused is the run held still, and Settlement is the end card the run is
// settled on. A restart from the pause screen or the end card goes back through
// Loading rather than carrying a half-built world over.
//
// Nothing sets the state by hand: GameScene's `state` accessor sends every write
// through RunFlow.enter(), so a move the table does not allow is dropped and
// named in the log instead of leaving the run somewhere nothing expects. A beat
// of its own — an ad, a fatality, a tutorial — is a state in this table on the
// same terms, never a flag beside the state and never a branch buried in play.

export const STATE = {
  LOADING: 'loading',
  READY: 'ready',
  PLAYING: 'playing',
  PAUSED: 'paused',
  SETTLEMENT: 'settlement'
};

// What may follow what. Every thing the run does — start, pause, resume, a bust,
// a wreck, the debt cleared, a restart — is one of these edges and nothing else.
const NEXT = {
  loading: [STATE.READY],
  ready: [STATE.PLAYING],
  playing: [STATE.PAUSED, STATE.SETTLEMENT],
  paused: [STATE.PLAYING, STATE.LOADING],
  settlement: [STATE.LOADING]
};

export class RunFlow {
  constructor() {
    // A run that has just been made is a world not yet built.
    this.state = STATE.LOADING;
  }

  can(next) {
    const allowed = NEXT[this.state];
    return Boolean(allowed) && allowed.includes(next);
  }

  // Moves to `next` when the table allows it, and says whether it did.
  enter(next) {
    if (next === this.state) return false;
    if (!this.can(next)) {
      console.warn(`run: ${this.state} → ${next} is not a transition`);
      return false;
    }
    this.state = next;
    return true;
  }
}
