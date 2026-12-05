import assert from "node:assert/strict";
import test from "node:test";
import {LOBBY_HOURS, LOBBY_MODES, arrivalAllowed, cleanLobby, endsWithPause, lobbyIsOpen, openSign} from "../scripts/suggest-rules.mjs";

const NOW = 1_000_000_000_000;
const HOUR = 60 * 60 * 1000;
const base = {enabled: true, paused: true, isPlayer: true, arrived: false, running: false, now: NOW, lastAt: null};

test("a player who arrives at a paused game gets a suggestion", () => {
  assert.equal(arrivalAllowed(base), true);
});

test("not when the game runs, the GM turned suggestions off or a GM arrived", () => {
  assert.equal(arrivalAllowed({...base, paused: false}), false);
  assert.equal(arrivalAllowed({...base, enabled: false}), false);
  assert.equal(arrivalAllowed({...base, isPlayer: false}), false);
});

test("once per player and not while a suggestion still runs", () => {
  assert.equal(arrivalAllowed({...base, arrived: true}), false);
  assert.equal(arrivalAllowed({...base, running: true}), false);
});

test("the pause between suggestions holds for arrivals too", () => {
  assert.equal(arrivalAllowed({...base, lastAt: NOW - 60 * 1000}), false);
  assert.equal(arrivalAllowed({...base, lastAt: NOW - 11 * 60 * 1000}), true);
});

test("the open tavern is stored as an id and a time, anything else is closed", () => {
  assert.deepEqual(cleanLobby({id: "a", at: 5}), {id: "a", at: 5, mode: "session"});
  assert.deepEqual(cleanLobby({id: "a"}), {id: "a", at: 0, mode: "session"});
  for ( const bad of [null, undefined, {}, [], "x", {id: ""}, {id: 3}] ) assert.equal(cleanLobby(bad), null);
});

test("the tavern is open while switched on and paused, and closes by itself after a long evening", () => {
  const lobby = {id: "a", at: NOW - HOUR};
  assert.equal(lobbyIsOpen(lobby, {paused: true, now: NOW}), true);
  assert.equal(lobbyIsOpen(lobby, {paused: false, now: NOW}), false);
  assert.equal(lobbyIsOpen(null, {paused: true, now: NOW}), false);
  assert.equal(lobbyIsOpen({id: "a", at: NOW - (LOBBY_HOURS + 1) * HOUR}, {paused: true, now: NOW}), false);
});

test("every tip is one or two short sentences in both languages", async () => {
  const {readFile} = await import("node:fs/promises");
  for ( const lang of ["en", "de"] ) {
    const file = JSON.parse(await readFile(new URL(`../lang/${lang}.json`, import.meta.url), "utf8"));
    const {sample, ...tips} = file.STG.Tips;
    assert.ok(Object.keys(tips).length >= 3 && Object.keys(tips).length <= 6);
    for ( const [key, text] of Object.entries(tips) ) {
      assert.ok(text.length <= 140, `${lang} ${key}: ${text.length}`);
      assert.ok(!/[;–—]| - /.test(text), `${lang} ${key} punctuation`);
    }
  }
});

test("a tavern stored before the modes existed is the one until the session starts, an unknown mode too", () => {
  assert.deepEqual(LOBBY_MODES, ["session", "permanent"]);
  assert.equal(cleanLobby({id: "a", at: 1}).mode, "session");
  assert.equal(cleanLobby({id: "a", at: 1, mode: "forever"}).mode, "session");
  assert.equal(cleanLobby({id: "a", at: 1, mode: "permanent"}).mode, "permanent");
});

test("the permanent tavern is open paused or not, with no end after hours, but only while a GM is online", () => {
  const lobby = {id: "a", at: NOW - 100 * HOUR, mode: "permanent"};
  assert.equal(lobbyIsOpen(lobby, {paused: false, now: NOW}), true);
  assert.equal(lobbyIsOpen(lobby, {paused: true, now: NOW}), true);
  assert.equal(lobbyIsOpen(lobby, {paused: false, now: NOW, gmOnline: false}), false);
});

test("the tavern until the session starts does not care about the GM being online, it cares about the pause", () => {
  const lobby = {id: "a", at: NOW, mode: "session"};
  assert.equal(lobbyIsOpen(lobby, {paused: true, now: NOW, gmOnline: false}), true);
  assert.equal(lobbyIsOpen(lobby, {paused: false, now: NOW}), false);
});

test("only the permanent tavern with a GM online shows the open sign", () => {
  assert.equal(openSign({id: "a", mode: "permanent"}, true), true);
  assert.equal(openSign({id: "a", mode: "permanent"}, false), false);
  assert.equal(openSign({id: "a", mode: "session"}, true), false);
  assert.equal(openSign(null, true), false);
});

test("resuming the game ends the tavern until the session starts and leaves the permanent one", () => {
  assert.equal(endsWithPause({id: "a", mode: "session"}), true);
  assert.equal(endsWithPause({id: "a"}), true);
  assert.equal(endsWithPause({id: "a", mode: "permanent"}), false);
  assert.equal(endsWithPause(null), false);
});
