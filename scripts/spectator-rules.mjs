/**
 * Rules of watching, without Foundry: who watches which table (a presence list kept in memory, never in the world),
 * the pause between cheers, and which running table a player who is not seated may be invited to watch. Kept pure so
 * Node can test them.
 */

/** A watcher that did not send a sign of life for this long (milliseconds) is gone. */
export const WATCH_TTL = 45 * 1000;

/** How often a watching client repeats its sign of life. */
export const HEARTBEAT = 15 * 1000;

/** The pause between two cheers of one user. */
export const CHEER_GAP = 4 * 1000;

/** How long the bubble of a cheer stays on the felt. */
export const BUBBLE_MS = 3 * 1000;

/** The reactions of a watcher, with their icons. */
export const CHEERS = {applause: "fa-hands-clapping", awe: "fa-face-surprise", toast: "fa-beer-mug-empty"};

/**
 * Is this a cheer we know?
 * @param {*} id
 * @returns {boolean}
 */
export function validCheer(id) {
  return (typeof id === "string") && Object.hasOwn(CHEERS, id);
}

/**
 * Remember that a user watches a table (or, with no table, that they stopped).
 * @param {Map<string, {tableId: string, at: number}>} map
 * @param {string} userId
 * @param {string|null} tableId
 * @param {number} now
 * @returns {Map}
 */
export function noteWatcher(map, userId, tableId, now) {
  if ( !userId ) return map;
  if ( (typeof tableId === "string") && tableId ) map.set(userId, {tableId, at: now});
  else map.delete(userId);
  return map;
}

/**
 * Forget the watchers who sent no sign of life for a while.
 * @param {Map} map
 * @param {number} now
 * @param {number} [ttl]
 * @returns {string[]}   The users removed
 */
export function pruneWatchers(map, now, ttl = WATCH_TTL) {
  const gone = [];
  for ( const [userId, entry] of map ) {
    if ( (now - entry.at) >= ttl ) gone.push(userId);
  }
  for ( const userId of gone ) map.delete(userId);
  return gone;
}

/**
 * The users who watch a table now, in a stable order.
 * @param {Map} map
 * @param {string} tableId
 * @param {object} [options]
 * @param {number} [options.now]
 * @param {number} [options.ttl]
 * @param {Iterable<string>} [options.exclude]   Users who do not count, such as the ones who sit at the table
 * @param {(userId: string) => boolean} [options.online]   Users who are not online do not count
 * @returns {string[]}
 */
export function watchersAt(map, tableId, {now = Date.now(), ttl = WATCH_TTL, exclude = [], online = () => true} = {}) {
  const skip = new Set(exclude);
  return [...map].filter(([userId, entry]) => (entry.tableId === tableId) && ((now - entry.at) < ttl)
    && !skip.has(userId) && online(userId)).map(([userId]) => userId).sort();
}

/**
 * May this user cheer now? Records the cheer when it is allowed. The sender asks it before sending, every receiver
 * asks it again with its own clock, so a changed client cannot flood the bubbles.
 * @param {Map<string, number>} last
 * @param {string} userId
 * @param {number} now
 * @param {number} [gap]
 * @returns {boolean}
 */
export function tryCheer(last, userId, now, gap = CHEER_GAP) {
  if ( !userId ) return false;
  const before = last.get(userId);
  if ( (before !== undefined) && ((now - before) < gap) ) return false;
  last.set(userId, now);
  return true;
}

/**
 * The running table with a user seat that a player who sits nowhere may be invited to watch.
 * @param {object[]} tables
 * @param {string} userId
 * @param {string[]} [done]   Tables this player was already invited to
 * @returns {object|null}
 */
export function tableToWatch(tables, userId, done = []) {
  const skip = new Set(done);
  if ( tables.some(table => (table.status !== "done") && table.seats.some(seat => (seat.userId === userId) && !seat.left)) ) return null;
  return tables.find(table => (table.status === "playing") && !skip.has(table.id)
    && table.seats.some(seat => (seat.kind === "user") && seat.userId && !seat.left)) ?? null;
}

/**
 * Names of the users who sit at a table, for the invitation.
 * @param {object} table
 * @returns {string[]}
 */
export function playerNames(table) {
  return table.seats.filter(seat => (seat.kind === "user") && !seat.left).map(seat => seat.name ?? "?");
}
