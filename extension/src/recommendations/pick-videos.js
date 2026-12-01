const HALF_LIFE_MS = 7 * 24 * 60 * 60 * 1000;

export function pickVideos({ listing, count, shownVideoIds, now, random }) {
  const taken = new Set([...shownVideoIds, ...listing.ownVideoIds]);
  const picked = [];
  while (picked.length < count) {
    const friends = groupOpenByFriend(listing.recommendations, taken);
    if (friends.length === 0) break;
    const recommendations = friends[Math.floor(random() * friends.length)];
    const { videoId } = pickWeighted(recommendations, (recommendation) => weighRecency(recommendation, now), random);
    picked.push(videoId);
    taken.add(videoId);
  }
  return picked;
}

function groupOpenByFriend(recommendations, taken) {
  const byFriend = new Map();
  for (const recommendation of recommendations) {
    if (recommendation.status !== null || taken.has(recommendation.videoId)) continue;
    byFriend.set(recommendation.friendId, [...(byFriend.get(recommendation.friendId) ?? []), recommendation]);
  }
  return [...byFriend.values()];
}

function weighRecency({ recommendedAt }, now) {
  return 0.5 ** ((now - Date.parse(recommendedAt)) / HALF_LIFE_MS);
}

function pickWeighted(items, weigh, random) {
  const weights = items.map(weigh);
  let remaining = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [index, item] of items.entries()) {
    remaining -= weights[index];
    if (remaining < 0) return item;
  }
  return items.at(-1);
}
