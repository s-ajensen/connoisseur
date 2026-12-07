import { dropVideos } from "../recommendations/drop-videos.js";
import { pickVideos } from "../recommendations/pick-videos.js";
import { removeMutedFriends } from "../recommendations/remove-muted-friends.js";

export function createPicksListener({ loadRecommendations, loadSettings, now, random }) {
  return (message, sender, sendResponse) => {
    if (!message?.pickVideos) return false;
    pick(message.pickVideos).then(sendResponse);
    return true;
  };

  async function pick({ tiles, placedVideoIds, shownVideoIds }) {
    const { replacementRatio, mutedFriends } = await loadSettings();
    const wanted = Math.floor(replacementRatio * tiles);
    const listing = removeMutedFriends(await loadRecommendations(), mutedFriends);
    const drop = dropVideos({ listing, placedVideoIds, wanted, random });
    const count = wanted - (placedVideoIds.length - drop.length);
    return { add: pickVideos({ listing, count, shownVideoIds, now: now(), random }), drop };
  }
}
