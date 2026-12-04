/**
 * Arm wrestling: a tug of war on a short track. Each round both players roll their strength (Athletics where the game
 * system has it), the higher total pushes the marker towards the other one, the bigger the difference the further.
 * A great roll adds a step for the winner, a clumsy one a step for the other player. Whoever pushes the marker to the
 * end of the track wins. After a few rounds the one who is ahead wins. Two seats.
 * State: {profile, mods: object[], turn: number, round: number, marker: number, pending: object|null,
 *   last: {round, rolls: object[], diff: number, step: number, winner: number|null}|null}
 * The marker is positive towards seat 0 and negative towards seat 1. Seat 0 rolls first and its roll waits in
 * `pending` until seat 1 has rolled, then the round is settled.
 */

import {modsOf, rollCheck, scaled} from "./contest.mjs";

/** The marker wins at this distance from the middle. */
export const TRACK = 4;

/** Rounds after which the one who is ahead wins, a draw goes on. */
export const MAX_ROUNDS = 6;

/** The most steps a round can move the marker. */
export const MAX_STEP = 3;

/**
 * How far one round pushes the marker.
 * @param {number} diff       Total of the winner minus the total of the other one (positive)
 * @param {string} profile
 * @param {boolean} crit      The winner rolled a great result
 * @param {boolean} fumble    The other one rolled a clumsy result
 * @returns {number}
 */
export function stepFor(diff, profile, crit, fumble) {
  if ( diff <= 0 ) return 0;
  const unit = Math.max(2, scaled(profile, 4) - scaled(profile, 0));
  const base = Math.min(MAX_STEP, 1 + Math.floor(diff / unit));
  return Math.min(MAX_STEP + 1, base + (crit ? 1 : 0) + (fumble ? 1 : 0));
}

export const armwrestle = {
  id: "armwrestle",
  seats: {min: 2, max: 2},
  guests: true,

  /**
   * @param {() => number} rng
   * @param {number} seats
   * @param {{profile?: string, mods?: object[]}} [options]
   */
  init(rng, seats, {profile = "d20", mods} = {}) {
    return {profile, mods: modsOf({mods}, seats), turn: 0, round: 1, marker: 0, pending: null, last: null};
  },

  moves(state, seat) {
    return ((seat === state.turn) && !this.outcome(state).done) ? ["push"] : [];
  },

  play(state, seat, move, rng) {
    if ( !this.moves(state, seat).includes(move) ) throw new Error("STG.Error.illegal");
    const next = structuredClone(state);
    const roll = rollCheck(state.profile, state.mods[seat], rng);
    if ( seat === 0 ) {
      next.pending = roll;
      next.turn = 1;
      return next;
    }
    const first = state.pending;
    const diff = first.total - roll.total;
    const winner = diff === 0 ? null : (diff > 0 ? 0 : 1);
    const winRoll = winner === 0 ? first : roll;
    const loseRoll = winner === 0 ? roll : first;
    const step = winner === null ? 0 : stepFor(Math.abs(diff), state.profile, winRoll.crit, loseRoll.fumble);
    next.marker = state.marker + (winner === 0 ? step : winner === 1 ? -step : 0);
    next.last = {round: state.round, rolls: [first, roll], diff, step, winner};
    next.pending = null;
    next.round = state.round + 1;
    next.turn = 0;
    return next;
  },

  outcome(state) {
    if ( state.marker >= TRACK ) return {done: true, winners: [0], draw: false};
    if ( state.marker <= -TRACK ) return {done: true, winners: [1], draw: false};
    // After the last round whoever is ahead wins, a dead heat wrestles on
    if ( (state.round > MAX_ROUNDS) && !state.pending && state.marker ) {
      return {done: true, winners: [state.marker > 0 ? 0 : 1], draw: false};
    }
    return {done: false, winners: [], draw: false};
  },

  /** Both rolls are plain moves, a guest simply pushes. */
  ai() {
    return "push";
  }
};
