// The "Did you know?" tips of the tavern (tips.mjs). The keys are the usage counters of the same features.

import {setting} from "./config.mjs";

/**
 * The tips in the order they come.
 * @returns {object[]}
 */
export function tavernTips() {
  return [
    {key: "lobbyOpen", text: "STG.Tips.lobby", player: false, highlight: "[data-action='toggleLobby']"},
    {key: "breakOffer", text: "STG.Tips.offer", player: false, highlight: "[data-action='offerNow']"},
    {key: "spectateStart", text: "STG.Tips.watch", highlight: ".stg-entry-watch"},
    {key: "gameMexico", text: "STG.Tips.mia", highlight: "[data-action='newTable']"},
    // Players only see it when the GM switched stakes on, the GM sees it until the first table with a stake
    {key: "stakeTable", text: "STG.Tips.stakes", highlight: "[data-action='newTable']",
      available: () => !!game.user?.isGM || !!setting("stakes")},
    {key: "shareImageSaved", text: "STG.Tips.share", highlight: ".stg-share-button", available: () => !!document.querySelector(".stg-share-button")}
  ];
}
