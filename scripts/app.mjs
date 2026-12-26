/**
 * The tavern window: the tables on the left, the chosen table with its board on the right. Everyone may watch every
 * table; the players at a table make their moves here.
 */

const {ApplicationV2, HandlebarsApplicationMixin, DialogV2} = foundry.applications.api;

import {MODULE_ID, TEMPLATES, esc, setting, t} from "./config.mjs";
import {openSettings} from "./config-app.mjs";
import {GAMES, GUESTS, ICONS, gameOffered} from "./games/index.mjs";
import {MAX_ROUNDS as ARM_ROUNDS, TRACK} from "./games/armwrestle.mjs";
import {modsOf} from "./games/contest.mjs";
import {ROUNDS as DART_ROUNDS, THROWS, positionOf} from "./games/darts.mjs";
import {STRIKES} from "./games/drinking.mjs";
import {COLS, ROWS, winningLine as fourLine} from "./games/fourinarow.mjs";
import {LIVES, MEXICO, VALUES, rank as mexicoRank} from "./games/mexico.mjs";
import {POINTS as MORRIS_POINTS} from "./games/morris.mjs";
import {THROWS as SHIP_THROWS, cargo} from "./games/ship.mjs";
import {winningLine as tttLine} from "./games/tictactoe.mjs";
import {handValue} from "./games/twentyone.mjs";
import {parseStake, potOf, stakeGame} from "./games/stakes.mjs";
import {request} from "./net.mjs";
import {formulaParts} from "./stats.mjs";
import {openShareWindow} from "./share-actions.mjs";
import {adapterOf, balanceOf, candidateActors, formatMoney, moneyAdapter} from "./stakes.mjs";
import {OFFER_MINUTES, cleanLobby, needsIntro} from "./suggest-rules.mjs";
import {GAME_FEATURES, RANKING_FEATURES, STAKE_FEATURES, currentOffer, eveningRows, resultText, seatName, tables, titleOfUser} from "./tables.mjs";
import {countFeature, markUsed} from "./usage.mjs";
import {renderTip, tipUsed} from "./tips.mjs";
import {BUBBLE_MS, CHEERS, CHEER_GAP} from "./spectator-rules.mjs";
import {announce, bubblesOf, cheersOn, hello, onWatchChange, sendCheer, watcherNames} from "./watch.mjs";

export {ICONS};

/** Die faces as Font Awesome icons. */
const DICE = ["", "fa-dice-one", "fa-dice-two", "fa-dice-three", "fa-dice-four", "fa-dice-five", "fa-dice-six"];

/** Stands in for the die icon while a sentence is localized, so the icon can sit inside the sentence. */
const FACE_MARK = "\u0001";

/** Suit symbols. */
const SUITS = {S: "♠", H: "♥", D: "♦", C: "♣"};

/**
 * Open the tavern, optionally at a table.
 * @param {object} [options]
 * @param {string} [options.tableId]
 * @returns {Promise<Tavern>}
 */
export async function openTavern({tableId}={}) {
  const app = foundry.applications.instances.get(Tavern.DEFAULT_OPTIONS.id) ?? new Tavern();
  if ( tableId ) app.tableId = tableId;
  await app.render({force: true});
  app.bringToFront?.();
  markUsed(MODULE_ID);
  return app;
}

/** Redraw the tavern if it is open, and tell a player whose turn begins at a table. */
export function refreshTavern() {
  const app = foundry.applications.instances.get(Tavern.DEFAULT_OPTIONS.id);
  if ( app?.rendered ) app.render();
  noticeTurns(!!app?.rendered);
}

/**
 * Where the window gets what it shows. A sample window (sample-windows.mjs) replaces these with made-up data held in
 * memory, so it never reads or writes the tables and settings of the world.
 */
export const LIVE_DATA = {
  tables: () => tables(),
  eveningRows: () => eveningRows(),
  titleOf: userId => titleOfUser(userId),
  offer: () => currentOffer(),
  lobby: () => cleanLobby(setting("lobby")),
  watchers: tableId => watcherNames(tableId),
  bubbles: tableId => bubblesOf(tableId),
  cheersOn: () => cheersOn(),
  paused: () => !!game.paused,
  balance: (adapter, seat) => balanceOf(adapter, seat),
  intro: () => needsIntro(game.user.id, setting("introduced") ?? []),
  noGM: () => !game.users.activeGM
};

/** Whether this client counted the ranking as viewed in this browser session. */
let rankingCounted = false;

/** The tables where it was this user's turn at the last change. */
const myTurns = new Set();

/**
 * A notification when this user's turn begins at a table and the tavern is closed.
 * @param {boolean} open
 */
function noticeTurns(open) {
  const now = new Set();
  for ( const table of tables() ) {
    if ( table.status !== "playing" ) continue;
    const seat = table.seats[table.state?.turn];
    if ( (seat?.kind === "user") && (seat.userId === game.user.id) ) now.add(table.id);
  }
  for ( const id of now ) {
    if ( myTurns.has(id) || open ) continue;
    const table = tables().find(x => x.id === id);
    ui.notifications.info(t("STG.Notice.yourTurn", {game: t(`STG.Game.${table.game}.name`)}));
  }
  myTurns.clear();
  for ( const id of now ) myTurns.add(id);
}

/**
 * Show the answer of a request if it failed.
 * @param {{ok: boolean, error?: string}} result
 * @returns {boolean}
 */
export function report(result) {
  if ( result?.ok ) return true;
  const key = result?.error ?? "STG.Error.failed";
  ui.notifications.warn(game.i18n.has(key) ? t(key, result?.data) : key);
  return false;
}

/**
 * The character a player bets with at a table that plays for money. One character is taken without asking, several
 * are offered in a small dialog. Null when the table needs none or the player has none (the GM's client answers
 * with the reason), false when the player cancels.
 * @param {object|undefined} table
 * @returns {Promise<string|null|false>}
 */
export async function stakeActor(table) {
  if ( !table?.stake || !setting("stakes") ) return null;
  const adapter = adapterOf(table);
  const actors = candidateActors(adapter, game.user);
  if ( !actors.length ) return null;
  const own = game.user.character?.id;
  if ( actors.length === 1 ) return actors[0].id;
  const id = await DialogV2.prompt({
    window: {title: t("STG.Stake.chooseTitle")},
    content: stakeChoiceContent({table, adapter, actors, own, balance: seat => balanceOf(adapter, seat)}),
    rejectClose: false,
    ok: {label: t("STG.Table.join"), callback: (event, button) => button.form.elements.actor.value}
  });
  return id || false;
}

/**
 * The question which character bets at a table that plays for money.
 * @param {object} options
 * @param {object} options.table
 * @param {object} options.adapter
 * @param {{id: string, name: string}[]} options.actors
 * @param {string} [options.own]                      The user's own character
 * @param {(seat: object) => number|null} options.balance
 * @returns {string}
 */
export function stakeChoiceContent({table, adapter, actors, own, balance}) {
  const options = actors.map(a => `<option value="${a.id}" ${a.id === own ? "selected" : ""}>${esc(a.name)} `
    + `(${esc(formatMoney(balance({actorId: a.id}) ?? 0, adapter))})</option>`).join("");
  return `<div class="form-group"><label>${esc(t("STG.Stake.bet"))}</label><select name="actor">${options}</select></div>`
    + `<p class="hint">${esc(t("STG.Stake.line", {amount: formatMoney(table.stake.amount, adapter)}))}</p>`;
}

/**
 * The question which tavern guest joins a table.
 * @returns {string}
 */
export function addGuestContent() {
  const guests = Object.entries(GUESTS).map(([id, g]) => `<option value="${id}">${esc(t(`STG.Guest.${id}.name`))} `
    + `(${esc(t(`STG.Level.${g.level}`))})</option>`).join("");
  return `<div class="form-group"><label>${esc(t("STG.Table.guest"))}</label><select name="guest">${guests}</select></div>`;
}

/**
 * The question for a new table: game, opponent and, where stakes are allowed, the stake. The window and the sample
 * window share it.
 * @param {object} options
 * @param {object[]} options.offered                  The games on offer
 * @param {boolean} options.stakes                    Stakes are allowed
 * @param {object} options.adapter                    The money in use
 * @param {{id: string, name: string}[]} options.actors   Characters that can bet
 * @param {string} [options.own]                      The user's own character
 * @param {(seat: object) => number|null} options.balance
 * @returns {{content: string, render: Function, stakeGames: string[]}}
 */
export function newTableForm({offered, stakes, adapter, actors, own, balance}) {
  const games = offered.map(g => `<option value="${g.id}">${esc(t(`STG.Game.${g.id}.name`))}</option>`).join("");
  const guests = Object.entries(GUESTS).map(([id, g]) => `<option value="${id}">${esc(t(`STG.Guest.${id}.name`))} `
    + `(${esc(t(`STG.Level.${g.level}`))})</option>`).join("");
  // Games that can be played for a stake get a row for it, while the GM allows stakes
  const stakeGames = stakes ? offered.filter(g => stakeGame(g.id)).map(g => g.id) : [];
  let stakeRows = "";
  if ( stakeGames.length ) {
    const unit = adapter.purse ? t("STG.Money.gp") : t("STG.Money.unitChips");
    const options = actors.map(a => `<option value="${a.id}" ${a.id === own ? "selected" : ""}>`
      + `${esc(a.name)} (${esc(formatMoney(balance({actorId: a.id}) ?? 0, adapter))})</option>`).join("");
    const row = `<div class="form-group stg-stake-row" style="display: none">`;
    stakeRows = `${row}<label>${esc(t("STG.Stake.field"))} (${esc(unit)})</label>`
      + `<input type="number" name="stake" min="0" step="${adapter.purse ? "0.01" : "1"}" placeholder="0"></div>`
      + (adapter.purse ? `${row}<label>${esc(t("STG.Stake.bet"))}</label>`
        + (options ? `<select name="actor">${options}</select>` : `<span class="hint">${esc(t("STG.Stake.noCharacter"))}</span>`) + `</div>`
        : `${row}<label>${esc(t("STG.Stake.chipsOwn", {amount: ""}))}</label>`
          + `<span>${esc(formatMoney(balance({userId: game.user.id}) ?? 0, adapter))}</span></div>`)
      + `<p class="hint stg-stake-row" style="display: none">${esc(t("STG.Stake.fieldHint"))}</p>`;
  }
  const content = `<div class="form-group"><label>${esc(t("STG.Table.game"))}</label><select name="game">${games}</select></div>`
    + `<div class="form-group"><label>${esc(t("STG.Table.opponent"))}</label><select name="opponent">`
    + `<option value="">${esc(t("STG.Table.players"))}</option>${guests}</select></div>${stakeRows}`
    + `<blockquote class="stg-guide" data-stg-guide>${esc(t(`STG.Game.${offered[0].id}.guide`))}</blockquote>`
    + `<p class="hint">${esc(t("STG.Table.newHint"))}</p>`;
  // The guide follows the chosen game, the stake rows show for the games that take a stake
  const render = (event, dialog) => {
    const select = dialog.element.querySelector("select[name=game]");
    const guide = dialog.element.querySelector("[data-stg-guide]");
    const showStake = () => {
      for ( const row of dialog.element.querySelectorAll(".stg-stake-row") ) {
        row.style.display = stakeGames.includes(select.value) ? "" : "none";
      }
    };
    // A longer guide must not push the buttons below the screen: the dialog keeps its place, so move it up
    const keepOnScreen = () => {
      const rect = dialog.element.getBoundingClientRect();
      if ( rect.bottom > (window.innerHeight - 8) ) dialog.setPosition?.({top: Math.max(8, window.innerHeight - rect.height - 8)});
    };
    select?.addEventListener("change", () => {
      guide.textContent = t(`STG.Game.${select.value}.guide`);
      showStake();
      keepOnScreen();
    });
    showStake();
  };
  return {content, render, stakeGames};
}

/** The minus sign of a formula. */
const MINUS = "\u2212";

/** How many different lines the drinking contest says in a round, and how it says that someone holds, fails or falls. */
const DRINK_LINES = 6;
const DRINK_VARIANTS = {pass: 3, fail: 4, out: 4};

/**
 * What a seat rolls as a formula: "d20 + 3 Athletics", plus the extra the GM gave the player.
 * @param {string} profile
 * @param {object} mod
 * @returns {string}
 */
export function formulaText(profile, mod) {
  const p = formulaParts(profile, mod);
  let text = p.wild ? t("STG.Contest.diceWild", {dice: p.dice, wild: p.wild}) : p.dice;
  if ( p.stat || p.bonus ) text += ` ${p.bonus < 0 ? MINUS : "+"} ${Math.abs(p.bonus)}${p.stat ? ` ${t(`STG.Stat.${p.stat}`)}` : ""}`;
  if ( p.gm ) text += ` ${p.gm < 0 ? MINUS : "+"} ${Math.abs(p.gm)} ${t("STG.Stat.tavern")}`;
  return text;
}

/**
 * A roll as the players read it: the dice, the bonus and the total, and whether it was great or clumsy.
 * @param {{parts: {rolls: number[]}[], raw: number, bonus: number, total: number, crit: boolean, fumble: boolean}} roll
 * @returns {string}
 */
export function rollText(roll) {
  const detail = roll.parts.map(part => part.rolls.join(" + ")).join(" / ");
  const multi = (roll.parts.length > 1) || (roll.parts[0].rolls.length > 1);
  const pieces = [roll.parts.length > 1 ? `${roll.raw} (${detail})` : detail];
  if ( roll.bonus ) pieces.push(`${roll.bonus < 0 ? MINUS : "+"} ${Math.abs(roll.bonus)}`);
  let text = pieces.join(" ");
  if ( roll.bonus || multi ) text += ` = ${roll.total}`;
  // Appended as ", great roll": the roll often stands in parentheses already
  if ( roll.crit ) text += t("STG.Contest.great");
  else if ( roll.fumble ) text += t("STG.Contest.clumsy");
  return text;
}

/**
 * A card for the view.
 * @param {string|null} card
 * @returns {{label: string, suit: string, red: boolean, hidden: boolean}}
 */
function cardView(card) {
  if ( !card ) return {hidden: true, label: "", suit: "", red: false};
  const suit = card.slice(-1);
  return {hidden: false, label: card.slice(0, -1), suit: SUITS[suit], red: (suit === "H") || (suit === "D")};
}

/* -------------------------------------------- */

export class Tavern extends HandlebarsApplicationMixin(ApplicationV2) {

  /** @override */
  static DEFAULT_OPTIONS = {
    id: "stg-tavern",
    // Wood and felt are dark in every theme: the window keeps the dark theme, so text, buttons and fields fit them
    classes: ["stg-tavern", "themed", "theme-dark"],
    window: {title: "STG.Title", icon: "fa-solid fa-beer-mug-empty", resizable: true},
    position: {width: 900, height: 640},
    actions: {
      choose: Tavern.#onChoose,
      newTable: Tavern.#onNewTable,
      join: Tavern.#onJoin,
      start: Tavern.#onStart,
      addGuest: Tavern.#onAddGuest,
      play: Tavern.#onPlay,
      rematch: Tavern.#onRematch,
      leave: Tavern.#onLeave,
      closeTable: Tavern.#onCloseTable,
      openSettings: () => openSettings(),
      offerNow: Tavern.#onOfferNow,
      offerEnd: Tavern.#onOfferEnd,
      toggleLobby: Tavern.#onToggleLobby,
      cheer: Tavern.#onCheer,
      toggleGuide: Tavern.#onToggleGuide,
      morrisPick: Tavern.#onMorrisPick,
      liarsBid: Tavern.#onLiarsBid,
      mexicoAnnounce: Tavern.#onMexicoAnnounce,
      postRanking: Tavern.#onPostRanking,
      shareRanking: () => openShareWindow(),
      newEvening: Tavern.#onNewEvening
    }
  };

  /** @override */
  static PARTS = {
    main: {template: `${TEMPLATES}/tavern.hbs`}
  };

  /** Where the window gets its tables, ranking and offer from (the world, or a sample). */
  data = LIVE_DATA;

  /** The table shown. */
  tableId = null;

  /** Whether the guide of the game is shown while it runs (it always shows while a table waits). */
  showGuide = false;

  /** The man chosen to move at nine men's morris: {tableId, point}. */
  morrisFrom = null;

  /** The dice under the user's own cup at liar's dice, by table id: {rollId, dice}. */
  peeked = new Map();

  /** Tables whose dice are being asked for. */
  #peeking = new Set();

  /** The user opened or closed the box of the last round at liar's dice: {key, open}. */
  revealToggle = null;

  /** Until when the cheer buttons rest after a cheer (the pause between two cheers). */
  #cheerUntil = 0;

  /** What the user chose in the controls of the board: {key: "tableId:updated", values}. */
  #formKeep = null;

  /** Whether the window asked the others who watches what. */
  #greeted = false;

  /** @override */
  get title() {
    return t("STG.Title");
  }

  /**
   * The gear in the title bar opens the tavern settings.
   * @override
   */
  async _renderFrame(options) {
    const frame = await super._renderFrame(options);
    const header = frame.querySelector(".window-header");
    if ( header && !header.querySelector("[data-action=openSettings]") ) {
      const gear = document.createElement("button");
      gear.type = "button";
      gear.className = "header-control icon fa-solid fa-gear";
      gear.dataset.action = "openSettings";
      const anchor = header.querySelector("[data-action=toggleControls]") ?? header.querySelector("[data-action=close]");
      if ( anchor ) anchor.before(gear);
      else header.append(gear);
    }
    return frame;
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    // The module language may change while the window is open
    const gear = this.window?.header?.querySelector("[data-action=openSettings]") ?? this.element.querySelector("[data-action=openSettings]");
    if ( gear ) {
      gear.dataset.tooltip = t("STG.Config.open");
      gear.setAttribute("aria-label", t("STG.Config.open"));
    }
    this.#peekDice();
    this.#drawBubbles();
    this.#keepFormValues();
    if ( !this.isSample ) {
      this.#syncWatching();
      renderTip(this.element.querySelector(".window-content"), MODULE_ID, {app: this});
      this.#noteUsedFeatures();
    }
    // The box of the last round at liar's dice remembers whether the user opened or closed it
    const details = this.element.querySelector("details.stg-reveal");
    details?.querySelector("summary")?.addEventListener("click", () => {
      this.revealToggle = {key: details.dataset.key, open: !details.open};
    });
  }

  /**
   * Tell the others which table this user watches: the one shown, when it is running and the user does not sit there.
   */
  #syncWatching() {
    if ( !this.#greeted ) {
      this.#greeted = true;
      hello();
    }
    const table = tables().find(x => x.id === this.tableId);
    const seat = table?.seats.find(s => s.userId === game.user.id);
    announce((table && (table.status === "playing") && (!seat || seat.left)) ? table.id : null);
  }

  /** The cheers of the last seconds as bubbles on the felt, still moving where they were before a redraw. */
  #drawBubbles() {
    // Next to the audience, where nothing else sits: one bubble at a time, a new cheer replaces the one before
    const slot = this.element.querySelector(".stg-audience-cheer");
    if ( !slot || !this.tableId ) return;
    slot.replaceChildren();
    const bubble = this.data.bubbles(this.tableId).at(-1);
    if ( !bubble ) return;
    slot.setAttribute("aria-live", "polite");
    const item = document.createElement("span");
    item.className = "stg-bubble";
    if ( bubble.still ) item.classList.add("still");
    else {
      item.style.animationDuration = `${BUBBLE_MS}ms`;
      item.style.animationDelay = `-${Math.min(bubble.elapsed, BUBBLE_MS)}ms`;
    }
    const icon = document.createElement("i");
    icon.className = `fa-solid ${bubble.icon}`;
    icon.setAttribute("inert", "");
    item.append(icon, ` ${bubble.text}`);
    slot.append(item);
  }

  /**
   * What the user chose in the controls of the board (the bid at liar's dice and Mia) stays when the window is drawn
   * again for another reason, such as a watcher who arrives. A move at the table changes `updated` and so starts anew.
   */
  #keepFormValues() {
    const board = this.element.querySelector(".stg-board");
    const table = tables().find(x => x.id === this.tableId);
    if ( !board || !table ) return;
    const keep = (this.#formKeep?.key === `${table.id}:${table.updated}`) ? this.#formKeep : (this.#formKeep = {key: `${table.id}:${table.updated}`, values: {}});
    for ( const [name, value] of Object.entries(keep.values) ) {
      const control = board.querySelector(`select[name="${name}"], input[name="${name}"]`);
      if ( control && ((control.tagName !== "SELECT") || [...control.options].some(o => o.value === value)) ) control.value = value;
    }
    board.addEventListener("change", event => {
      const name = event.target?.name;
      if ( name ) keep.values[name] = event.target.value;
    });
  }

  /** Draw the bubbles again without redrawing the window (what a player types stays). */
  redrawBubbles() {
    if ( this.rendered ) this.#drawBubbles();
  }

  /** @override */
  async _onClose(options) {
    if ( !this.isSample ) announce(null);
    return super._onClose(options);
  }

  /** Features this user has now used, so their tips stop coming: a game of Mia, the ranking. */
  #noteUsedFeatures() {
    const mine = tables().filter(table => table.seats.some(seat => (seat.userId === game.user.id) && !seat.left));
    for ( const table of mine ) {
      if ( GAME_FEATURES[table.game] && (table.status !== "open") ) tipUsed(MODULE_ID, GAME_FEATURES[table.game]);
      if ( table.stake ) tipUsed(MODULE_ID, STAKE_FEATURES.table);
    }
  }

  /**
   * Ask the GM's client for the dice under the user's cup when the cups were shaken since the last look.
   */
  async #peekDice() {
    if ( this.isSample ) return;
    const table = tables().find(x => x.id === this.tableId);
    if ( !table || (table.status !== "playing") || !GAMES[table.game]?.peek ) return;
    if ( !table.seats.some(seat => (seat.userId === game.user.id) && !seat.left) ) return;
    if ( (this.peeked.get(table.id)?.rollId === table.state.rollId) || this.#peeking.has(table.id) ) return;
    this.#peeking.add(table.id);
    try {
      const answer = await request("peek", {tableId: table.id});
      if ( answer?.ok ) this.peeked.set(table.id, {rollId: table.state.rollId, dice: answer.dice});
    } finally {
      this.#peeking.delete(table.id);
    }
    if ( this.peeked.has(table.id) && this.rendered ) this.render();
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const disabled = setting("disabledGames") ?? [];
    context.canCreate = Object.keys(GAMES).some(id => gameOffered(id, disabled));
    context.isGM = game.user.isGM;
    const list = this.data.tables().sort((a, b) => {
      const rank = {playing: 0, open: 1, done: 2};
      return (rank[a.status] - rank[b.status]) || (b.updated - a.updated);
    });
    const mine = table => table.seats.some(seat => seat.userId === game.user.id);
    if ( !list.some(table => table.id === this.tableId) ) {
      this.tableId = (list.find(table => mine(table) && (table.status !== "done")) ?? list[0])?.id ?? null;
    }
    context.noGM = this.data.noGM();
    // The GM's button for the suggestion, and who is out there: an offer still running
    const offer = this.data.offer();
    const running = offer && ((Date.now() - offer.at) < (OFFER_MINUTES * 60 * 1000));
    context.offer = running ? {text: t("STG.Offer.active", {game: t(`STG.Game.${offer.game}.name`)})} : null;
    // The GM's switch for the tavern before the session; it only works while the game is paused
    const lobby = this.data.lobby();
    context.lobby = {on: !!lobby, permanent: lobby?.mode === "permanent", paused: this.data.paused()};
    // The ranking of the evening
    const rows = this.data.eveningRows();
    context.ranking = {rows: rows.slice(0, 8), empty: !rows.length, isGM: game.user.isGM, more: Math.max(0, rows.length - 8)};
    if ( rows.length && !rankingCounted && !this.isSample ) {
      rankingCounted = true;
      countFeature(MODULE_ID, RANKING_FEATURES.viewed);
    }
    context.tables = list.map(table => {
      const sitting = table.seats.some(seat => (seat.userId === game.user.id) && !seat.left);
      const count = this.data.watchers(table.id).length;
      const canWatch = (table.status === "playing") && !sitting;
      return {
        id: table.id, icon: ICONS[table.game], game: t(`STG.Game.${table.game}.name`),
        players: table.seats.map(seatName).join(", "), status: t(`STG.Status.${table.status}`),
        statusClass: table.status, selected: table.id === this.tableId, mine: mine(table),
        watch: (canWatch || count) ? {label: canWatch ? t("STG.Watch.list") : "", count} : null
      };
    });
    const table = list.find(x => x.id === this.tableId);
    if ( table ) context.table = this.#tableView(table);
    return context;
  }

  /**
   * Everything the template needs for one table.
   * @param {object} table
   * @returns {object}
   */
  #tableView(table) {
    const g = GAMES[table.game];
    const me = table.seats.findIndex(seat => seat.userId === game.user.id);
    const state = table.state;
    const playing = table.status === "playing";
    const turn = playing ? state?.turn : null;
    const myTurn = playing && (me >= 0) && (turn === me);
    const view = {
      id: table.id, game: table.game, name: t(`STG.Game.${table.game}.name`), guide: t(`STG.Game.${table.game}.guide`),
      showGuide: (table.status === "open") || this.showGuide,
      icon: ICONS[table.game], status: table.status, myTurn, isHost: table.host === game.user.id,
      seats: table.seats.map((seat, i) => ({name: seatName(seat), img: seat.img, isTurn: turn === i, isMe: i === me,
        guest: seat.kind === "guest", level: seat.level ? t(`STG.Level.${seat.level}`) : "",
        rank: (seat.kind === "user") ? this.data.titleOf(seat.userId) : "",
        mark: (table.game === "tictactoe") ? ["x", "o"][i] : (table.game === "fourinarow") ? ["red", "yellow"][i] : "",
        winner: !!table.result?.winners?.includes(i), left: !!seat.left}))
    };
    const left = (me >= 0) && !!table.seats[me].left;
    // The first game of a newcomer explains itself in two lines
    if ( (me >= 0) && !left && (table.status !== "done") && this.data.intro() ) {
      view.intro = {title: t("STG.Intro.title"), how: t("STG.Intro.how"), goal: t(`STG.Intro.${table.game}`)};
    }
    // Only who sits at a running table sees the game's buttons, the spectators just watch
    view.seated = playing && (me >= 0) && !left;
    // The stake and the pot at a table that plays for money
    if ( table.stake && stakeGame(table.game) ) {
      const adapter = adapterOf(table);
      const money = amount => formatMoney(amount, adapter);
      view.stake = {line: t(table.game === "twentyone" ? "STG.Stake.lineHand" : "STG.Stake.line", {amount: money(table.stake.amount)})};
      if ( potOf(table) && (table.status !== "open") ) view.stake.pot = t("STG.Stake.pot", {amount: money(potOf(table))});
      if ( (me >= 0) && !left && (table.status !== "done") ) {
        const have = this.data.balance(adapter, table.seats[me]);
        if ( have !== null ) view.stake.mine = t(adapter.purse ? "STG.Stake.purse" : "STG.Stake.chipsOwn", {amount: money(have)});
      }
    }
    // Who does not sit at a running table watches: a short line, the audience and the cheers
    view.watching = playing && ((me < 0) || left);
    view.playing = playing;
    const audience = this.data.watchers(table.id);
    view.audience = audience.length ? t("STG.Watch.audience", {names: audience.join(", ")}) : "";
    if ( view.watching && this.data.cheersOn() ) {
      view.cheers = Object.entries(CHEERS).map(([id, icon]) => ({id, icon, label: t(`STG.Cheer.${id}.name`)}));
      view.cheersWait = Date.now() < this.#cheerUntil;
    }
    // What the user may do at this table
    const free = g.seats.max - table.seats.length;
    view.canJoin = (table.status === "open") && (me < 0) && (free > 0);
    view.canStart = (table.status === "open") && (view.isHost || game.user.isGM) && (table.seats.length >= g.seats.min);
    view.canAddGuest = (table.status === "open") && (view.isHost || game.user.isGM) && g.guests && (free > 0);
    view.canRematch = (table.status === "done") && (((me >= 0) && !left) || game.user.isGM)
      && gameOffered(table.game, setting("disabledGames") ?? []);
    view.canLeave = (me >= 0) && !left && (table.status !== "done");
    view.canClose = view.isHost || game.user.isGM;
    // The line under the title
    if ( table.status === "open" ) view.line = t("STG.Table.waiting", {free});
    else if ( table.status === "done" ) view.line = resultText(table);
    else if ( turn !== null && turn !== undefined ) {
      view.line = myTurn ? t("STG.Table.yourTurn") : t("STG.Table.turnOf", {name: seatName(table.seats[turn])});
    }
    if ( state ) Object.assign(view, this.#boardView(table, myTurn, me));
    return view;
  }

  /**
   * The name of a seat as a sentence starts with it: the user reads "You" instead of their own name.
   * @param {object} table
   * @param {number} seat
   * @param {number} me
   * @param {string} key      Localization key, with a variant for the user ending in "You"
   * @param {object} [data]
   * @returns {string}
   */
  #say(table, seat, me, key, data={}) {
    return (seat === me) ? t(`${key}You`, data) : t(key, {...data, name: seatName(table.seats[seat])});
  }

  /**
   * The board of a table.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #boardView(table, myTurn, me) {
    const s = table.state;
    switch ( table.game ) {
      case "tictactoe": {
        const line = tttLine(s.board) ?? [];
        return {ttt: s.board.map((cell, i) => ({i, mark: cell === null ? null : ["x", "o"][cell],
          playable: myTurn && (cell === null), win: line.includes(i), last: s.last === i}))};
      }
      case "fourinarow": {
        const line = fourLine(s.board) ?? [];
        const rows = [];
        for ( let r = 0; r < ROWS; r++ ) {
          rows.push([...Array(COLS).keys()].map(c => {
            const i = (r * COLS) + c;
            const cell = s.board[i];
            return {mark: cell === null ? null : ["red", "yellow"][cell], win: line.includes(i), last: s.last === i};
          }));
        }
        return {four: {rows, columns: [...Array(COLS).keys()].map(c => ({c, playable: myTurn && (s.board[c] === null)}))}};
      }
      case "matches":
        return {matches: {sticks: Array.from({length: s.start}, (_, i) => ({gone: i >= s.left})), left: s.left,
          takes: [1, 2, 3].map(n => ({n, playable: myTurn && (n <= s.left)})),
          last: s.taken.at(-1) ? t("STG.Matches.took", {name: seatName(table.seats[s.taken.at(-1).seat]),
            count: s.taken.at(-1).count}) : ""}};
      case "pig": return {pig: this.#pigView(table, myTurn, me)};
      case "twentyone": {
        const done = s.phase === "done";
        return {twentyone: {
          dealer: s.dealer.map(cardView), dealerTotal: done ? handValue(s.dealer).total : handValue([s.dealer[0]]).total,
          dealerName: t("STG.Guest.dealer.name"), done,
          hands: table.seats.map((seat, i) => ({name: seatName(seat), cards: s.hands[i].map(cardView),
            total: handValue(s.hands[i]).total, left: !!seat.left, busted: s.busted[i] && !seat.left,
            stood: s.stood[i] && !s.busted[i] && !seat.left,
            isTurn: s.turn === i, isMe: i === me, result: done ? t(`STG.Twentyone.${s.results[i]}`) : "",
            resultClass: done ? s.results[i] : ""})),
          canPlay: myTurn}};
      }
      case "morris": return {morris: this.#morrisView(table, myTurn, me)};
      case "liars": return {liars: this.#liarsView(table, myTurn, me)};
      case "mexico": return {mexico: this.#mexicoView(table, myTurn, me)};
      case "ship": return {ship: this.#shipView(table, myTurn, me)};
      case "armwrestle": return {arm: this.#armView(table, myTurn, me)};
      case "drinking": return {drinking: this.#drinkingView(table, myTurn, me)};
      case "darts": return {darts: this.#dartsView(table, myTurn, me)};
    }
    return {};
  }

  /**
   * Pig: the scores, the turn running, who rolled the one and how the last turn ended.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #pigView(table, myTurn, me) {
    const s = table.state;
    const last = s.lastTurn;
    // Tables of an older version have no last turn: the last move tells who rolled the one
    const buster = last?.outcome === "bust" ? last.seat : table.lastMove?.seat;
    let lastTurn = "";
    if ( last?.outcome === "hold" ) lastTurn = this.#say(table, last.seat, me, "STG.Pig.lastHold", {total: last.banked, rolls: last.rolls.join(", ")});
    else if ( last?.outcome === "bust" ) lastTurn = this.#say(table, last.seat, me, "STG.Pig.lastBust", {rolls: last.rolls.join(", ")});
    return {goal: s.goal, turnTotal: s.turnTotal, rolls: s.rolls.map(n => DICE[n]),
      lastRoll: s.lastRoll ? DICE[s.lastRoll] : "", busted: s.busted,
      bust: s.busted ? this.#say(table, buster, me, "STG.Pig.busted") : "", lastTurn,
      scores: table.seats.map((seat, i) => ({name: seatName(seat), score: s.scores[i], left: !!seat.left,
        percent: Math.min(100, Math.round((s.scores[i] / s.goal) * 100)), isTurn: s.turn === i})),
      canRoll: myTurn, canHold: myTurn && (s.turnTotal > 0)};
  }

  /**
   * The board of nine men's morris: points on the grid, the user's men to pick and the points to move to.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #morrisView(table, myTurn, me) {
    const s = table.state;
    const g = GAMES.morris;
    const moves = myTurn ? g.moves(s, me) : [];
    const from = (this.morrisFrom?.tableId === table.id) ? this.morrisFrom.point : null;
    const placing = myTurn && (s.phase === "turn") && (s.hand[me] > 0);
    const points = MORRIS_POINTS.map(([x, y], i) => {
      let move = null;
      let pick = false;
      if ( myTurn && (s.phase === "remove") && moves.includes(`r:${i}`) ) move = `r:${i}`;
      else if ( placing && moves.includes(`p:${i}`) ) move = `p:${i}`;
      else if ( myTurn && (s.phase === "turn") && !placing ) {
        if ( (from !== null) && moves.includes(`m:${from}-${i}`) ) move = `m:${from}-${i}`;
        else if ( (s.board[i] === me) && moves.some(m => m.startsWith(`m:${i}-`)) ) pick = true;
      }
      return {i, left: (((x + 0.5) / 7) * 100).toFixed(2), top: (((y + 0.5) / 7) * 100).toFixed(2),
        man: s.board[i] === null ? "" : ["white", "black"][s.board[i]], last: !!s.last?.includes(i), mill: !!s.mill?.includes(i),
        selected: from === i, move, pick, take: !!move?.startsWith("r:")};
    });
    let hint = "";
    if ( myTurn && (s.phase === "remove") ) hint = t("STG.Morris.take");
    else if ( myTurn && !placing ) hint = from === null ? t("STG.Morris.pick") : t("STG.Morris.target");
    return {points, hint, hands: table.seats.map((seat, i) => ({name: seatName(seat), mark: ["white", "black"][i],
      hand: t("STG.Morris.hand", {count: s.hand[i]}), board: s.board.filter(c => c === i).length}))};
  }

  /**
   * Liar's dice: the cups of everyone, the user's own dice, the bid on the table and the last lifting of the cups.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #liarsView(table, myTurn, me) {
    const s = table.state;
    const peek = this.peeked.get(table.id);
    const mine = (peek?.rollId === s.rollId) ? peek.dice : null;
    const total = s.counts.reduce((a, b) => a + b, 0);
    const playing = table.status === "playing";
    const view = {
      cups: table.seats.map((seat, i) => ({name: seatName(seat), count: s.counts[i], dice: Array(s.counts[i]).fill(0),
        isTurn: s.turn === i, out: s.counts[i] === 0, isMe: i === me})),
      mine: mine?.map(n => ({icon: DICE[n]})) ?? null, seated: playing && (me >= 0) && !table.seats[me].left && (s.counts[me] > 0),
      bid: s.bid ? t("STG.Liars.currentBid", {name: seatName(table.seats[s.bid.seat]), count: s.bid.count}) : t("STG.Liars.noBid"),
      bidFace: s.bid ? DICE[s.bid.face] : "",
      canBid: myTurn, canCall: myTurn && !!s.bid
    };
    // The players see the bid form all the time, it opens on their turn
    if ( view.seated ) {
      const first = s.bid ? s.bid.count : 1;
      const suggested = s.bid ? (s.bid.face < 6 ? s.bid.face + 1 : 1) : 6;
      view.counts = Array.from({length: total - first + 1}, (_, k) => ({n: first + k,
        selected: (first + k) === (s.bid && (s.bid.face === 6) ? first + 1 : first)}));
      view.faces = [1, 2, 3, 4, 5, 6].map(n => ({n, selected: n === suggested}));
    }
    if ( s.reveal ) {
      const r = s.reveal;
      // The die of the bid sits inside the sentence
      const text = t(r.holds ? "STG.Liars.revealHolds" : "STG.Liars.revealLie", {caller: seatName(table.seats[r.caller]),
        name: seatName(table.seats[r.bid.seat]), count: r.bid.count, face: FACE_MARK, shown: r.shown,
        loser: seatName(table.seats[r.loser])});
      const [before, ...after] = text.split(FACE_MARK);
      // The box shows the round before: once the new round has its first bid it folds to one line
      const final = table.status === "done";
      const key = `${table.id}:${r.round}`;
      const toggled = (this.revealToggle?.key === key) ? this.revealToggle.open : null;
      view.reveal = {
        cups: table.seats.map((seat, i) => ({name: seatName(seat), dice: (r.dice[i] ?? []).map(n => ({icon: DICE[n], hit: n === r.bid.face}))}))
          .filter(cup => cup.dice.length),
        before, after: after.join(""), face: DICE[r.bid.face], key, final,
        label: t(final ? "STG.Liars.lastLift" : "STG.Liars.lastRound"),
        open: toggled ?? (final || !s.bid)
      };
    }
    return view;
  }

  /**
   * The words for a value of Mexico: the two dice, and what the throw is called.
   * @param {number} value
   * @returns {string}
   */
  static #mexicoValue(value) {
    const [a, b] = String(value).split("");
    if ( value === MEXICO ) return t("STG.Mexico.valueMexico", {a, b});
    return t(a === b ? "STG.Mexico.valuePair" : "STG.Mexico.valuePlain", {a, b});
  }

  /**
   * Mexico: the lives, the dice under the user's own cup, the announcement on the table and the last lifting of the cup.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #mexicoView(table, myTurn, me) {
    const s = table.state;
    const peek = this.peeked.get(table.id);
    const playing = table.status === "playing";
    // Whoever holds the cup sees the dice under it, until the cup is lifted
    const mine = ((peek?.rollId === s.rollId) && (s.cup?.seat === me) && playing) ? peek.dice : null;
    const view = {
      cups: table.seats.map((seat, i) => ({name: seatName(seat), lives: Array.from({length: LIVES}, (_, k) => ({full: k < s.lives[i]})),
        isTurn: playing && (s.turn === i), out: s.lives[i] === 0, isMe: i === me})),
      mine: mine?.length ? mine.map(n => ({icon: DICE[n]})) : null,
      holdsCup: playing && (me >= 0) && (s.cup?.seat === me),
      seated: playing && (me >= 0) && !table.seats[me].left && (s.lives[me] > 0),
      announced: s.announced ? t("STG.Mexico.announced", {name: seatName(table.seats[s.announced.seat])}) : t("STG.Mexico.noAnnounce"),
      announcedDice: s.announced ? String(s.announced.value).split("").map(n => ({icon: DICE[Number(n)]})) : null,
      announcedName: s.announced ? Tavern.#mexicoValue(s.announced.value) : "",
      canAnnounce: myTurn && (s.phase === "announce"),
      canBelieve: myTurn && (s.phase === "decide") && (s.announced?.value !== MEXICO),
      canCall: myTurn && (s.phase === "decide")
    };
    if ( view.seated ) {
      const last = s.announced?.value ?? null;
      // The values above the last announcement, the lowest one chosen
      const open = VALUES.filter(v => (last === null) || (mexicoRank(v) > mexicoRank(last)));
      view.values = open.map((v, k) => ({n: v, label: Tavern.#mexicoValue(v), selected: k === 0}));
    }
    if ( s.reveal ) {
      const r = s.reveal;
      const text = t(r.holds ? "STG.Mexico.revealHolds" : "STG.Mexico.revealLie", {name: seatName(table.seats[r.announced.seat]),
        value: Tavern.#mexicoValue(r.announced.value), caller: seatName(table.seats[r.caller]), actual: Tavern.#mexicoValue(r.actual),
        loser: seatName(table.seats[r.loser]), loss: t(r.loss > 1 ? "STG.Mexico.lossTwo" : "STG.Mexico.lossOne")});
      const final = table.status === "done";
      const key = `${table.id}:${r.round}`;
      const toggled = (this.revealToggle?.key === key) ? this.revealToggle.open : null;
      view.reveal = {text, dice: r.dice.map(n => ({icon: DICE[n]})), key, final,
        label: t(final ? "STG.Mexico.lastLift" : "STG.Mexico.lastRound"), open: toggled ?? (final || !s.announced)};
    }
    return view;
  }

  /**
   * Ship, captain and crew: what is aboard, the free dice, the throws left and the cargo of everyone.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #shipView(table, myTurn, me) {
    const s = table.state;
    const moves = myTurn ? GAMES.ship.moves(s, me) : [];
    return {
      crew: [["ship", "fa-ship"], ["captain", "fa-user-tie"], ["crew", "fa-people-group"]].map(([key, icon], k) => ({
        icon, label: t(`STG.Ship.${key}`), aboard: s[key], face: DICE[6 - k]})),
      dice: s.dice.map(n => ({icon: DICE[n]})),
      throwsLeft: t("STG.Ship.throws", {count: SHIP_THROWS - s.throws}),
      cargo: s.crew ? t("STG.Ship.cargo", {value: cargo(s)}) : t("STG.Ship.noCrew"),
      scores: table.seats.map((seat, i) => ({name: seatName(seat), score: s.scores[i], played: s.scores[i] !== null,
        isTurn: s.turn === i, left: !!seat.left, winner: !!table.result?.winners?.includes(i)})),
      last: s.last ? this.#shipLast(table, s.last, me) : "",
      done: table.status === "done",
      canRoll: moves.includes("roll"), canStop: moves.includes("stop")
    };
  }

  /**
   * The line about the turn finished last at ship, captain and crew.
   * @param {object} table
   * @param {{seat: number, score: number, crew?: boolean, dice?: number[]}} last
   * @param {number} me
   * @returns {string}
   */
  #shipLast(table, last, me) {
    // Tables of an older version know only the score
    const crew = last.crew ?? (last.score > 0);
    if ( !crew ) return this.#say(table, last.seat, me, "STG.Ship.lastEmpty");
    return this.#say(table, last.seat, me, "STG.Ship.last", {score: last.score, dice: (last.dice ?? []).join(" + ") || last.score});
  }

  /**
   * The people at a contest with what each rolls.
   * @param {object} table
   * @param {number} me
   * @returns {{name: string, formula: string, isTurn: boolean, isMe: boolean, out: boolean}[]}
   */
  #contestSeats(table, me) {
    const s = table.state;
    const mods = modsOf(s, table.seats.length);
    const playing = table.status === "playing";
    return table.seats.map((seat, i) => ({name: seatName(seat), formula: formulaText(s.profile, mods[i]), isMe: i === me,
      isTurn: playing && (s.turn === i), out: !!s.out?.[i] || !!seat.left, winner: !!table.result?.winners?.includes(i)}));
  }

  /**
   * Arm wrestling: the track with the marker, what both rolled last and the push button.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #armView(table, myTurn, me) {
    const s = table.state;
    const names = table.seats.map(seatName);
    const rolled = (seat, roll) => t("STG.Contest.rolled", {name: names[seat], roll: rollText(roll)});
    const view = {
      seats: this.#contestSeats(table, me), left: names[0], right: names[1],
      cells: Array.from({length: (TRACK * 2) + 1}, (_, k) => ({marker: k === (TRACK + s.marker), end: (k === 0) || (k === (TRACK * 2))})),
      round: t("STG.Armwrestle.round", {round: Math.min(s.round, ARM_ROUNDS), rounds: ARM_ROUNDS}),
      pending: s.pending ? rolled(0, s.pending) : "", canPush: myTurn, last: null
    };
    if ( s.last ) {
      view.last = {lines: s.last.rolls.map((roll, i) => rolled(i, roll)),
        result: s.last.step ? t("STG.Armwrestle.pushed", {name: names[s.last.winner], count: s.last.step}) : t("STG.Armwrestle.locked")};
    }
    return view;
  }

  /**
   * The drinking contest: who is still standing with how many strikes left, the difficulty of the round and a line
   * about the round settled last.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #drinkingView(table, myTurn, me) {
    const s = table.state;
    const names = table.seats.map(seatName);
    const view = {
      seats: this.#contestSeats(table, me).map((seat, i) => ({...seat, mugs: Array.from({length: STRIKES}, (_, k) => ({full: k < (STRIKES - s.strikes[i])})),
        rolled: s.rolled[i] ? rollText(s.rolled[i]) : ""})),
      round: table.status === "done" ? "" : t("STG.Drinking.round", {round: s.round, dc: s.dc}), canDrink: myTurn, last: null
    };
    if ( s.last ) {
      const index = s.last.round - 1;
      view.last = {title: t(`STG.Drinking.lines.${index % DRINK_LINES}`), dc: t("STG.Drinking.dc", {round: s.last.round, dc: s.last.dc}),
        rows: s.last.rows.map(row => {
          const kind = row.out ? "out" : (row.pass ? "pass" : "fail");
          const variant = (row.seat + index) % DRINK_VARIANTS[kind];
          return {kind, text: t(`STG.Drinking.${kind}.${variant}`, {name: names[row.seat], roll: rollText(row.roll)})};
        })};
    }
    return view;
  }

  /**
   * Darts: the board with every dart that stuck, the points of the seats and the last throw.
   * @param {object} table
   * @param {boolean} myTurn
   * @param {number} me
   * @returns {object}
   */
  #dartsView(table, myTurn, me) {
    const s = table.state;
    const names = table.seats.map(seatName);
    const darts = s.throws.flatMap((list, seat) => list.map((throwRecord, k) => ({...positionOf(throwRecord), seat, hit: throwRecord.points > 0,
      last: !!s.last && (s.last.seat === seat) && (k === list.length - 1)})));
    const view = {
      seats: this.#contestSeats(table, me).map((seat, i) => ({...seat, score: s.scores[i], throws: s.throws[i].map(x => x.points).join(" · "),
        // One group per round of three, so a round never breaks over two lines
        rounds: s.throws[i].reduce((groups, x, k) => { if ( k % 3 === 0 ) groups.push([]); groups.at(-1).push(x.points); return groups; }, [])
          .map(group => group.join(" · "))})),
      darts,
      round: table.status === "done" ? "" : t("STG.Darts.round", {round: Math.min(s.round, DART_ROUNDS), rounds: DART_ROUNDS, left: THROWS - s.thrown}),
      canThrow: myTurn, last: ""
    };
    if ( s.last ) {
      view.last = t("STG.Darts.last", {name: names[s.last.seat], roll: rollText(s.last), ring: t(`STG.Darts.ring.${s.last.ring}`), points: s.last.points});
    }
    return view;
  }

  /* -------------------------------------------- */

  /** @this {Tavern} */
  static #onChoose(event, target) {
    this.tableId = target.closest("[data-table-id]").dataset.tableId;
    this.render();
  }

  /** @this {Tavern} */
  static #onMorrisPick(event, target) {
    const point = Number(target.dataset.point);
    const same = (this.morrisFrom?.tableId === this.tableId) && (this.morrisFrom.point === point);
    this.morrisFrom = same ? null : {tableId: this.tableId, point};
    this.render();
  }

  /** @this {Tavern} */
  static async #onLiarsBid(event, target) {
    const felt = target.closest("[data-table-id]");
    const count = felt.querySelector("select[name=liarsCount]")?.value;
    const face = felt.querySelector("select[name=liarsFace]")?.value;
    for ( const b of this.element.querySelectorAll("[data-action=play], [data-action=liarsBid]") ) b.disabled = true;
    const result = await request("move", {tableId: felt.dataset.tableId, move: `b:${count}:${face}`});
    if ( !report(result) ) this.render();
  }

  /** @this {Tavern} */
  static async #onMexicoAnnounce(event, target) {
    const felt = target.closest("[data-table-id]");
    const value = felt.querySelector("select[name=mexicoValue]")?.value;
    for ( const b of this.element.querySelectorAll("[data-action=play], [data-action=mexicoAnnounce]") ) b.disabled = true;
    const result = await request("move", {tableId: felt.dataset.tableId, move: `a:${value}`});
    if ( !report(result) ) this.render();
  }

  /** @this {Tavern} */
  static async #onPostRanking() {
    if ( report(await request("postRanking")) ) ui.notifications.info(t("STG.Rank.posted"));
  }

  /** @this {Tavern} */
  static async #onNewEvening() {
    const ok = await DialogV2.confirm({window: {title: t("STG.Rank.newEvening")}, content: `<p>${esc(t("STG.Rank.newEveningConfirm"))}</p>`,
      rejectClose: false});
    if ( ok ) report(await request("newEvening"));
  }

  /** @this {Tavern} */
  static #onToggleGuide() {
    this.showGuide = !this.showGuide;
    this.render();
  }

  /** @this {Tavern} */
  static async #onNewTable() {
    const disabled = setting("disabledGames") ?? [];
    const offered = Object.values(GAMES).filter(g => gameOffered(g.id, disabled));
    if ( !offered.length ) return ui.notifications.warn(t("STG.NoGames"));
    const adapter = moneyAdapter();
    const form = newTableForm({offered, stakes: !!setting("stakes"), adapter, actors: candidateActors(adapter, game.user),
      own: game.user.character?.id, balance: seat => balanceOf(adapter, seat)});
    const result = await DialogV2.prompt({
      window: {title: t("STG.Table.new")},
      content: form.content,
      rejectClose: false,
      render: form.render,
      ok: {label: t("STG.Table.open"), callback: (event, button) => {
        const formData = button.form.elements;
        return {game: formData.game.value, guest: formData.opponent.value || null, stakeRaw: form.stakeGames.includes(formData.game.value)
          ? String(formData.stake?.value ?? "").trim() : "", actorId: formData.actor?.value || null};
      }}
    });
    if ( !result ) return;
    const payload = {game: result.game, guest: result.guest};
    if ( result.stakeRaw && (Number(result.stakeRaw.replace(",", ".")) !== 0) ) {
      const stake = parseStake(result.stakeRaw, adapter.mainValue);
      if ( stake === null ) return ui.notifications.warn(t("STG.Error.badStake"));
      payload.stake = stake;
      payload.actorId = result.actorId;
    }
    const answer = await request("create", payload);
    if ( report(answer) ) {
      this.tableId = answer.tableId;
      this.render();
    }
  }

  /**
   * The table id of a button.
   * @param {HTMLElement} target
   * @returns {string}
   */
  static #table(target) {
    return target.closest("[data-table-id]")?.dataset.tableId;
  }

  /** @this {Tavern} */
  static async #onOfferNow() {
    tipUsed(MODULE_ID, "breakOffer");
    if ( report(await request("suggest")) ) ui.notifications.info(t("STG.Offer.sent"));
  }

  /** @this {Tavern} */
  static async #onToggleLobby(event, target) {
    const on = !this.data.lobby();
    const mode = (target.dataset.mode === "permanent") ? "permanent" : "session";
    if ( on ) tipUsed(MODULE_ID, "lobbyOpen");
    report(await request("lobby", {on, mode}));
  }

  /** @this {Tavern} */
  static #onCheer(event, target) {
    if ( !this.tableId || !sendCheer(this.tableId, target.dataset.cheer) ) return;
    this.#cheerUntil = Date.now() + CHEER_GAP;
    this.render();
    setTimeout(() => { if ( this.rendered ) this.render(); }, CHEER_GAP + 60);
  }

  /** @this {Tavern} */
  static async #onOfferEnd() {
    report(await request("suggestEnd"));
  }

  /** @this {Tavern} */
  static async #onJoin(event, target) {
    const tableId = Tavern.#table(target);
    const actorId = await stakeActor(tables().find(x => x.id === tableId));
    if ( actorId === false ) return;
    report(await request("join", {tableId, actorId}));
  }

  /** @this {Tavern} */
  static async #onStart(event, target) {
    report(await request("start", {tableId: Tavern.#table(target)}));
  }

  /** @this {Tavern} */
  static async #onAddGuest(event, target) {
    const guest = await DialogV2.prompt({
      window: {title: t("STG.Table.addGuest")},
      content: addGuestContent(),
      rejectClose: false,
      ok: {label: t("STG.Table.invite"), callback: (event, button) => button.form.elements.guest.value}
    });
    if ( guest ) report(await request("addGuest", {tableId: Tavern.#table(target), guest}));
  }

  /** @this {Tavern} */
  static async #onPlay(event, target) {
    const raw = target.dataset.move;
    const move = /^\d+$/.test(raw) ? Number(raw) : raw;
    for ( const b of this.element.querySelectorAll("[data-action=play]") ) b.disabled = true;
    this.morrisFrom = null;
    const result = await request("move", {tableId: Tavern.#table(target), move});
    if ( !report(result) ) this.render();
  }

  /** @this {Tavern} */
  static async #onRematch(event, target) {
    report(await request("rematch", {tableId: Tavern.#table(target)}));
  }

  /** @this {Tavern} */
  static async #onLeave(event, target) {
    const tableId = Tavern.#table(target);
    const table = tables().find(x => x.id === tableId);
    if ( table?.status === "playing" ) {
      const ok = await DialogV2.confirm({window: {title: t("STG.Table.leave")}, content: `<p>${esc(t("STG.Table.leaveConfirm"))}</p>`,
        rejectClose: false});
      if ( !ok ) return;
    }
    report(await request("leave", {tableId}));
  }

  /** @this {Tavern} */
  static async #onCloseTable(event, target) {
    report(await request("close", {tableId: Tavern.#table(target)}));
  }
}

onWatchChange(refreshTavern, () => foundry.applications.instances.get(Tavern.DEFAULT_OPTIONS.id)?.redrawBubbles());

export const __test__ = {cardView, MODULE_ID};
