import { pickVideos } from "../recommendations/pick-videos.js";
import { readShare } from "../settings.js";

export function createPicksListener({ loadListing, storage, now, random }) {
  return (message, sender, sendResponse) => {
    if (!message?.pickVideos) return false;
    pick(message.pickVideos).then(sendResponse);
    return true;
  };

  async function pick({ tiles, filled, shownVideoIds }) {
    const count = Math.floor((await readShare(storage)) * tiles) - filled;
    return pickVideos({ listing: await loadListing(), count, shownVideoIds, now: now(), random });
  }
}
