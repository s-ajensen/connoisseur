export function dropVideos({ listing, placedVideoIds, wanted, random }) {
  const recommended = new Set(listing.recommendations.map(({ videoId }) => videoId));
  const kept = placedVideoIds.filter((videoId) => recommended.has(videoId));
  const dropped = placedVideoIds.filter((videoId) => !recommended.has(videoId));
  while (kept.length > wanted) dropped.push(...kept.splice(Math.floor(random() * kept.length), 1));
  return dropped;
}
