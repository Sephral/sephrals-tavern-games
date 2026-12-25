/**
 * The open sign: while the GM keeps the tavern open for good (and a GM is online) the players see a small lit dot on the
 * tavern's buttons, the tool in the token controls and the button in the chat controls, with the tooltip "Tavern open".
 */

import {setting, t} from "./config.mjs";
import {refreshMenu} from "./menu.mjs";
import {cleanLobby, openSign} from "./suggest-rules.mjs";

/** The buttons of the tavern. */
const BUTTONS = ".stg-chat-button, [data-tool='stg-tavern']";

/**
 * Does this player see the open sign now?
 * @returns {boolean}
 */
export function tavernOpen() {
  try {
    return !game.user.isGM && openSign(cleanLobby(setting("lobby")), !!game.users.activeGM);
  } catch {
    // The sign is cosmetic: without the settings there is nothing to show
    return false;
  }
}

/**
 * Show or hide the open sign on the buttons that exist now. Call after the buttons are drawn and whenever the open
 * tavern or the GMs online change.
 */
export function updateMarkers(buttons = null) {
  const on = tavernOpen();
  for ( const button of buttons ?? document.querySelectorAll(BUTTONS) ) {
    if ( on ) {
      if ( button.dataset.stgTip === undefined ) button.dataset.stgTip = button.dataset.tooltip ?? "";
      button.dataset.tooltip = t("STG.Lobby.markerTip");
    }
    else if ( button.dataset.stgTip !== undefined ) {
      button.dataset.tooltip = button.dataset.stgTip;
      delete button.dataset.stgTip;
    }
    button.classList?.toggle("stg-open", on);
  }
  // The tool in the menu Module tools shows the same sign
  if ( !buttons ) refreshMenu();
}
