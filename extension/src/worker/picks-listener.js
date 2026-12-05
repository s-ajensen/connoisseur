import { pickVideos } from "../recommendations/pick-videos.js";
import { removeMutedFriends } from "../recommendations/remove-muted-friends.js";

export function createPicksListener({ loadRecommendations, loadSettings, now, random }) {
  return (message, sender, sendResponse) => {
    if (!message?.pickVideos) return false;
    pick(message.pickVideos).then(sendResponse);
    return true;
  };

  async function pick({ tiles, filled, shownVideoIds }) {
    const { replacementRatio, mutedFriends } = await loadSettings();
    const count = Math.floor(replacementRatio * tiles) - filled;
    const listing = removeMutedFriends(await loadRecommendations(), mutedFriends);
    return pickVideos({ listing, count, shownVideoIds, now: now(), random });
  }
}
