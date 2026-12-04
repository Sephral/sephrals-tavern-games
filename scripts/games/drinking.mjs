/**
 * The drinking contest: everyone still at the table rolls their toughness (a Constitution save, Fortitude, Vigor and
 * so on) against a difficulty that rises every round. Fail it twice and you slide under the table. The last one
 * standing wins. When the last ones fall in the same round, the best roll of that round wins. Two to six seats.
 * State: {profile, mods: object[], turn: number, round: number, strikes: number[], out: boolean[], rolled: (object|null)[],
 *   dc: number, last: {round, dc, rows: {seat, roll, pass, strikes, out}[]}|null, end: {winners: number[]}|null}
 * A great roll always holds, a clumsy one always fails. `rolled` has the rolls of the round running, `last` the round
 * settled last. `dc` is the difficulty of the round running, written for the dice of the profile.
 */

import {modsOf, rollCheck, scaled} from "./contest.mjs";

/** Failures it takes to fall. */
export const STRIKES = 2;

/** The difficulty of the first round on the d20 scale, and how much it rises each round. */
export const DC_START = 9;
export const DC_STEP = 2;

/**
 * The difficulty of a round for the dice of a profile.
 * @param {string} profile
 * @param {number} round
 * @returns {number}
 */
export function dcFor(profile, round) {
  return scaled(profile, DC_START + (DC_STEP * (round - 1)));
}

/**
 * The first seat still in the game that has not rolled in this round, or null when the round is complete.
 * @param {object} state
 * @returns {number|null}
 */
function toRoll(state) {
  const i = state.rolled.findIndex((roll, seat) => !roll && !state.out[seat]);
  return i < 0 ? null : i;
}

/**
 * Settle the round when everyone left has rolled: failures count, whoever has two falls, the round gets its record.
 * @param {object} state   Mutated
 */
function settleRound(state) {
  const standing = state.out.map((out, seat) => (out ? null : seat)).filter(seat => seat !== null);
  const rows = standing.map(seat => {
    const roll = state.rolled[seat];
    const pass = roll.crit || (!roll.fumble && (roll.total >= state.dc));
    if ( !pass ) state.strikes[seat]++;
    return {seat, roll, pass, strikes: state.strikes[seat], out: state.strikes[seat] >= STRIKES};
  });
  state.last = {round: state.round, dc: state.dc, rows};
  const fallen = rows.filter(row => row.out);
  if ( fallen.length === standing.length ) {
    // Nobody is left: the best roll of this round wins, a tie is a draw
    const best = Math.max(...rows.map(row => row.roll.total));
    state.end = {winners: rows.filter(row => row.roll.total === best).map(row => row.seat)};
  }
  for ( const row of fallen ) state.out[row.seat] = true;
  state.round++;
  state.dc = dcFor(state.profile, state.round);
  state.rolled = state.out.map(() => null);
}

export const drinking = {
  id: "drinking",
  seats: {min: 2, max: 6},
  guests: true,

  /**
   * @param {() => number} rng
   * @param {number} seats
   * @param {{profile?: string, mods?: object[]}} [options]
   */
  init(rng, seats, {profile = "d20", mods} = {}) {
    return {profile, mods: modsOf({mods}, seats), turn: 0, round: 1, strikes: Array(seats).fill(0), out: Array(seats).fill(false),
      rolled: Array(seats).fill(null), dc: dcFor(profile, 1), last: null, end: null};
  },

  moves(state, seat) {
    return ((seat === state.turn) && !state.out[seat] && !this.outcome(state).done) ? ["drink"] : [];
  },

  play(state, seat, move, rng) {
    if ( !this.moves(state, seat).includes(move) ) throw new Error("STG.Error.illegal");
    const next = structuredClone(state);
    next.rolled[seat] = rollCheck(state.profile, state.mods[seat], rng);
    const waiting = toRoll(next);
    if ( waiting !== null ) next.turn = waiting;
    else {
      settleRound(next);
      next.turn = next.end ? seat : (toRoll(next) ?? 0);
    }
    return next;
  },

  outcome(state) {
    if ( state.end ) {
      const winners = state.end.winners;
      return winners.length === 1 ? {done: true, winners, draw: false} : {done: true, winners: [], draw: true};
    }
    const standing = state.out.map((out, seat) => (out ? null : seat)).filter(seat => seat !== null);
    if ( standing.length === 1 ) return {done: true, winners: standing, draw: false};
    return {done: false, winners: [], draw: false};
  },

  /** A player leaves: they are out, the round goes on without them. */
  forfeit(state, seat) {
    const next = structuredClone(state);
    next.out[seat] = true;
    next.rolled[seat] = null;
    const standing = next.out.filter(out => !out).length;
    if ( standing <= 1 ) return next;
    const waiting = toRoll(next);
    if ( waiting === null ) {
      settleRound(next);
      next.turn = next.end ? seat : (toRoll(next) ?? 0);
    }
    else if ( next.turn === seat ) next.turn = waiting;
    return next;
  },

  /** The regulars just drink: their toughness is in the bonus. */
  ai() {
    return "drink";
  }
};
