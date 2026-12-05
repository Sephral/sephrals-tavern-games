/**
 * Watching and cheering. Who watches which table lives in memory only: every client broadcasts the table it watches over
 * the module socket, repeats it as a heartbeat and says goodbye when it stops, so nothing is written to the world. A new
 * window asks everybody with a hello and the watchers answer. Cheers are short reactions of watchers: every client that
 * shows the table draws a bubble for about three seconds, and every receiver checks the pause between cheers itself.
 */

import {MODULE_ID, SOCKET, setting, t} from "./config.mjs";
import {BUBBLE_MS, CHEERS, HEARTBEAT, noteWatcher, pruneWatchers, tryCheer, validCheer, watchersAt} from "./spectator-rules.mjs";
import {tables} from "./tables.mjs";
import {countFeature} from "./usage.mjs";
import {tipUsed} from "./tips.mjs";

/** Usage counters of watching. */
export const WATCH_FEATURES = {start: "spectateStart", cheer: "cheerSent", offerShown: "watchOfferShown", offerJoin: "watchOfferJoin"};

/** Who watches what: user id -> {tableId, at}. */
const watchers = new Map();

/** When each user cheered last, by this client's clock. */
const lastCheer = new Map();

/** The bubbles on the felts: {id, tableId, text, icon, at}. */
let bubbles = [];

/** The table this client announces, and the heartbeat while it does. */
let mine = null;
let beat = null;

/** Tables this browser session counted a start of watching for. */
const counted = new Set();

/** Who wants to know when something changed (the tavern window): a redraw for the watchers, a light one for the bubbles. */
let listener = null;
let bubbleListener = null;
let pending = null;

/** The watchers as the window last drew them, so a heartbeat that changes nothing does not redraw it (a redraw would
 * throw away what a player is typing in a form of the window). */
let drawn = "";

/**
 * The watchers of every table as one string, without the times.
 * @returns {string}
 */
function signature() {
  return JSON.stringify([...watchers].map(([userId, entry]) => [userId, entry.tableId]).sort());
}

/**
 * Tell the tavern window to redraw when the watchers changed, at most every 250 ms.
 */
function changed() {
  if ( pending ) return;
  pending = setTimeout(() => {
    pending = null;
    const now = signature();
    if ( now === drawn ) return;
    drawn = now;
    listener?.();
  }, 250);
}

/**
 * Who wants to hear about changes of the watchers, and about the bubbles (which only need to be drawn again).
 * @param {() => void} fn
 * @param {() => void} [bubbles]
 */
export function onWatchChange(fn, bubbles = null) {
  listener = fn;
  bubbleListener = bubbles;
}

/**
 * The names of the users who watch a table, without the ones seated there.
 * @param {string} tableId
 * @returns {string[]}
 */
export function watcherNames(tableId) {
  const table = tables().find(x => x.id === tableId);
  const seated = (table?.seats ?? []).filter(seat => !seat.left).map(seat => seat.userId);
  pruneWatchers(watchers, Date.now());
  return watchersAt(watchers, tableId, {exclude: seated, online: id => !!game.users.get(id)?.active})
    .map(id => game.users.get(id)?.name ?? "?").sort((a, b) => a.localeCompare(b));
}

/**
 * Is cheering on in this world?
 * @returns {boolean}
 */
export function cheersOn() {
  return setting("cheers") !== false;
}

/**
 * The bubbles of a table that are still showing.
 * @param {string} tableId
 * @returns {{id: string, text: string, icon: string, elapsed: number}[]}
 */
export function bubblesOf(tableId) {
  const now = Date.now();
  bubbles = bubbles.filter(b => (now - b.at) < BUBBLE_MS);
  return bubbles.filter(b => b.tableId === tableId).map(b => ({id: b.id, text: b.text, icon: b.icon, elapsed: now - b.at}));
}

/** Say which table this client watches now (or none), and keep saying it. */
export function announce(tableId) {
  const next = tableId ?? null;
  if ( next !== mine ) {
    mine = next;
    noteWatcher(watchers, game.user.id, mine, Date.now());
    game.socket.emit(SOCKET, {type: "watch", tableId: mine});
    if ( mine && !counted.has(mine) ) {
      counted.add(mine);
      countFeature(MODULE_ID, WATCH_FEATURES.start);
      tipUsed(MODULE_ID, WATCH_FEATURES.start);
    }
    changed();
  }
  if ( mine && !beat ) {
    beat = setInterval(() => {
      noteWatcher(watchers, game.user.id, mine, Date.now());
      game.socket.emit(SOCKET, {type: "watch", tableId: mine});
      pruneWatchers(watchers, Date.now());
    }, HEARTBEAT);
  }
  else if ( !mine && beat ) {
    clearInterval(beat);
    beat = null;
  }
}

/** A new window asks everybody who watches what. */
export function hello() {
  game.socket.emit(SOCKET, {type: "hello"});
}

/**
 * A user went offline.
 * @param {User} user
 * @param {boolean} connected
 */
export function userConnected(user, connected) {
  if ( connected ) return;
  noteWatcher(watchers, user.id, null, Date.now());
  changed();
}

/**
 * Put a bubble on the felt of a table.
 * @param {string} tableId
 * @param {string} cheer
 * @param {string} name
 */
function addBubble(tableId, cheer, name) {
  bubbles.push({id: foundry.utils.randomID(), tableId, icon: CHEERS[cheer], at: Date.now(),
    text: t(`STG.Cheer.${cheer}.bubble`, {name})});
  bubbleListener?.();
  setTimeout(() => bubbleListener?.(), BUBBLE_MS + 100);
}

/**
 * A watcher cheers: refused while the pause between cheers runs or cheering is off.
 * @param {string} tableId
 * @param {string} cheer
 * @returns {boolean}   Whether the cheer went out
 */
export function sendCheer(tableId, cheer) {
  if ( !cheersOn() || !validCheer(cheer) ) return false;
  if ( !tryCheer(lastCheer, game.user.id, Date.now()) ) return false;
  game.socket.emit(SOCKET, {type: "cheer", tableId, cheer});
  addBubble(tableId, cheer, game.user.name);
  countFeature(MODULE_ID, WATCH_FEATURES.cheer);
  return true;
}

/**
 * A broadcast of another client.
 * @param {object} message
 * @param {User} sender
 */
export function handleBroadcast(message, sender) {
  if ( message.type === "watch" ) {
    noteWatcher(watchers, sender.id, (typeof message.tableId === "string") ? message.tableId : null, Date.now());
    changed();
  }
  else if ( message.type === "hello" ) {
    if ( mine ) game.socket.emit(SOCKET, {type: "watch", tableId: mine}, {recipients: [sender.id]});
  }
  else if ( message.type === "cheer" ) {
    // Checked again here: only a watcher of a running table may cheer, only while cheering is on, one per pause
    const table = tables().find(x => x.id === message.tableId);
    if ( !cheersOn() || !validCheer(message.cheer) || !table || (table.status !== "playing") ) return;
    if ( table.seats.some(seat => (seat.userId === sender.id) && !seat.left) ) return;
    if ( !tryCheer(lastCheer, sender.id, Date.now()) ) return;
    addBubble(table.id, message.cheer, sender.name);
  }
}
