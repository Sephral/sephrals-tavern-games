import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {GAMES} from "../scripts/games/index.mjs";
import {armwrestle, MAX_ROUNDS, TRACK, stepFor} from "../scripts/games/armwrestle.mjs";
import {PROFILES, guestMod, modsOf, rollCheck, scaled, scaledBonus} from "../scripts/games/contest.mjs";
import {darts, RINGS, ROUNDS, THROWS, positionOf, ringFor} from "../scripts/games/darts.mjs";
import {dcFor, drinking, STRIKES} from "../scripts/games/drinking.mjs";
import {settleStake, stakeGame, potOf} from "../scripts/games/stakes.mjs";
import {ADAPTERS, CONTESTS, checkStatPaths, contestMods, formulaParts, readActor, systemProfile} from "../scripts/stats.mjs";

/** A random number generator that returns the dice faces from a list (sides given per die), then 0.5. */
function faces(list, sides = 20) {
  const queue = [...list];
  return () => (queue.length ? (queue.shift() - 0.5) / sides : 0.5);
}

/** The same with a different die size for every value: [[value, sides], ...]. */
function mixed(list) {
  const queue = [...list];
  return () => {
    if ( !queue.length ) return 0.5;
    const [value, sides] = queue.shift();
    return (value - 0.5) / sides;
  };
}

const plain = {bonus: 0, gm: 0, stat: null};

/* -------------------------------------------- */
/*  Dice and scales                             */
/* -------------------------------------------- */

test("the scale keeps a d20 target where it was and moves it onto the other dice", () => {
  assert.equal(scaled("d20", 12), 12);
  assert.equal(scaledBonus("d20", 5), 5);
  // The mean of the d20 maps to the mean of the dice
  for ( const p of Object.values(PROFILES) ) assert.ok(Math.abs(scaled(p.id, 10.5) - p.mean) <= 0.6, p.id);
  // Always rising
  for ( const p of Object.values(PROFILES) ) for ( let x = 1; x < 30; x++ ) assert.ok(scaled(p.id, x + 1) >= scaled(p.id, x), `${p.id} ${x}`);
});

test("a roll adds the bonus and the GM's extra, a great or clumsy result is told", () => {
  const roll = rollCheck("d20", {bonus: 3, gm: 2}, faces([14]));
  assert.equal(roll.raw, 14);
  assert.equal(roll.bonus, 5);
  assert.equal(roll.total, 19);
  assert.equal(roll.crit, false);
  assert.equal(rollCheck("d20", plain, faces([20])).crit, true);
  assert.equal(rollCheck("d20", plain, faces([1])).fumble, true);
});

test("Crucible rolls 3d8, Daggerheart 2d12", () => {
  const c = rollCheck("crucible", {bonus: 2}, faces([3, 5, 7], 8));
  assert.deepEqual(c.parts[0].rolls, [3, 5, 7]);
  assert.equal(c.total, 17);
  const big = rollCheck("crucible", plain, faces([8, 8, 8], 8));
  assert.equal(big.crit, true);
  const dh = rollCheck("daggerheart", {bonus: 1}, faces([4, 9], 12));
  assert.equal(dh.total, 14);
  assert.equal(rollCheck("daggerheart", plain, faces([6, 6], 12)).crit, true);
  assert.equal(rollCheck("daggerheart", plain, faces([1, 2], 12)).fumble, true);
});

test("Savage Worlds: the trait die explodes and the wild die counts when it is better", () => {
  // d8 trait: 8 then 3 (an ace, 11), wild d6: 4 -> trait wins
  const ace = rollCheck("swade", {bonus: 1, die: 8, wild: true, wildDie: 6}, mixed([[8, 8], [3, 8], [4, 6]]));
  assert.equal(ace.raw, 11);
  assert.equal(ace.total, 12);
  assert.equal(ace.crit, true);
  // trait d6: 2, wild d6: 5 -> the wild die is kept
  const wild = rollCheck("swade", {die: 6, wild: true}, mixed([[2, 6], [5, 6]]));
  assert.equal(wild.raw, 5);
  assert.equal(wild.parts[1].kept, true);
  // both show a one: a critical failure
  assert.equal(rollCheck("swade", {die: 6, wild: true}, mixed([[1, 6], [1, 6]])).fumble, true);
  // an extra without a wild die
  const extra = rollCheck("swade", {die: 8, wild: false}, mixed([[5, 8]]));
  assert.equal(extra.parts.length, 1);
  assert.equal(extra.raw, 5);
});

test("the regulars scale with their level, on every kind of dice", () => {
  assert.deepEqual(["easy", "medium", "hard"].map(l => guestMod(l, "d20").bonus), [1, 3, 5]);
  const crucible = ["easy", "medium", "hard"].map(l => guestMod(l, "crucible").bonus);
  assert.ok(crucible[0] <= crucible[1] && crucible[1] <= crucible[2] && crucible[2] > crucible[0]);
  assert.deepEqual(["easy", "medium", "hard"].map(l => guestMod(l, "swade").die), [6, 8, 10]);
  assert.equal(guestMod("hard", "d20").stat, "regular");
});

test("a state without modifiers gets plain ones", () => {
  assert.deepEqual(modsOf({}, 2), [plain, plain]);
  assert.equal(modsOf({mods: [{bonus: 4}]}, 2)[0].bonus, 4);
});

/* -------------------------------------------- */
/*  Arm wrestling                               */
/* -------------------------------------------- */

test("arm wrestling: the step grows with the difference, a great roll adds one", () => {
  assert.equal(stepFor(0, "d20", false, false), 0);
  assert.equal(stepFor(1, "d20", false, false), 1);
  assert.equal(stepFor(4, "d20", false, false), 2);
  assert.equal(stepFor(20, "d20", false, false), 3);
  assert.equal(stepFor(3, "d20", true, false), 2);
  assert.equal(stepFor(3, "d20", true, true), 3);
  assert.equal(stepFor(20, "d20", true, true), 4, "never more than four steps");
});

test("arm wrestling: both roll, then the marker moves towards the loser's side", () => {
  const g = armwrestle;
  let s = g.init(Math.random, 2, {mods: [{bonus: 4, gm: 0}, plain]});
  assert.deepEqual(g.moves(s, 0), ["push"]);
  assert.deepEqual(g.moves(s, 1), []);
  s = g.play(s, 0, "push", faces([10]));
  assert.equal(s.pending.total, 14);
  assert.equal(s.turn, 1);
  assert.equal(s.marker, 0, "nothing moves until both have rolled");
  assert.deepEqual(g.moves(s, 0), []);
  s = g.play(s, 1, "push", faces([8]));
  // 14 against 8: a difference of 6, one step plus one for the difference
  assert.equal(s.last.diff, 6);
  assert.equal(s.last.winner, 0);
  assert.equal(s.marker, s.last.step);
  assert.equal(s.round, 2);
  assert.equal(s.turn, 0);
  assert.equal(s.pending, null);
  assert.throws(() => g.play(s, 1, "push", Math.random), /illegal/);
});

test("arm wrestling: a tie moves nothing, the marker at the end wins", () => {
  const g = armwrestle;
  let s = g.init(Math.random, 2);
  s = g.play(g.play(s, 0, "push", faces([9])), 1, "push", faces([9]));
  assert.equal(s.marker, 0);
  assert.equal(s.last.winner, null);
  assert.equal(g.outcome(s).done, false);
  s = {...s, marker: TRACK - 1};
  s = g.play(g.play(s, 0, "push", faces([18])), 1, "push", faces([3]));
  assert.deepEqual(g.outcome(s), {done: true, winners: [0], draw: false});
  assert.deepEqual(g.moves(s, 0), []);
  const other = {...s, marker: -TRACK};
  assert.deepEqual(g.outcome(other).winners, [1]);
});

test("arm wrestling: after the last round the one ahead wins, a dead heat wrestles on", () => {
  const g = armwrestle;
  const late = {...g.init(Math.random, 2), round: MAX_ROUNDS + 1, marker: 1};
  assert.deepEqual(g.outcome(late).winners, [0]);
  assert.equal(g.outcome({...late, marker: 0}).done, false);
  assert.deepEqual(g.outcome({...late, marker: -2}).winners, [1]);
});

test("arm wrestling with a regular always ends and a better stat wins more often", () => {
  const g = armwrestle;
  let wins = 0;
  for ( let i = 0; i < 400; i++ ) {
    let s = g.init(Math.random, 2, {mods: [{bonus: 5, gm: 0}, guestMod("easy", "d20")]});
    for ( let n = 0; (n < 100) && !g.outcome(s).done; n++ ) s = g.play(s, s.turn, g.ai(s, s.turn, "easy", Math.random), Math.random);
    assert.ok(g.outcome(s).done);
    if ( g.outcome(s).winners[0] === 0 ) wins++;
  }
  assert.ok(wins > 200, `${wins} of 400`);
});

/* -------------------------------------------- */
/*  Drinking contest                            */
/* -------------------------------------------- */

test("drinking: the difficulty rises every round and follows the dice", () => {
  assert.deepEqual([1, 2, 3, 4].map(r => dcFor("d20", r)), [9, 11, 13, 15]);
  assert.ok(dcFor("crucible", 1) > dcFor("swade", 1));
  assert.equal(dcFor("crucible", 3) - dcFor("crucible", 2) > 0, true);
});

test("drinking: everybody rolls in turn, the round is settled when the last has rolled", () => {
  const g = drinking;
  let s = g.init(Math.random, 3);
  assert.equal(s.dc, 9);
  s = g.play(s, 0, "drink", faces([15]));
  assert.equal(s.turn, 1);
  assert.equal(s.round, 1);
  assert.deepEqual(g.moves(s, 0), []);
  s = g.play(s, 1, "drink", faces([4]));
  s = g.play(s, 2, "drink", faces([9]));
  assert.equal(s.round, 2);
  assert.equal(s.dc, 11);
  assert.deepEqual(s.strikes, [0, 1, 0]);
  assert.deepEqual(s.last.rows.map(r => r.pass), [true, false, true]);
  assert.equal(s.turn, 0);
  assert.deepEqual(s.rolled, [null, null, null]);
});

test("drinking: a great roll always holds and a clumsy one always fails", () => {
  const g = drinking;
  let s = g.init(Math.random, 2, {mods: [{bonus: -8, gm: 0}, {bonus: 10, gm: 0}]});
  s = g.play(g.play(s, 0, "drink", faces([20])), 1, "drink", faces([1]));
  assert.deepEqual(s.last.rows.map(r => r.pass), [true, false]);
  assert.deepEqual(s.strikes, [0, 1]);
});

test("drinking: two failures and a player is out, the last one standing wins", () => {
  const g = drinking;
  let s = g.init(Math.random, 3);
  // Seats 1 and 2 fail twice, seat 0 always passes
  for ( let round = 0; round < 2; round++ ) {
    for ( const seat of [0, 1, 2].filter(i => !s.out[i]) ) s = g.play(s, seat, "drink", faces([seat === 0 ? 19 : 2]));
  }
  assert.deepEqual(s.out, [false, true, true]);
  assert.deepEqual(g.outcome(s), {done: true, winners: [0], draw: false});
  assert.deepEqual(g.moves(s, 0), []);
});

test("drinking: out players are skipped, and an unequal round order works", () => {
  const g = drinking;
  let s = g.init(Math.random, 3);
  s = {...s, out: [false, true, false], strikes: [0, 2, 0], rolled: [null, null, null]};
  s = g.play(s, 0, "drink", faces([15]));
  assert.equal(s.turn, 2);
  s = g.play(s, 2, "drink", faces([15]));
  assert.equal(s.round, 2);
  assert.equal(s.turn, 0);
});

test("drinking: when the last ones fall together the best roll of that round wins", () => {
  const g = drinking;
  let s = g.init(Math.random, 2, {mods: [{bonus: 0, gm: 0}, {bonus: 2, gm: 0}]});
  s = {...s, strikes: [1, 1]};
  s = g.play(g.play(s, 0, "drink", faces([4])), 1, "drink", faces([3]));
  assert.deepEqual(s.out, [true, true]);
  assert.deepEqual(g.outcome(s), {done: true, winners: [1], draw: false}, "3 plus 2 beats 4");
});

test("drinking: a tie at the end is a draw", () => {
  const g = drinking;
  let s = g.init(Math.random, 2);
  s = {...s, strikes: [1, 1]};
  s = g.play(g.play(s, 0, "drink", faces([4])), 1, "drink", faces([4]));
  assert.deepEqual(g.outcome(s), {done: true, winners: [], draw: true});
  // A better roll wins
  let t = g.init(Math.random, 2);
  t = {...t, strikes: [1, 1]};
  t = g.play(g.play(t, 0, "drink", faces([4])), 1, "drink", faces([5]));
  assert.deepEqual(g.outcome(t), {done: true, winners: [1], draw: false});
});

test("drinking: a player who leaves is out and the round goes on without them", () => {
  const g = drinking;
  let s = g.init(Math.random, 3);
  s = g.play(s, 0, "drink", faces([15]));
  s = g.forfeit(s, 1);
  assert.equal(s.out[1], true);
  assert.equal(s.turn, 2);
  s = g.play(s, 2, "drink", faces([15]));
  assert.equal(s.round, 2, "the round was settled with the two who are left");
  // Down to one: the last one wins
  const last = g.forfeit(s, 2);
  assert.deepEqual(g.outcome(last), {done: true, winners: [0], draw: false});
});

test("drinking: a table of regulars and players always ends", () => {
  const g = drinking;
  for ( let i = 0; i < 200; i++ ) {
    let s = g.init(Math.random, 5, {mods: [guestMod("easy", "d20"), guestMod("medium", "d20"), guestMod("hard", "d20"), plain, plain]});
    let moves = 0;
    while ( !g.outcome(s).done && (moves++ < 300) ) s = g.play(s, s.turn, "drink", Math.random);
    assert.ok(g.outcome(s).done);
    assert.ok(moves < 80);
  }
  assert.equal(STRIKES, 2);
});

/* -------------------------------------------- */
/*  Darts                                       */
/* -------------------------------------------- */

test("darts: the total decides the ring, a great roll hits the bull's eye, a clumsy one misses", () => {
  const ring = total => ringFor("d20", {total, crit: false, fumble: false}).id;
  assert.deepEqual([3, 6, 7, 11, 12, 16, 17, 30].map(ring), ["miss", "miss", "outer", "outer", "middle", "middle", "inner", "inner"]);
  assert.equal(ringFor("d20", {total: 3, crit: true, fumble: false}).id, "bull");
  assert.equal(ringFor("d20", {total: 30, crit: false, fumble: true}).id, "miss");
  // The same aim on other dice
  assert.equal(ringFor("crucible", {total: 14, crit: false, fumble: false}).id, "middle");
});

test("darts: a dart sticks inside its ring on the board", () => {
  for ( const ring of RINGS ) for ( const f of [0, 0.5, 1] ) for ( const a of [0, 90, 200] ) {
    const {x, y} = positionOf({ring: ring.id, a, f});
    const radius = Math.hypot(x, y);
    assert.ok(radius >= ring.from - 0.2 && radius <= ring.to + 0.2, `${ring.id} ${radius}`);
  }
});

test("darts: three throws a turn, then the next seat, a round is over when everyone has thrown", () => {
  const g = darts;
  let s = g.init(Math.random, 2, {mods: [{bonus: 3, gm: 0}, plain]});
  assert.deepEqual(g.moves(s, 0), ["throw"]);
  assert.deepEqual(g.moves(s, 1), []);
  s = g.play(s, 0, "throw", faces([12]));
  assert.equal(s.last.total, 15);
  assert.equal(s.last.ring, "middle");
  assert.equal(s.scores[0], 10);
  s = g.play(s, 0, "throw", faces([9]));
  assert.equal(s.turn, 0);
  assert.equal(s.thrown, 2);
  s = g.play(s, 0, "throw", faces([20]));
  assert.equal(s.last.ring, "bull");
  assert.equal(s.bulls[0], 1);
  assert.equal(s.scores[0], 10 + 10 + 50);
  assert.equal(s.turn, 1);
  assert.equal(s.thrown, 0);
  assert.equal(s.round, 1);
  for ( let i = 0; i < THROWS; i++ ) s = g.play(s, 1, "throw", faces([1]));
  assert.equal(s.round, 2);
  assert.equal(s.turn, 0);
});

test("darts: after the last round the highest total wins, bull's eyes break a tie, else a draw", () => {
  const g = darts;
  const base = g.init(Math.random, 3);
  const done = patch => ({...base, round: ROUNDS + 1, ...patch});
  assert.deepEqual(g.outcome(done({scores: [40, 55, 30]})), {done: true, winners: [1], draw: false});
  assert.deepEqual(g.outcome(done({scores: [55, 55, 30], bulls: [0, 1, 0]})), {done: true, winners: [1], draw: false});
  assert.deepEqual(g.outcome(done({scores: [55, 55, 30], bulls: [1, 1, 0]})), {done: true, winners: [], draw: true});
  assert.equal(g.outcome({...base, round: ROUNDS}).done, false);
  assert.deepEqual(g.moves(done({scores: [1, 2, 3]}), 0), []);
});

test("darts: a player who leaves is out, the last one wins", () => {
  const g = darts;
  let s = g.init(Math.random, 3);
  s = g.forfeit(s, 0);
  assert.equal(s.turn, 1);
  assert.equal(s.out[0], true);
  s = g.forfeit(s, 2);
  assert.deepEqual(g.outcome(s), {done: true, winners: [1], draw: false});
});

test("darts: a whole game with a regular always ends after the rounds", () => {
  const g = darts;
  for ( let i = 0; i < 100; i++ ) {
    let s = g.init(Math.random, 3, {mods: [plain, guestMod("hard", "d20"), guestMod("easy", "d20")]});
    let moves = 0;
    while ( !g.outcome(s).done && (moves < 100) ) {
      s = g.play(s, s.turn, "throw", Math.random);
      moves++;
    }
    assert.equal(moves, ROUNDS * THROWS * 3, "every seat threw the same number of darts");
    assert.ok(g.outcome(s).done);
  }
});

/* -------------------------------------------- */
/*  Games list and stakes                       */
/* -------------------------------------------- */

test("the contests are games with regulars, and a stake goes into one pot like at liar's dice", () => {
  for ( const id of CONTESTS ) {
    assert.ok(GAMES[id], id);
    assert.equal(GAMES[id].guests, true);
    assert.ok(stakeGame(id), id);
  }
  const table = {game: "armwrestle", seats: [{kind: "user"}, {kind: "user"}], result: {winners: [1]}, stake: {amount: 10}};
  assert.equal(potOf(table), 20);
  assert.deepEqual(settleStake(table).credits, [0, 20]);
  assert.deepEqual(settleStake({...table, result: {winners: [], draw: true}}).credits, [10, 10]);
});

/* -------------------------------------------- */
/*  Character stats                             */
/* -------------------------------------------- */

const dnd5eActor = {name: "Hero", type: "character", system: {
  skills: {ath: {total: 7}}, abilities: {str: {mod: 3}, con: {mod: 2, save: {value: 5}}, dex: {mod: 4}}}};

test("dnd5e: Athletics, the Constitution save and Dexterity, the save also as a plain number", () => {
  assert.deepEqual(readActor("dnd5e", dnd5eActor, "armwrestle"), {bonus: 7, stat: "athletics"});
  assert.deepEqual(readActor("dnd5e", dnd5eActor, "drinking"), {bonus: 5, stat: "conSave"});
  assert.deepEqual(readActor("dnd5e", dnd5eActor, "darts"), {bonus: 4, stat: "dexterity"});
  const old = {system: {skills: {}, abilities: {str: {mod: 3}, con: {mod: 2, save: 4}, dex: {mod: 1}}}};
  assert.deepEqual(readActor("dnd5e", old, "armwrestle"), {bonus: 3, stat: "strength"});
  assert.deepEqual(readActor("dnd5e", old, "drinking"), {bonus: 4, stat: "conSave"});
  assert.deepEqual(readActor("dnd5e", {system: {abilities: {con: {mod: 2}}}}, "drinking"), {bonus: 2, stat: "constitution"});
});

test("PF2e and Starfinder 2e: skill and save modifiers, the attribute modifier for aim", () => {
  const actor = {skills: {athletics: {mod: 9}}, saves: {fortitude: {mod: 8}}, system: {abilities: {dex: {mod: 3}}}};
  for ( const id of ["pf2e", "sf2e"] ) {
    assert.deepEqual(readActor(id, actor, "armwrestle"), {bonus: 9, stat: "athletics"});
    assert.deepEqual(readActor(id, actor, "drinking"), {bonus: 8, stat: "fortitude"});
    assert.deepEqual(readActor(id, actor, "darts"), {bonus: 3, stat: "dexterity"});
  }
  const bare = {system: {skills: {athletics: {mod: 5}}, saves: {fortitude: {value: 4}}, abilities: {str: {mod: 2}, con: {mod: 1}, dex: {mod: 0}}}};
  assert.equal(readActor("pf2e", bare, "armwrestle").bonus, 5);
  assert.equal(readActor("pf2e", bare, "darts").bonus, 0);
});

test("Savage Worlds: the die of the skill, else of the attribute, and the wild die for a wild card", () => {
  const skill = (swid, sides, modifier = 0) => ({type: "skill", system: {swid, die: {sides, modifier}, "wild-die": {sides: 6}}});
  const actor = {isWildcard: true, items: {contents: [skill("athletics", 10, 1)]}, system: {attributes: {
    strength: {die: {sides: 8, modifier: 0}, "wild-die": {sides: 6}}, vigor: {die: {sides: 6, modifier: 0}, "wild-die": {sides: 8}},
    agility: {die: {sides: 12, modifier: 0}, "wild-die": {sides: 6}}}}};
  assert.deepEqual(readActor("swade", actor, "armwrestle"), {bonus: 1, stat: "athletics", die: 10, wild: true, wildDie: 6});
  assert.deepEqual(readActor("swade", actor, "drinking"), {bonus: 0, stat: "vigor", die: 6, wild: true, wildDie: 8});
  assert.deepEqual(readActor("swade", actor, "darts"), {bonus: 0, stat: "agility", die: 12, wild: true, wildDie: 6});
  assert.equal(readActor("swade", {...actor, isWildcard: false}, "darts").wild, false);
  assert.equal(systemProfile("swade"), "swade");
});

test("Crucible and Daggerheart", () => {
  const crucible = {system: {skills: {athletics: {score: 5}}}, getAbilityBonus: list => list.length * 2};
  assert.deepEqual(readActor("crucible", crucible, "armwrestle"), {bonus: 5, stat: "athletics"});
  assert.deepEqual(readActor("crucible", crucible, "drinking"), {bonus: 4, stat: "fortitude"});
  assert.deepEqual(readActor("crucible", crucible, "darts"), {bonus: 2, stat: "dexterity"});
  assert.equal(systemProfile("crucible"), "crucible");
  const dh = {system: {traits: {strength: {value: 2}, finesse: {value: -1}}}};
  assert.deepEqual(readActor("daggerheart", dh, "armwrestle"), {bonus: 2, stat: "strength"});
  assert.deepEqual(readActor("daggerheart", dh, "darts"), {bonus: -1, stat: "finesse"});
  assert.equal(systemProfile("daggerheart"), "daggerheart");
});

// A hero as the system stores one: every attribute under base.basicAttributes, talents as items with a sid
const dsaHero = (attributes, talents = {}) => ({name: "Hero", type: "character",
  system: {base: {basicAttributes: Object.fromEntries(Object.entries(attributes).map(([key, value]) => [key, {value}]))}},
  items: {contents: Object.entries(talents).map(([sid, value]) => ({name: "Any name",
    type: sid === "talent-wurfmesser" ? "combatTalent" : "talent", system: {sid, value, category: "physical", type: "basic"}}))}});

test("The Dark Eye 4.1: strength alone, Carousing with constitution, throwing knives with dexterity", () => {
  const hero = dsaHero({strength: 15, constitution: 14, dexterity: 12}, {"talent-athletik": 9, "talent-zechen": 7, "talent-wurfmesser": 3});
  assert.deepEqual(readActor("dsa-41", hero, "armwrestle"), {bonus: 5, stat: "bodyStrength"});
  assert.deepEqual(readActor("dsa-41", hero, "drinking"), {bonus: 6, stat: "carousing"});
  assert.deepEqual(readActor("dsa-41", hero, "darts"), {bonus: 3, stat: "throwingKnives"});
  assert.equal(systemProfile("dsa-41"), "d20");
  // Without the talent the attribute counts alone, a weak one takes something away
  const plain = dsaHero({strength: 8, constitution: 11, dexterity: 13});
  assert.deepEqual(readActor("dsa-41", plain, "armwrestle"), {bonus: -2, stat: "bodyStrength"});
  assert.deepEqual(readActor("dsa-41", plain, "drinking"), {bonus: 1, stat: "constitution"});
  assert.deepEqual(readActor("dsa-41", plain, "darts"), {bonus: 3, stat: "fingers"});
});

test("The Dark Eye 4.1: a character nobody filled in rolls plain dice and is no problem for the self-test", () => {
  const chest = dsaHero({strength: 0, constitution: 0, dexterity: 0});
  for ( const contest of CONTESTS ) assert.deepEqual(readActor("dsa-41", chest, contest), {bonus: 0, stat: null});
  assert.deepEqual(checkStatPaths("dsa-41", [chest]).missing, []);
  assert.deepEqual(checkStatPaths("dsa-41", [dsaHero({strength: 12, constitution: 12, dexterity: 12})]).missing, []);
  assert.deepEqual(checkStatPaths("dsa-41", [{name: "Changed", type: "character", system: {}}]).missing, ["strength", "toughness", "aim"]);
});

test("The Dark Eye 4.1: the stats shown to the players have their names in German and English", async () => {
  const full = dsaHero({strength: 12, constitution: 12, dexterity: 12}, {"talent-zechen": 1, "talent-wurfmesser": 1});
  const plain = dsaHero({strength: 12, constitution: 12, dexterity: 12});
  for ( const lang of ["de", "en"] ) {
    const names = JSON.parse(await readFile(new URL(`../lang/${lang}.json`, import.meta.url), "utf8")).STG.Stat;
    for ( const hero of [full, plain] ) for ( const contest of CONTESTS ) assert.ok(names[readActor("dsa-41", hero, contest).stat], `${lang} ${contest}`);
  }
});

test("an unknown system, a missing character or a failing reader give a plain roll", () => {
  assert.deepEqual(readActor("shadowdark", dnd5eActor, "darts"), {bonus: 0, stat: null});
  assert.deepEqual(readActor("dnd5e", null, "darts"), {bonus: 0, stat: null});
  const broken = {name: "Broken", get system() { throw new Error("boom"); }};
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.deepEqual(readActor("dnd5e", broken, "darts"), {bonus: 0, stat: null});
  }
  finally {
    console.warn = warn;
  }
  assert.equal(systemProfile("shadowdark"), "d20");
});

const seats = [{kind: "user", userId: "u1", name: "A"}, {kind: "user", userId: "u2", name: "B"}, {kind: "guest", guest: "jasper", level: "hard"}];
const actorOf = seat => (seat.userId === "u1" ? dnd5eActor : null);

test("the table's modifiers: character stats, the GM's extra, the regular's level", () => {
  const {profile, mods} = contestMods({contest: "armwrestle", system: "dnd5e", enabled: true, seats, actorOf, bonuses: {u1: 2, u2: -1}});
  assert.equal(profile, "d20");
  assert.deepEqual(mods[0], {bonus: 7, gm: 2, stat: "athletics"});
  assert.deepEqual(mods[1], {bonus: 0, gm: -1, stat: null}, "no character: only the GM's extra");
  assert.equal(mods[2].bonus, 5);
  assert.equal(mods[2].stat, "regular");
});

test("with the setting off every player rolls a plain d20, the regulars keep their level", () => {
  const {profile, mods} = contestMods({contest: "darts", system: "crucible", enabled: false, seats, actorOf, bonuses: {u1: 4}});
  assert.equal(profile, "d20");
  assert.deepEqual(mods[0], {bonus: 0, gm: 0, stat: null});
  assert.deepEqual(mods[1], {bonus: 0, gm: 0, stat: null});
  assert.equal(mods[2].bonus, 5);
});

test("on Crucible the table rolls 3d8", () => {
  const {profile} = contestMods({contest: "drinking", system: "crucible", enabled: true, seats, actorOf});
  assert.equal(profile, "crucible");
});

test("the formula shows the dice, the stat and the GM's extra", () => {
  assert.deepEqual(formulaParts("d20", {bonus: 3, gm: 1, stat: "athletics"}), {dice: "d20", wild: null, bonus: 3, gm: 1, stat: "athletics"});
  assert.equal(formulaParts("crucible", {bonus: 2}).dice, "3d8");
  assert.equal(formulaParts("daggerheart", {bonus: 2}).dice, "2d12");
  assert.deepEqual([formulaParts("swade", {die: 8, wild: true, wildDie: 6}).dice, formulaParts("swade", {die: 8, wild: true, wildDie: 6}).wild], ["d8", "d6"]);
  assert.equal(formulaParts("swade", {die: 8, wild: false}).wild, null);
});

test("the self-test finds a character and names the stats it could not read", () => {
  assert.deepEqual(checkStatPaths("dnd5e", [dnd5eActor]), {checked: true, name: "Hero", missing: []});
  assert.deepEqual(checkStatPaths("dnd5e", [{name: "Npc", type: "npc"}]), {checked: false, missing: []});
  assert.deepEqual(checkStatPaths("shadowdark", [dnd5eActor]), {checked: false, missing: []});
  const empty = {name: "Empty", type: "character", system: {}};
  assert.deepEqual(checkStatPaths("dnd5e", [empty]).missing, ["strength", "toughness", "aim"]);
  assert.deepEqual(Object.keys(ADAPTERS).sort(), ["crucible", "daggerheart", "dnd5e", "dsa-41", "pf2e", "sf2e", "swade"]);
});
