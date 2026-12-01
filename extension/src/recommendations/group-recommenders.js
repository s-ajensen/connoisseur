export function groupRecommenders({ friends, recommendations }) {
  const friendById = new Map(friends.map((friend) => [friend.id, friend]));
  const friendsByVideo = new Map();
  for (const { videoId, friendId } of recommendations) {
    friendsByVideo.set(videoId, [...(friendsByVideo.get(videoId) ?? []), friendById.get(friendId)]);
  }
  return Object.fromEntries(friendsByVideo);
}
