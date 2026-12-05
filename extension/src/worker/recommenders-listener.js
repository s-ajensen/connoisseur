import { findRecommenders } from "../recommendations/find-recommenders.js";

export function createRecommendersListener(loadRecommenders) {
  return (message, sender, sendResponse) => {
    if (!asksForRecommenders(message)) return false;
    loadRecommenders().then((recommenders) =>
      sendResponse(findRecommenders(recommenders, message.videoIds)),
    );
    return true;
  };
}

function asksForRecommenders(message) {
  return Array.isArray(message?.videoIds);
}
