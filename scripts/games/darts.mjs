/**
 * Darts: three throws per turn, a few rounds. Every throw rolls the thrower's aim (Dexterity or the like), and the
 * total decides which ring of the board the dart lands in: off the board, the outer ring, the middle ring, the inner
 * ring or the bull's eye. The highest total after the last round wins, the bull's eyes break a tie. Two to four seats.
 * State: {profile, mods: object[], turn: number, round: number, thrown: number, throws: Throw[][], scores: number[],
 *   bulls: number[], out: boolean[], last: Throw & {seat: number}|null}
 * A throw: {ring: "miss"|"outer"|"middle"|"inner"|"bull", points, total, raw, crit, fumble, a, f, parts, bonus}. `a` is the
 * angle in degrees and `f` the place inside the ring from 0 to 1, drawn at random, so the board can show where the dart
 * stuck.
 */

import {modsOf, nextIn, rollCheck, scaled} from "./contest.mjs";

/** Rounds of three throws each. */
export const ROUNDS = 3;

/** Throws in a turn. */
export const THROWS = 3;

/**
 * The rings from the outside in: the lowest total on the d20 scale that reaches it, the points and the radii on the
 * board (a drawing of 100 units, the bull's eye in the middle). The bull's eye takes a great roll, no total reaches it.
 */
export const RINGS = [
  {id: "miss", min: -Infinity, points: 0, from: 94, to: 106},
  {id: "outer", min: 7, points: 5, from: 66, to: 88},
  {id: "middle", min: 12, points: 10, from: 40, to: 62},
  {id: "inner", min: 17, points: 20, from: 14, to: 36},
  {id: "bull", min: Infinity, points: 50, from: 0, to: 10}
];

/**
 * The ring a result lands in. A great roll hits the bull's eye, a clumsy one misses the board.
 * @param {string} profile
 * @param {{total: number, crit: boolean, fumble: boolean}} roll
 * @returns {object}
 */
export function ringFor(profile, roll) {
  if ( roll.crit ) return RINGS.at(-1);
  if ( roll.fumble ) return RINGS[0];
  let found = RINGS[0];
  for ( const ring of RINGS.slice(1) ) if ( roll.total >= scaled(profile, ring.min) ) found = ring;
  return found;
}

/**
 * Where a dart sits on the board.
 * @param {{ring: string, a: number, f: number}} record
 * @returns {{x: number, y: number}}
 */
export function positionOf(record) {
  const ring = RINGS.find(r => r.id === record.ring) ?? RINGS[0];
  const radius = ring.from + ((ring.to - ring.from) * record.f);
  const angle = (record.a * Math.PI) / 180;
  return {x: Math.round(Math.sin(angle) * radius * 10) / 10, y: Math.round(-Math.cos(angle) * radius * 10) / 10};
}

/**
 * The seats that share the first place: the highest score, then the most bull's eyes.
 * @param {object} state
 * @returns {number[]}
 */
function leaders(state) {
  const seats = state.scores.map((_, i) => i).filter(i => !state.out[i]);
  const best = Math.max(...seats.map(i => state.scores[i]));
  const top = seats.filter(i => state.scores[i] === best);
  const bulls = Math.max(...top.map(i => state.bulls[i]));
  return top.filter(i => state.bulls[i] === bulls);
}

/**
 * Pass the turn on after the last throw of a turn. When it comes round to a lower seat, a new round begins.
 * @param {object} state   Mutated
 * @param {number} seat
 */
function passTurn(state, seat) {
  state.thrown = 0;
  const following = nextIn(state.out, seat);
  if ( following <= seat ) state.round++;
  state.turn = following;
}

export const darts = {
  id: "darts",
  seats: {min: 2, max: 4},
  guests: true,
  guestDelay: 750,

  /**
   * @param {() => number} rng
   * @param {number} seats
   * @param {{profile?: string, mods?: object[]}} [options]
   */
  init(rng, seats, {profile = "d20", mods} = {}) {
    return {profile, mods: modsOf({mods}, seats), turn: 0, round: 1, thrown: 0, throws: Array.from({length: seats}, () => []),
      scores: Array(seats).fill(0), bulls: Array(seats).fill(0), out: Array(seats).fill(false), last: null};
  },

  moves(state, seat) {
    return ((seat === state.turn) && !state.out[seat] && !this.outcome(state).done) ? ["throw"] : [];
  },

  play(state, seat, move, rng) {
    if ( !this.moves(state, seat).includes(move) ) throw new Error("STG.Error.illegal");
    const next = structuredClone(state);
    const roll = rollCheck(state.profile, state.mods[seat], rng);
    const ring = ringFor(state.profile, roll);
    const record = {ring: ring.id, points: ring.points, total: roll.total, raw: roll.raw, crit: roll.crit, fumble: roll.fumble,
      a: Math.floor(rng() * 360), f: Math.round(rng() * 100) / 100, parts: roll.parts, bonus: roll.bonus};
    next.throws[seat].push(record);
    next.scores[seat] += ring.points;
    if ( ring.id === "bull" ) next.bulls[seat]++;
    next.last = {...record, seat};
    next.thrown = state.thrown + 1;
    if ( next.thrown >= THROWS ) passTurn(next, seat);
    return next;
  },

  outcome(state) {
    const standing = state.out.map((out, seat) => (out ? null : seat)).filter(seat => seat !== null);
    if ( standing.length === 1 ) return {done: true, winners: standing, draw: false};
    if ( state.round <= ROUNDS ) return {done: false, winners: [], draw: false};
    const top = leaders(state);
    return top.length === 1 ? {done: true, winners: top, draw: false} : {done: true, winners: [], draw: true};
  },

  /** A player leaves: out of the game, the turn passes on when it was theirs. */
  forfeit(state, seat) {
    const next = structuredClone(state);
    next.out[seat] = true;
    if ( (next.turn === seat) && (next.out.filter(out => !out).length > 1) ) passTurn(next, seat);
    return next;
  },

  /** The regulars just throw: their aim is in the bonus. */
  ai() {
    return "throw";
  }
};
