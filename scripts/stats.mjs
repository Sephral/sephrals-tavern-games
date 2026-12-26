/**
 * Character stats for the contests: a small adapter per game system reads what a character brings to arm wrestling
 * (strength), the drinking contest (toughness) and darts (aim). The adapters only read, nothing is written to actors
 * and no system roll is made. Everything here takes plain objects, so Node can test it with made-up actors.
 *
 * A reading is {bonus, stat, die?, wild?, wildDie?}: `stat` is the key of the name shown to the players (STG.Stat.<key>),
 * `die` and `wild` belong to Savage Worlds. A system without an adapter, a character the adapter cannot read and a
 * table with the setting off give a plain roll.
 */

import {guestMod, profileOf} from "./games/contest.mjs";

/** What each contest asks of a character. */
export const CONTEST_STAT = {armwrestle: "strength", drinking: "toughness", darts: "aim"};

/** The contests, as ids. */
export const CONTESTS = Object.keys(CONTEST_STAT);

/**
 * A finite number, or null.
 * @param {*} value
 * @returns {number|null}
 */
function num(value) {
  if ( (value === null) || (value === undefined) || (value === "") ) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * The first reading that is a number.
 * @param {...[string, *]} options   [stat key, value] pairs, the first with a number wins
 * @returns {{bonus: number, stat: string}|null}
 */
function firstOf(...options) {
  for ( const [stat, value] of options ) {
    const bonus = num(value);
    if ( bonus !== null ) return {bonus, stat};
  }
  return null;
}

/** Savage Worlds: the die of a trait or a skill as a reading. */
function swadeDie(actor, source, stat) {
  const die = source?.die ?? source?.system?.die;
  const sides = num(die?.sides);
  if ( !sides ) return null;
  const wild = actor?.isWildcard ?? (actor?.system?.wildcard !== false);
  const wildDie = num((source?.["wild-die"] ?? source?.system?.["wild-die"])?.sides) ?? 6;
  return {bonus: num(die.modifier) ?? 0, stat, die: sides, wild: !!wild, wildDie};
}

/** A skill item of a Savage Worlds character by its identifier. */
function swadeSkill(actor, swid) {
  const items = actor?.items?.contents ?? actor?.items ?? [];
  return [...items].find(item => (item.type === "skill") && (item.system?.swid === swid)) ?? null;
}

/**
 * The Dark Eye 4.1: a d20 has to stay at or under an attribute, and a talent check spreads its points over three such
 * dice. An attribute over 10 plus a third of the talent is the same chance on a d20 that has to roll high.
 * @param {object} actor
 * @param {string} attribute        The attribute, a key of the system
 * @param {string} attributeStat    Its name for the players
 * @param {string} [sid]            The talent, by the id every world has, whatever its language
 * @param {string} [talentStat]     Its name for the players
 * @returns {{bonus: number, stat: string|null}|null}
 */
function dsaCheck(actor, attribute, attributeStat, sid, talentStat) {
  const value = num(actor.system?.base?.basicAttributes?.[attribute]?.value);
  if ( value === null ) return null;
  // A character nobody filled in (a merchant, a treasure chest) rolls plain dice
  if ( value <= 0 ) return {bonus: 0, stat: null};
  const items = actor.items?.contents ?? actor.items ?? [];
  const points = sid ? num([...items].find(item => item.system?.sid === sid)?.system?.value) : null;
  if ( points === null ) return {bonus: value - 10, stat: attributeStat};
  return {bonus: value - 10 + Math.round(points / 3), stat: talentStat};
}

/**
 * The adapters by game system id. `profile` names the dice, `types` the actor types that can play, `read` takes an
 * actor and the stat a contest asks for ("strength", "toughness", "aim").
 */
export const ADAPTERS = {
  dnd5e: {
    profile: "d20", types: ["character"],
    read(actor, want) {
      const s = actor.system ?? {};
      const mod = key => s.abilities?.[key]?.mod;
      if ( want === "strength" ) return firstOf(["athletics", s.skills?.ath?.total], ["strength", mod("str")]);
      if ( want === "toughness" ) {
        const save = s.abilities?.con?.save;
        return firstOf(["conSave", typeof save === "object" ? save?.value : save], ["constitution", mod("con")]);
      }
      return firstOf(["dexterity", mod("dex")]);
    }
  },
  pf2e: {
    profile: "d20", types: ["character"],
    read(actor, want) {
      const s = actor.system ?? {};
      const mod = key => s.abilities?.[key]?.mod;
      if ( want === "strength" ) return firstOf(["athletics", actor.skills?.athletics?.mod ?? s.skills?.athletics?.mod], ["strength", mod("str")]);
      if ( want === "toughness" ) return firstOf(["fortitude", actor.saves?.fortitude?.mod ?? s.saves?.fortitude?.mod], ["constitution", mod("con")]);
      return firstOf(["dexterity", mod("dex")]);
    }
  },
  swade: {
    profile: "swade", types: ["character", "npc"],
    read(actor, want) {
      const attributes = actor.system?.attributes ?? {};
      const pick = (swid, skillStat, attribute, attributeStat) => {
        const skill = swid ? swadeSkill(actor, swid) : null;
        return (skill && swadeDie(actor, skill, skillStat)) || swadeDie(actor, attributes[attribute], attributeStat);
      };
      if ( want === "strength" ) return pick("athletics", "athletics", "strength", "strength");
      if ( want === "toughness" ) return swadeDie(actor, attributes.vigor, "vigor");
      return pick("throwing", "throwing", "agility", "agility");
    }
  },
  crucible: {
    profile: "crucible", types: ["hero", "adversary"],
    read(actor, want) {
      const bonus = abilities => (typeof actor.getAbilityBonus === "function" ? actor.getAbilityBonus(abilities) : null);
      if ( want === "strength" ) return firstOf(["athletics", actor.system?.skills?.athletics?.score], ["strength", bonus(["strength"])]);
      if ( want === "toughness" ) return firstOf(["fortitude", bonus(["strength", "wisdom"])]);
      return firstOf(["dexterity", bonus(["dexterity"])]);
    }
  },
  daggerheart: {
    profile: "daggerheart", types: ["character"],
    read(actor, want) {
      const trait = key => actor.system?.traits?.[key]?.value;
      if ( want === "strength" ) return firstOf(["strength", trait("strength")]);
      if ( want === "toughness" ) return firstOf(["strength", trait("strength")]);
      return firstOf(["finesse", trait("finesse")]);
    }
  },
  "dsa-41": {
    profile: "d20", types: ["character"],
    read(actor, want) {
      // Arm wrestling is a series of plain strength checks in the rules, no talent stands for it
      if ( want === "strength" ) return dsaCheck(actor, "strength", "bodyStrength");
      if ( want === "toughness" ) return dsaCheck(actor, "constitution", "constitution", "talent-zechen", "carousing");
      return dsaCheck(actor, "dexterity", "fingers", "talent-wurfmesser", "throwingKnives");
    }
  }
};

// Starfinder 2e shares the Pathfinder 2e data
ADAPTERS.sf2e = ADAPTERS.pf2e;

/**
 * The dice profile of a game system.
 * @param {string} systemId
 * @returns {string}
 */
export function systemProfile(systemId) {
  return ADAPTERS[systemId]?.profile ?? "d20";
}

/**
 * What one actor brings to a contest, read safely: a failing reader gives a plain modifier.
 * @param {string} systemId
 * @param {object|null} actor
 * @param {string} contest   armwrestle, drinking or darts
 * @returns {{bonus: number, stat: string|null, die?: number, wild?: boolean, wildDie?: number}}
 */
export function readActor(systemId, actor, contest) {
  const adapter = ADAPTERS[systemId];
  const want = CONTEST_STAT[contest];
  if ( !adapter || !actor || !want ) return {bonus: 0, stat: null};
  try {
    return adapter.read(actor, want) ?? {bonus: 0, stat: null};
  }
  catch(err) {
    console.warn(`sephrals-tavern-games | Could not read ${want} of ${actor.name}`, err);
    return {bonus: 0, stat: null};
  }
}

/**
 * The modifiers of the seats of a contest and the dice the table rolls.
 * @param {object} options
 * @param {string} options.contest
 * @param {string} options.system                        The game system id
 * @param {boolean} options.enabled                      The GM lets the contests use character stats
 * @param {object[]} options.seats                       The seats of the table
 * @param {(seat: object) => object|null} options.actorOf   The character of a user seat
 * @param {Record<string, number>} [options.bonuses]     The GM's extra bonus by user id
 * @returns {{profile: string, mods: object[]}}
 */
export function contestMods({contest, system, enabled, seats, actorOf, bonuses = {}}) {
  const profile = enabled ? systemProfile(system) : "d20";
  const mods = seats.map(seat => {
    if ( seat.kind === "guest" ) return guestMod(seat.level, profile);
    // The setting off: plain dice for every player
    if ( !enabled ) return {bonus: 0, gm: 0, stat: null};
    const reading = readActor(system, actorOf(seat), contest);
    const gm = num(bonuses?.[seat.userId]) ?? 0;
    return {...reading, gm, stat: reading.stat ?? null};
  });
  return {profile, mods};
}

/**
 * The self-test of the stat paths: every contest reads every stat of one character of the game system.
 * @param {string} systemId
 * @param {object[]} actors   The world's actors
 * @returns {{checked: boolean, name?: string, missing: string[]}}   `checked` is false without a system adapter or a character
 */
export function checkStatPaths(systemId, actors) {
  const adapter = ADAPTERS[systemId];
  if ( !adapter ) return {checked: false, missing: []};
  const actor = [...actors].find(a => adapter.types.includes(a.type));
  if ( !actor ) return {checked: false, missing: []};
  const missing = [];
  for ( const want of Object.values(CONTEST_STAT) ) {
    let reading = null;
    try {
      reading = adapter.read(actor, want);
    }
    catch(err) {
      reading = null;
    }
    if ( !reading ) missing.push(want);
  }
  return {checked: true, name: actor.name, missing};
}

/**
 * How a modifier reads as a formula: the dice, the stat's bonus and the GM's bonus.
 * @param {string} profile
 * @param {object} mod
 * @returns {{dice: string, wild: string|null, bonus: number, gm: number, stat: string|null}}
 */
export function formulaParts(profile, mod) {
  const bonus = num(mod?.bonus) ?? 0;
  const gm = num(mod?.gm) ?? 0;
  const stat = mod?.stat ?? null;
  const p = profileOf(profile).id;
  if ( p === "crucible" ) return {dice: "3d8", wild: null, bonus, gm, stat};
  if ( p === "daggerheart" ) return {dice: "2d12", wild: null, bonus, gm, stat};
  if ( p === "swade" ) return {dice: `d${num(mod?.die) ?? 6}`, wild: (mod?.wild !== false) ? `d${num(mod?.wildDie) ?? 6}` : null, bonus, gm, stat};
  return {dice: "d20", wild: null, bonus, gm, stat};
}
