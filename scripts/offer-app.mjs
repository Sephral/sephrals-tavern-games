/**
 * The suggestion for the break on the players' screens: a small friendly window with one suggested game and one
 * button to sit down. The GM's client writes the offer into a world setting (when the game is paused or when the GM
 * asks for it), every client shows it. Nothing pops up for the GM, and a player can wave it away with "Not now".
 */

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

import {MODULE_ID, TEMPLATES, setting, t} from "./config.mjs";
import {GUESTS, ICONS, game as rules, gameOffered} from "./games/index.mjs";
import {openTavern, report} from "./app.mjs";
import {request} from "./net.mjs";
import {OFFER_MINUTES, cleanLobby, lobbyIsOpen, offerExpired} from "./suggest-rules.mjs";
import {LOBBY_FEATURES, currentOffer, seatName, tables} from "./tables.mjs";
import {countFeature} from "./usage.mjs";
import {tipUsed} from "./tips.mjs";
import {playerNames, tableToWatch} from "./spectator-rules.mjs";
import {WATCH_FEATURES} from "./watch.mjs";

/** When this client first saw each offer: the clocks of the computers may differ, so each counts for itself. */
const seen = new Map();

const DISMISSED_KEY = `${MODULE_ID}.dismissed`;

/** Offers and notes this player waved away or accepted, kept for the browser session so a reload brings none back. */
const dismissed = new Set(readDismissed());

function readDismissed() {
  try {
    return JSON.parse(globalThis.sessionStorage?.getItem(DISMISSED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function dismiss(id) {
  dismissed.add(id);
  try {
    globalThis.sessionStorage?.setItem(DISMISSED_KEY, JSON.stringify([...dismissed].slice(-20)));
  } catch {
    // Storage may be blocked, the memory set still works
  }
}

/** Closes the window when the offer runs out. */
let expiry = null;

/** The window while it exists. A window only shows up in Foundry's list once it is rendered, and two changes of the
 * settings in a row must not open two. */
let current = null;

export class BreakOffer extends HandlebarsApplicationMixin(ApplicationV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    id: "stg-offer",
    classes: ["stg-offer"],
    window: {title: "STG.Offer.title", icon: "fa-solid fa-beer-mug-empty", resizable: false, minimizable: false},
    position: {width: 340, height: "auto", top: 110},
    actions: {join: BreakOffer.#onJoin, later: BreakOffer.#onLater}
  };

  /** @override */
  static PARTS = {
    body: {template: `${TEMPLATES}/offer.hbs`}
  };

  /** @override */
  get title() {
    return t("STG.Offer.title");
  }

  /**
   * The offer, the table it points to and whether the player is alone in the tavern. A sample window gives made-up ones.
   * @returns {{offer: object|null, table: object|null, alone: boolean}}
   */
  snapshot() {
    const offer = currentOffer();
    const table = offer?.tableId ? tables().find(x => x.id === offer.tableId) : null;
    return {offer, table, alone: game.users.filter(u => u.active && !u.isGM).length < 2};
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const {offer, table, alone} = this.snapshot();
    const waiting = table && (table.status === "open") && (table.seats.length < rules(table.game).seats.max);
    context.icon = ICONS[offer?.game] ?? "fa-dice";
    context.lead = offer ? t("STG.Offer.lead", {game: t(`STG.Game.${offer.game}.name`)}) : "";
    context.waiting = waiting ? t("STG.Offer.waiting", {names: table.seats.map(seatName).join(", ")}) : "";
    context.alone = (!waiting && alone) ? t("STG.Offer.alone", {name: t(`STG.Guest.${Object.keys(GUESTS)[0]}.name`)}) : "";
    return context;
  }

  /** @override */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    // Bottom middle of the screen's upper part, where it does not cover the board
    const width = this.position.width;
    this.setPosition({left: Math.max((window.innerWidth - width) / 2, 0)});
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    if ( current === this ) current = null;
  }

  /** @this {BreakOffer} */
  static async #onJoin() {
    const offer = currentOffer();
    if ( !offer ) return this.close();
    const result = await request("suggestJoin", {offerId: offer.id});
    if ( !report(result) ) {
      if ( result?.error === "STG.Error.offerGone" ) this.close();
      return;
    }
    dismiss(offer.id);
    dismissLobby();
    await this.close();
    openTavern({tableId: result.tableId});
  }

  /** @this {BreakOffer} */
  static #onLater() {
    const offer = currentOffer();
    if ( offer ) dismiss(offer.id);
    dismissLobby();
    this.close();
  }
}

/** Whoever waved the suggestion away or joined has had their say: the note of the open tavern stays away too. */
function dismissLobby() {
  const lobby = cleanLobby(setting("lobby"));
  if ( lobby ) dismiss(lobby.id);
}

/**
 * The quiet note for the players while the GM keeps the tavern open until the session starts: one line, a button to
 * the tavern and one to wave it away. Same look as the suggestion, smaller.
 */
export class LobbyNote extends HandlebarsApplicationMixin(ApplicationV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    id: "stg-lobby",
    classes: ["stg-offer", "stg-lobby"],
    window: {title: "STG.Lobby.title", icon: "fa-solid fa-beer-mug-empty", resizable: false, minimizable: false},
    position: {width: 300, height: "auto", top: 110},
    actions: {open: LobbyNote.#onOpen, later: LobbyNote.#onLater}
  };

  /** @override */
  static PARTS = {
    body: {template: `${TEMPLATES}/lobby.hbs`}
  };

  /** @override */
  get title() {
    return t("STG.Lobby.title");
  }

  /** @override */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.setPosition({left: Math.max((window.innerWidth - this.position.width) / 2, 0)});
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    if (lobbyApp === this) lobbyApp = null;
  }

  /** @this {LobbyNote} */
  static async #onOpen() {
    dismissLobby();
    if ( !this.isSample ) countFeature(MODULE_ID, LOBBY_FEATURES.join);
    await this.close();
    openTavern();
  }

  /** @this {LobbyNote} */
  static #onLater() {
    dismissLobby();
    this.close();
  }
}

/** The note while it exists. */
let lobbyApp = null;

/**
 * Show or close the note of the open tavern on this client: for players only, while the GM keeps it open and the
 * game is paused, not for a player who sits at a table, waved it away or sees a suggestion right now.
 * @param {boolean} [offerShown]   The suggestion is on this screen
 */
export function syncLobby(offerShown = false) {
  const app = lobbyApp ?? foundry.applications.instances.get(LobbyNote.DEFAULT_OPTIONS.id);
  const shown = !!app && ((app.state === ApplicationV2.RENDER_STATES.RENDERED) || (app.state === ApplicationV2.RENDER_STATES.RENDERING));
  const lobby = cleanLobby(setting("lobby"));
  const wanted = !game.user.isGM && lobbyIsOpen(lobby, {paused: game.paused, now: Date.now(), gmOnline: !!game.users.activeGM})
    && !dismissed.has(lobby.id) && !seated() && !offerShown;
  if ( !wanted ) {
    if ( shown ) app.close();
    return false;
  }
  if ( !shown ) {
    // The permanent tavern says so once per browser session, however often the game is paused
    if ( lobby.mode === "permanent" ) dismiss(lobby.id);
    lobbyApp = app ?? new LobbyNote();
    lobbyApp.render({force: true});
  }
  return true;
}

/**
 * The notes after the suggestion: the open tavern first, the invitation to watch only when neither of them shows.
 * @param {boolean} offerShown   The suggestion is on this screen
 */
function syncNotes(offerShown) {
  const lobby = syncLobby(offerShown);
  syncWatch(offerShown || lobby);
}

/**
 * The quiet note that a table of other players has started: who plays what, with a button to watch. A small window
 * in the style of the suggestion.
 */
export class WatchNote extends HandlebarsApplicationMixin(ApplicationV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    id: "stg-watch",
    classes: ["stg-offer", "stg-watch-note"],
    window: {title: "STG.Watch.noteTitle", icon: "fa-solid fa-eye", resizable: false, minimizable: false},
    position: {width: 320, height: "auto", top: 110},
    actions: {watch: WatchNote.#onWatch, later: WatchNote.#onLater}
  };

  /** @override */
  static PARTS = {
    body: {template: `${TEMPLATES}/watch.hbs`}
  };

  /** @override */
  get title() {
    return t("STG.Watch.noteTitle");
  }

  /**
   * The table the note is about. A sample window gives a made-up one.
   * @returns {{table: object|null}}
   */
  snapshot() {
    return {table: watchTableId ? tables().find(x => x.id === watchTableId) ?? null : null};
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const {table} = this.snapshot();
    const names = table ? playerNames(table) : [];
    context.lead = table ? t(names.length === 1 ? "STG.Watch.noteLeadOne" : "STG.Watch.noteLead", {names: new Intl.ListFormat(game.i18n.lang, {type: "conjunction"}).format(names),
      game: t(`STG.Game.${table.game}.name`), count: names.length}) : "";
    context.icon = ICONS[table?.game] ?? "fa-dice";
    return context;
  }

  /** @override */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.setPosition({left: Math.max((window.innerWidth - this.position.width) / 2, 0)});
  }

  /** @override */
  _onClose(options) {
    super._onClose(options);
    if ( watchApp === this ) watchApp = null;
  }

  /** @this {WatchNote} */
  static async #onWatch() {
    const {table} = this.snapshot();
    if ( !this.isSample ) countFeature(MODULE_ID, WATCH_FEATURES.offerJoin);
    await this.close();
    if ( table ) openTavern({tableId: table.id});
  }

  /** @this {WatchNote} */
  static #onLater() {
    this.close();
  }
}

/** The note while it exists, and the table it is about. */
let watchApp = null;
let watchTableId = null;

/**
 * Show or close the invitation to watch on this client. It comes only where the break suggestion may come: while the
 * game is paused and a GM is online, with the setting for the suggestion on. Once per table and player, kept for the
 * browser session, and never on top of the suggestion or the note of the open tavern.
 * @param {boolean} blocked   Another note shows
 */
function syncWatch(blocked) {
  const app = watchApp ?? foundry.applications.instances.get(WatchNote.DEFAULT_OPTIONS.id);
  const shown = !!app && ((app.state === ApplicationV2.RENDER_STATES.RENDERED) || (app.state === ApplicationV2.RENDER_STATES.RENDERING));
  const allowed = !game.user.isGM && game.paused && !!game.users.activeGM && (setting("breakOffer") !== false);
  if ( shown ) {
    // The note stays while its table runs and the player still sits nowhere
    const table = watchTableId ? tables().find(x => x.id === watchTableId) : null;
    if ( !allowed || (table?.status !== "playing") || seated() ) app.close();
    return;
  }
  if ( blocked || !allowed ) return;
  const done = [...dismissed].filter(id => id.startsWith("watch:")).map(id => id.slice(6));
  const table = tableToWatch(tables(), game.user.id, done);
  if ( !table ) return;
  watchTableId = table.id;
  dismiss(`watch:${table.id}`);
  countFeature(MODULE_ID, WATCH_FEATURES.offerShown);
  watchApp = app ?? new WatchNote();
  watchApp.render({force: true});
}

/**
 * Does this user sit at a table that is not over?
 * @returns {boolean}
 */
function seated() {
  return tables().some(table => (table.status !== "done") && table.seats.some(seat => (seat.userId === game.user.id) && !seat.left));
}

/** Does the offer wait until First Table is done with a new player? */
let waiting = false;

/** Whether First Table speaks to this player now. The offer comes back once its card is gone. */
function guided() {
  const tour = game.modules.get("sephrals-first-table");
  if ( !tour?.active || !tour.api?.isGuiding?.() ) return false;
  if ( !waiting ) {
    waiting = true;
    Hooks.once("sephrals-first-table.free", () => {
      waiting = false;
      syncOffer();
    });
  }
  return true;
}

/**
 * Show, update or close the offer on this client. Call after a change of the offer or the tables and on "ready".
 */
export function syncOffer() {
  const app = current ?? foundry.applications.instances.get(BreakOffer.DEFAULT_OPTIONS.id);
  const shown = !!app && ((app.state === ApplicationV2.RENDER_STATES.RENDERED) || (app.state === ApplicationV2.RENDER_STATES.RENDERING));
  const close = () => {
    clearTimeout(expiry);
    if ( shown ) app.close();
  };
  const offer = currentOffer();
  if ( game.user.isGM || !offer || dismissed.has(offer.id) || !gameOffered(offer.game, setting("disabledGames") ?? []) || seated() ) {
    close();
    return syncNotes(false);
  }
  // A new player who is greeted by First Table gets one thing at a time
  if ( guided() ) {
    close();
    return syncNotes(false);
  }
  if ( !seen.has(offer.id) ) seen.set(offer.id, Date.now());
  const left = (OFFER_MINUTES * 60 * 1000) - (Date.now() - seen.get(offer.id));
  if ( offerExpired(seen.get(offer.id), Date.now()) ) {
    close();
    return syncNotes(false);
  }
  clearTimeout(expiry);
  expiry = setTimeout(syncOffer, left + 500);
  if ( shown ) app.render();
  else {
    current = app ?? new BreakOffer();
    current.render({force: true});
  }
  syncNotes(true);
}
