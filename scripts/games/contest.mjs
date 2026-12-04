/**
 * The shared rules of the contests (arm wrestling, the drinking contest, darts): the dice each game system rolls, a
 * roll with a character's modifier, how the tavern guests scale with their level, and the scale that keeps the targets
 * fair when the dice are not a d20. Pure, nothing here touches Foundry.
 *
 * A "modifier" is what a seat brings to the table: {bonus, gm, stat, die?, wild?, wildDie?}. `bonus` is the character's
 * stat, `gm` the extra the GM gave the player, `stat` names the stat (shown as "Athletics"), `die` and `wild` are the
 * trait die and the wild die of Savage Worlds.
 */

/**
 * The dice by profile. `mean`, `unit` and `offset` map a target written for a d20 onto the dice of the profile:
 * scaled(x) = offset + unit * x, so a drinking contest is as hard on 3d8 as it is on a d20.
 */
export const PROFILES = {
  d20: {id: "d20", mean: 10.5, unit: 1, offset: 0},
  crucible: {id: "crucible", mean: 13.5, unit: 0.7, offset: 6},
  daggerheart: {id: "daggerheart", mean: 13, unit: 0.85, offset: 4},
  swade: {id: "swade", mean: 5.8, unit: 0.5, offset: 0.5}
};

/** The bonus a tavern guest brings on the d20 scale, by level. */
export const GUEST_BONUS = {easy: 1, medium: 3, hard: 5};

/** The trait die of a tavern guest at Savage Worlds, by level. */
export const GUEST_DIE = {easy: 6, medium: 8, hard: 10};

/**
 * The profile of an id, the d20 for anything unknown.
 * @param {string} [id]
 * @returns {object}
 */
export function profileOf(id) {
  return PROFILES[id] ?? PROFILES.d20;
}

/**
 * A number on the d20 scale written for the dice of a profile.
 * @param {string} profile
 * @param {number} value
 * @returns {number}
 */
export function scaled(profile, value) {
  const p = profileOf(profile);
  return Math.round(p.offset + (p.unit * value));
}

/**
 * A bonus on the d20 scale written for the dice of a profile.
 * @param {string} profile
 * @param {number} bonus
 * @returns {number}
 */
export function scaledBonus(profile, bonus) {
  return Math.round(bonus * profileOf(profile).unit);
}

/**
 * The modifier of a tavern guest: the better the regular, the higher the bonus.
 * @param {string} level   easy, medium or hard
 * @param {string} profile
 * @returns {object}
 */
export function guestMod(level, profile) {
  if ( profile === "swade" ) return {bonus: 0, gm: 0, stat: "regular", die: GUEST_DIE[level] ?? 8, wild: true, wildDie: 6};
  return {bonus: scaledBonus(profile, GUEST_BONUS[level] ?? GUEST_BONUS.medium), gm: 0, stat: "regular"};
}

/**
 * A die roll.
 * @param {number} sides
 * @param {() => number} rng
 * @returns {number}
 */
export function die(sides, rng) {
  return Math.min(sides, Math.floor(rng() * sides) + 1);
}

/**
 * A die that rolls again on its highest face (Savage Worlds), at most a few times.
 * @param {number} sides
 * @param {() => number} rng
 * @returns {number[]}   Every throw of the chain
 */
function explode(sides, rng) {
  const chain = [];
  let value;
  do {
    value = die(sides, rng);
    chain.push(value);
  } while ( (value === sides) && (chain.length < 6) );
  return chain;
}

/**
 * Roll a check: the dice of the profile plus the seat's modifier.
 * @param {string} profile
 * @param {object} [mod]
 * @param {() => number} rng
 * @returns {{parts: {sides: number, rolls: number[], wild?: boolean, kept?: boolean}[], raw: number, bonus: number,
 *   total: number, crit: boolean, fumble: boolean}}
 */
export function rollCheck(profile, mod, rng) {
  const bonus = (Number(mod?.bonus) || 0) + (Number(mod?.gm) || 0);
  let parts;
  let raw;
  let crit;
  let fumble;
  switch ( profile ) {
    case "crucible": {
      const rolls = [die(8, rng), die(8, rng), die(8, rng)];
      parts = [{sides: 8, rolls}];
      raw = rolls.reduce((a, b) => a + b, 0);
      crit = raw >= 21;
      fumble = raw <= 6;
      break;
    }
    case "daggerheart": {
      const rolls = [die(12, rng), die(12, rng)];
      parts = [{sides: 12, rolls}];
      raw = rolls[0] + rolls[1];
      const doubles = rolls[0] === rolls[1];
      crit = doubles;
      fumble = !doubles && (raw <= 3);
      break;
    }
    case "swade": {
      const trait = explode(Number(mod?.die) || 6, rng);
      const traitTotal = trait.reduce((a, b) => a + b, 0);
      parts = [{sides: Number(mod?.die) || 6, rolls: trait}];
      raw = traitTotal;
      crit = trait.length > 1;
      fumble = false;
      // The wild die: a character rolls it with the trait die and keeps the better one
      if ( mod?.wild !== false ) {
        const wild = explode(Number(mod?.wildDie) || 6, rng);
        const wildTotal = wild.reduce((a, b) => a + b, 0);
        parts.push({sides: Number(mod?.wildDie) || 6, rolls: wild, wild: true});
        fumble = (trait[0] === 1) && (wild[0] === 1);
        if ( wildTotal > traitTotal ) raw = wildTotal;
        crit = Math.max(trait.length, wild.length) > 1;
        parts[wildTotal > traitTotal ? 1 : 0].kept = true;
      }
      else parts[0].kept = true;
      if ( fumble ) crit = false;
      break;
    }
    default: {
      const roll = die(20, rng);
      parts = [{sides: 20, rolls: [roll]}];
      raw = roll;
      crit = roll === 20;
      fumble = roll === 1;
    }
  }
  return {parts, raw, bonus, total: raw + bonus, crit, fumble};
}

/**
 * The modifiers of the seats of a state, checked: one per seat, a plain one where a state has none (tables made by an
 * older version, sample tables).
 * @param {object} state
 * @param {number} count
 * @returns {object[]}
 */
export function modsOf(state, count) {
  return Array.from({length: count}, (_, i) => state?.mods?.[i] ?? {bonus: 0, gm: 0, stat: null});
}

/**
 * The seat after another one that is still in the game.
 * @param {boolean[]} out
 * @param {number} seat
 * @returns {number}
 */
export function nextIn(out, seat) {
  const count = out.length;
  for ( let step = 1; step <= count; step++ ) {
    const i = (seat + step) % count;
    if ( !out[i] ) return i;
  }
  return seat;
}
