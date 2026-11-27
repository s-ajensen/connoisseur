export function findRecommenders(recommendations, videoIds) {
  return Object.fromEntries(
    videoIds
      .filter((videoId) => isRecommended(recommendations, videoId))
      .map((videoId) => [videoId, recommendations[videoId]]),
  );
}

function isRecommended(recommendations, videoId) {
  return Object.hasOwn(recommendations, videoId) && recommendations[videoId].length > 0;
}
