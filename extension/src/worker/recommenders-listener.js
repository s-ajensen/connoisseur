import { findRecommenders } from "../recommendations/find-recommenders.js";

export function createRecommendersListener(loadRecommendations) {
  return (message, sender, sendResponse) => {
    if (!asksForRecommenders(message)) return false;
    loadRecommendations().then((recommendations) =>
      sendResponse(findRecommenders(recommendations, message.videoIds)),
    );
    return true;
  };
}

function asksForRecommenders(message) {
  return Array.isArray(message?.videoIds);
}
