import assert from "node:assert/strict";
import test from "node:test";

// tables.mjs reads the settings, the actors and the game system when a contest starts
const values = new Map([["pigGoal", 50], ["contestStats", true], ["contestBonuses", {}]]);
const hero = {name: "Hero", type: "character", system: {skills: {ath: {total: 6}}, abilities: {str: {mod: 3}, con: {mod: 2, save: {value: 4}}, dex: {mod: 1}}}};
const actors = {hero1: hero};
const users = {u1: {id: "u1", character: hero}, u2: {id: "u2", character: null}};
globalThis.game = {settings: {get: (module, key) => values.get(key), set: async () => {}}, system: {id: "dnd5e"}, actors: {get: id => actors[id]},
  users: {get: id => users[id]}};
globalThis.CONFIG = {Dice: {randomUniform: () => 0.5}};
globalThis.foundry = {utils: {deepClone: value => structuredClone(value)}};

const {__test__} = await import("../scripts/tables.mjs");

const open = game => ({id: "t1", game, status: "open", result: null, state: null, seats: [
  {kind: "user", userId: "u1", name: "Hero"}, {kind: "user", userId: "u2", name: "Nobody"}]});

test("a contest starts with the stats of the seats' characters", () => {
  const table = __test__.start(open("armwrestle"));
  assert.equal(table.status, "playing");
  assert.equal(table.state.profile, "d20");
  assert.deepEqual(table.state.mods[0], {bonus: 6, gm: 0, stat: "athletics"});
  assert.deepEqual(table.state.mods[1], {bonus: 0, gm: 0, stat: null});
});

test("every contest reads its own stat", () => {
  assert.deepEqual(__test__.start(open("drinking")).state.mods[0].stat, "conSave");
  assert.deepEqual(__test__.start(open("darts")).state.mods[0].stat, "dexterity");
});

test("the character who bets is the one who rolls", () => {
  const strong = {name: "Strong", type: "character", system: {skills: {ath: {total: 11}}}};
  actors.strong = strong;
  const table = open("armwrestle");
  table.seats[0] = {...table.seats[0], actorId: "strong"};
  assert.equal(__test__.start(table).state.mods[0].bonus, 11);
  delete actors.strong;
});

test("the GM's extra is added to the stat", () => {
  values.set("contestBonuses", {u1: 2, u2: 3});
  const mods = __test__.start(open("armwrestle")).state.mods;
  assert.deepEqual([mods[0].bonus, mods[0].gm, mods[1].gm], [6, 2, 3]);
  values.set("contestBonuses", {});
});

test("with the setting off every player rolls a plain die", () => {
  values.set("contestStats", false);
  values.set("contestBonuses", {u1: 4});
  const mods = __test__.start(open("darts")).state.mods;
  assert.deepEqual(mods, [{bonus: 0, gm: 0, stat: null}, {bonus: 0, gm: 0, stat: null}]);
  values.set("contestStats", true);
  values.set("contestBonuses", {});
});

test("a regular carries the bonus of its level, the other games get nothing extra", () => {
  const table = open("armwrestle");
  table.seats[1] = {kind: "guest", guest: "jasper", level: "hard"};
  assert.equal(__test__.start(table).state.mods[1].bonus, 5);
  assert.equal(__test__.start(open("tictactoe")).state.mods, undefined);
});
