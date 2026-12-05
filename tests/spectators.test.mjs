import assert from "node:assert/strict";
import test from "node:test";
import {
  BUBBLE_MS, CHEERS, CHEER_GAP, HEARTBEAT, WATCH_TTL, noteWatcher, playerNames, pruneWatchers, tableToWatch, tryCheer, validCheer, watchersAt
} from "../scripts/spectator-rules.mjs";

const NOW = 1_000_000;

test("a heartbeat comes well before a watcher counts as gone", () => {
  assert.ok(HEARTBEAT * 2 < WATCH_TTL);
  assert.equal(BUBBLE_MS, 3000);
});

test("three cheers, each with an icon, nothing else is accepted", () => {
  assert.deepEqual(Object.keys(CHEERS), ["applause", "awe", "toast"]);
  for ( const icon of Object.values(CHEERS) ) assert.match(icon, /^fa-/);
  for ( const id of Object.keys(CHEERS) ) assert.equal(validCheer(id), true);
  for ( const bad of ["", "boo", null, undefined, 3, {}, "toString", "__proto__"] ) assert.equal(validCheer(bad), false);
});

test("a watcher is noted, moves to another table and is removed without a table", () => {
  const map = new Map();
  noteWatcher(map, "u1", "t1", NOW);
  noteWatcher(map, "u2", "t1", NOW);
  noteWatcher(map, "u1", "t2", NOW + 5);
  assert.deepEqual(watchersAt(map, "t1", {now: NOW}), ["u2"]);
  assert.deepEqual(watchersAt(map, "t2", {now: NOW}), ["u1"]);
  noteWatcher(map, "u1", null, NOW + 6);
  assert.deepEqual(watchersAt(map, "t2", {now: NOW}), []);
  noteWatcher(map, "", "t1", NOW);
  assert.equal(map.size, 1);
});

test("stale watchers are pruned, fresh ones stay", () => {
  const map = new Map();
  noteWatcher(map, "old", "t1", NOW - WATCH_TTL);
  noteWatcher(map, "fresh", "t1", NOW - WATCH_TTL + 1000);
  assert.deepEqual(pruneWatchers(map, NOW), ["old"]);
  assert.deepEqual([...map.keys()], ["fresh"]);
});

test("the list leaves out seated and offline users and expired entries, sorted", () => {
  const map = new Map();
  noteWatcher(map, "c", "t1", NOW);
  noteWatcher(map, "a", "t1", NOW);
  noteWatcher(map, "seat", "t1", NOW);
  noteWatcher(map, "off", "t1", NOW);
  noteWatcher(map, "stale", "t1", NOW - WATCH_TTL - 1);
  assert.deepEqual(watchersAt(map, "t1", {now: NOW, exclude: ["seat"], online: id => id !== "off"}), ["a", "c"]);
});

test("one cheer per user every four seconds, the others are not held back", () => {
  const last = new Map();
  assert.equal(tryCheer(last, "u1", NOW), true);
  assert.equal(tryCheer(last, "u1", NOW + CHEER_GAP - 1), false);
  assert.equal(tryCheer(last, "u2", NOW + 10), true);
  assert.equal(tryCheer(last, "u1", NOW + CHEER_GAP), true);
  assert.equal(tryCheer(last, "", NOW), false);
});

test("a refused cheer does not restart the pause", () => {
  const last = new Map();
  tryCheer(last, "u1", NOW);
  tryCheer(last, "u1", NOW + 3000);
  assert.equal(tryCheer(last, "u1", NOW + CHEER_GAP), true);
});

const seat = (userId, extra = {}) => ({kind: "user", userId, name: userId.toUpperCase(), ...extra});
const table = (id, status, seats) => ({id, status, seats});

test("the invitation names a running table with a user seat for someone who sits nowhere", () => {
  const tables = [table("w", "open", [seat("a")]), table("g", "playing", [{kind: "guest"}, {kind: "guest"}]), table("r", "playing", [seat("a"), seat("b")])];
  assert.equal(tableToWatch(tables, "c").id, "r");
});

test("not for a seated player, a table already offered or a finished one", () => {
  const tables = [table("r", "playing", [seat("a"), seat("b")]), table("d", "done", [seat("a")])];
  assert.equal(tableToWatch(tables, "a"), null);
  assert.equal(tableToWatch(tables, "c", ["r"]), null);
  assert.equal(tableToWatch([tables[1]], "c"), null);
});

test("someone who left a table may be invited, someone still seated at another table may not", () => {
  const gone = table("r", "playing", [seat("a"), seat("c", {left: true})]);
  assert.equal(tableToWatch([gone], "c").id, "r");
  const other = table("o", "open", [seat("c")]);
  assert.equal(tableToWatch([gone, other], "c"), null);
});

test("the invitation lists the users at the table, not the regulars or those who left", () => {
  assert.deepEqual(playerNames(table("r", "playing", [seat("a"), {kind: "guest", guest: "bertram"}, seat("b", {left: true}), seat("c")])), ["A", "C"]);
});
