/**
 * Settings of the module. Like in every Sephral module, all options appear in Foundry's settings dialog under this
 * module, starting with the module language.
 */

import {MODULE_ID, t} from "./config.mjs";
import {refreshTavern} from "./app.mjs";
import {syncOffer} from "./offer-app.mjs";
import {updateMarkers} from "./marker.mjs";
import {FOLLOW_FOUNDRY, applyModuleLanguage} from "./language.mjs";
import {runSelfTest} from "./selftest.mjs";
import {TavernSettings} from "./config-app.mjs";

/**
 * The settings of the module, in the order they appear in the settings dialog.
 * @type {Record<string, object>}
 */
export const SETTINGS = {
  uiLanguage: {type: String, default: FOLLOW_FOUNDRY, scope: "client", onChange: onLanguageChange, choices: {
    [FOLLOW_FOUNDRY]: "STG.LANGUAGE.default", de: "STG.LANGUAGE.de", en: "STG.LANGUAGE.en"}},
  chatCards: {type: String, default: "all", choices: {
    all: "STG.SETTINGS.chatCards.all", results: "STG.SETTINGS.chatCards.results", off: "STG.SETTINGS.chatCards.off"}},
  pigGoal: {type: Number, default: 50, range: {min: 20, max: 100, step: 10}},
  // Off by default: a window nobody asked for annoys more than it helps
  breakOffer: {type: Boolean, default: false},
  cheers: {type: Boolean, default: true, onChange: () => refreshTavern()},
  contestStats: {type: Boolean, default: true},
  stakes: {type: Boolean, default: false},
  stakeMoney: {type: String, default: "auto", choices: {auto: "STG.SETTINGS.stakeMoney.auto", chips: "STG.SETTINGS.stakeMoney.chips"}},
  shareImageCredit: {type: Boolean, default: true},
  chipsStart: {type: Number, default: 100, range: {min: 10, max: 10000, step: 10}}
};

/**
 * Switch the module strings when the user picks another module language.
 * @param {string} value
 */
function onLanguageChange(value) {
  applyModuleLanguage(value).then(() => {
    // The window title is part of the frame, which a normal redraw keeps
    foundry.applications.instances.get("stg-tavern")?.render({window: {title: t("STG.Title")}});
    document.querySelector("#chat-controls .stg-chat-button")?.setAttribute("aria-label", t("STG.Title"));
    refreshTavern();
    ui.controls?.render({reset: true})?.catch?.(() => {});
    if ( game.settings.sheet?.rendered ) game.settings.sheet.render();
  });
}

/**
 * The break suggestion used to be on by default, so worlds may have it stored as on without anybody asking for it.
 * It goes off once per world; a GM who wants it switches it on again and it stays on.
 */
export async function turnOfferOffOnce() {
  if ( (game.users.activeGM?.id !== game.user.id) || game.settings.get(MODULE_ID, "offerOffOnce") ) return;
  if ( game.settings.get(MODULE_ID, "breakOffer") ) await game.settings.set(MODULE_ID, "breakOffer", false);
  await game.settings.set(MODULE_ID, "offerOffOnce", true);
}

/** The menu button which runs the self-test. */
class TavernSelfTestMenu extends foundry.applications.api.ApplicationV2 {
  /** @override */
  async render() {
    if ( game.user.isGM ) await runSelfTest();
    return this;
  }
}

/**
 * Register all settings of the module and the self-test menu button.
 */
export function registerSettings() {
  for ( const [key, def] of Object.entries(SETTINGS) ) {
    game.settings.register(MODULE_ID, key, {
      name: `STG.SETTINGS.${key}.name`,
      hint: `STG.SETTINGS.${key}.hint`,
      scope: def.scope ?? "world",
      config: true,
      type: def.range ? new foundry.data.fields.NumberField({...def.range, initial: def.default}) : def.type,
      choices: def.choices,
      default: def.default,
      onChange: def.onChange
    });
  }
  // The tables, written by the active GM's client; every change redraws the tavern
  game.settings.register(MODULE_ID, "tables", {scope: "world", config: false, type: Array, default: [],
    onChange: () => {
      refreshTavern();
      syncOffer();
    }});
  // The suggestion for the break, the games started so far and the users who finished their first game
  game.settings.register(MODULE_ID, "offer", {scope: "world", config: false, type: Object, default: {},
    onChange: () => {
      syncOffer();
      refreshTavern();
    }});
  // Whether the switch of the break suggestion was turned off once, see turnOfferOffOnce
  game.settings.register(MODULE_ID, "offerOffOnce", {scope: "world", config: false, type: Boolean, default: false});
  // The tavern kept open until the session starts (GM switch): {id, at} or empty; closes when the game is resumed
  game.settings.register(MODULE_ID, "lobby", {scope: "world", config: false, type: Object, default: {},
    onChange: () => {
      syncOffer();
      refreshTavern();
      updateMarkers();
    }});
  // The GM's extra bonus per player in the contests (user id -> number)
  game.settings.register(MODULE_ID, "contestBonuses", {scope: "world", config: false, type: Object, default: {}});
  // The chips of every user at the tables that play for chips (user id -> chips)
  game.settings.register(MODULE_ID, "chips", {scope: "world", config: false, type: Object, default: {},
    onChange: () => refreshTavern()});
  // The ranking of the evening and the wins of all evenings, written by the active GM's client
  game.settings.register(MODULE_ID, "ranking", {scope: "world", config: false, type: Object, default: {},
    onChange: () => refreshTavern()});
  game.settings.register(MODULE_ID, "played", {scope: "world", config: false, type: Object, default: {}});
  game.settings.register(MODULE_ID, "introduced", {scope: "world", config: false, type: Array, default: [],
    onChange: () => refreshTavern()});
  // The games the GM switched off in the tavern settings; a new game of a later version is on offer at once
  game.settings.register(MODULE_ID, "disabledGames", {scope: "world", config: false, type: Array, default: [],
    onChange: () => {
      refreshTavern();
      syncOffer();
    }});
  game.settings.register(MODULE_ID, "acknowledgedVersions", {scope: "client", config: false, type: String, default: ""});
  game.settings.registerMenu(MODULE_ID, "tavernSettings", {
    name: "STG.Config.title",
    label: "STG.Config.menuLabel",
    hint: "STG.Config.menuHint",
    icon: "fa-solid fa-gear",
    type: TavernSettings,
    restricted: true
  });
  game.settings.registerMenu(MODULE_ID, "selfTest", {
    name: "STG.SELFTEST.Title",
    label: "STG.SELFTEST.Run",
    hint: "STG.SELFTEST.Hint",
    icon: "fa-solid fa-stethoscope",
    type: TavernSelfTestMenu,
    restricted: true
  });
}
