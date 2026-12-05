export function removeMutedFriends(listing, mutedFriends) {
  return {
    ...listing,
    friends: listing.friends.filter(({ id }) => !mutedFriends.includes(id)),
    recommendations: listing.recommendations.filter(({ friendId }) => !mutedFriends.includes(friendId)),
  };
}
