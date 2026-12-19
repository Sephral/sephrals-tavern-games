/**
 * Rules of the break suggestion, without Foundry: which game to suggest, when an offer may come and how long it
 * lasts, and who still gets the two line introduction. Kept pure so Node can test them.
 */

/** Minutes an offer stays on the players' screens. */
export const OFFER_MINUTES = 10;

/** An offer made by a pause comes at most this often (milliseconds). */
export const OFFER_COOLDOWN = 10 * 60 * 1000;

/**
 * @typedef GameInfo
 * @property {number} min      Fewest players
 * @property {number} max      Most players
 * @property {boolean} guests  A tavern guest can play it
 */

/**
 * The game to suggest: one that fits the table, the least played first (a game nobody ever started comes before
 * any other), not the one suggested last unless it is the only one.
 * @param {object} options
 * @param {Record<string, GameInfo>} options.games   All games by id
 * @param {string[]} options.offered                 Ids the GM offers
 * @param {Record<string, number>} [options.played]  Games started so far, by id
 * @param {string|null} [options.last]               The game suggested before
 * @param {number} [options.online]                  Players online (GMs not counted)
 * @param {() => number} [options.rng]
 * @returns {string|null}
 */
export function pickGame({games, offered, played={}, last=null, online=1, rng=Math.random}) {
  const known = offered.filter(id => games[id]);
  // Alone at the table a game needs a tavern guest, with company any game for two or more will do
  const fits = known.filter(id => (online >= 2 ? games[id].max >= 2 : !!games[id].guests));
  let pool = fits.length ? fits : known;
  if ( !pool.length ) return null;
  if ( (pool.length > 1) && pool.includes(last) ) pool = pool.filter(id => id !== last);
  const least = Math.min(...pool.map(id => played[id] ?? 0));
  const rarest = pool.filter(id => (played[id] ?? 0) === least);
  return rarest[Math.min(Math.floor(rng() * rarest.length), rarest.length - 1)];
}

/**
 * May a pause bring an offer now?
 * @param {object} options
 * @param {boolean} options.enabled       The GM did not turn the offers off
 * @param {boolean} options.paused        The game was just paused (not resumed)
 * @param {number} options.now
 * @param {number|null} options.lastAt    When the last offer was made
 * @param {number} [options.cooldown]
 * @param {number} [options.online]       Players online
 * @param {boolean} [options.inCombat]    A fight is running: the pause belongs to it
 * @returns {boolean}
 */
export function offerAllowed({enabled, paused, now, lastAt, cooldown=OFFER_COOLDOWN, online=1, inCombat=false}) {
  if ( !enabled || !paused || (online < 1) || inCombat ) return false;
  return (lastAt === null) || (lastAt === undefined) || ((now - lastAt) >= cooldown);
}

/**
 * The offer as stored, checked.
 * @param {*} value
 * @param {string[]} gameIds
 * @returns {{id: string, game: string, at: number, tableId: string|null}|null}
 */
export function cleanOffer(value, gameIds) {
  if ( !value || (typeof value !== "object") || (typeof value.id !== "string") || !gameIds.includes(value.game) ) return null;
  return {id: value.id, game: value.game, at: Number(value.at) || 0, tableId: (typeof value.tableId === "string") ? value.tableId : null};
}

/**
 * Has an offer run out on this client? Each client counts from when it first saw the offer: the clocks of the
 * computers may differ.
 * @param {number} seenAt
 * @param {number} now
 * @param {number} [minutes]
 * @returns {boolean}
 */
export function offerExpired(seenAt, now, minutes=OFFER_MINUTES) {
  return (now - seenAt) >= (minutes * 60 * 1000);
}

/**
 * Does this user still get the short introduction at the table? Everybody does until their first game is over.
 * @param {string} userId
 * @param {string[]} introduced   Users who finished a game
 * @returns {boolean}
 */
export function needsIntro(userId, introduced) {
  return !(Array.isArray(introduced) && introduced.includes(userId));
}

/**
 * The users of the seats of a table who are new to the tavern.
 * @param {{seats: {kind: string, userId?: string}[]}} table
 * @param {string[]} introduced
 * @returns {string[]}  Ids to add to the introduced users
 */
export function newcomersOf(table, introduced) {
  return table.seats.filter(seat => (seat.kind === "user") && seat.userId && needsIntro(seat.userId, introduced))
    .map(seat => seat.userId);
}

/** Hours after which an open tavern before the session ends by itself, in case nobody closed it. */
export const LOBBY_HOURS = 8;

/** The two ways to keep the tavern open: until the session starts, or for good until the GM closes it. */
export const LOBBY_MODES = ["session", "permanent"];

/**
 * The open tavern as stored, checked. Stored as it was before the mode existed means until the session starts.
 * @param {*} value
 * @returns {{id: string, at: number, mode: "session"|"permanent"}|null}
 */
export function cleanLobby(value) {
  if ( !value || (typeof value !== "object") || (typeof value.id !== "string") || !value.id ) return null;
  return {id: value.id, at: Number(value.at) || 0, mode: (value.mode === "permanent") ? "permanent" : "session"};
}

/**
 * Is the tavern open for the players now? Until the session starts: while the GM switched it on, the game is still
 * paused and the switch is not older than a long evening. Permanent: as long as the GM does not close it, paused or
 * not, but only while a GM is online.
 * @param {{id: string, at: number, mode?: string}|null} lobby
 * @param {object} options
 * @param {boolean} options.paused
 * @param {number} options.now
 * @param {boolean} [options.gmOnline]
 * @param {number} [options.hours]
 * @returns {boolean}
 */
export function lobbyIsOpen(lobby, {paused, now, gmOnline = true, hours = LOBBY_HOURS}) {
  if ( !lobby ) return false;
  if ( lobby.mode === "permanent" ) return !!gmOnline;
  return !!paused && ((now - lobby.at) < (hours * 60 * 60 * 1000));
}

/**
 * Does the tavern show its open sign at the buttons? Only the permanent mode does, and only while a GM is online.
 * @param {{id: string, mode?: string}|null} lobby
 * @param {boolean} gmOnline
 * @returns {boolean}
 */
export function openSign(lobby, gmOnline) {
  return !!lobby && (lobby.mode === "permanent") && !!gmOnline;
}

/**
 * Does the end of a pause close the open tavern? Only the one until the session starts.
 * @param {{mode?: string}|null} lobby
 * @returns {boolean}
 */
export function endsWithPause(lobby) {
  return !!lobby && (lobby.mode !== "permanent");
}

/**
 * May a player who arrives at a paused game bring a suggestion? Once per player until the game is resumed, never while
 * a suggestion is still running (the player sees that one), and with the same pause between suggestions as a pause.
 * @param {object} options
 * @param {boolean} options.enabled       The GM did not turn the suggestions off
 * @param {boolean} options.paused
 * @param {boolean} options.isPlayer      The one who arrived is no GM
 * @param {boolean} options.arrived       This player already had their turn since the pause
 * @param {boolean} options.running       A suggestion is still on the screens
 * @param {number} options.now
 * @param {number|null} options.lastAt
 * @returns {boolean}
 */
export function arrivalAllowed({enabled, paused, isPlayer, arrived, running, now, lastAt, inCombat=false}) {
  if ( !isPlayer || arrived || running ) return false;
  return offerAllowed({enabled, paused, now, lastAt, online: 1, inCombat});
}
