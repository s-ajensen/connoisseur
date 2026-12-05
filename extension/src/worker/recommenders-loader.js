import { groupRecommenders } from "../recommendations/group-recommenders.js";
import { removeMutedFriends } from "../recommendations/remove-muted-friends.js";

export function createRecommendersLoader({ loadRecommendations, loadSettings }) {
  return async function loadRecommenders() {
    const { mutedFriends } = await loadSettings();
    return groupRecommenders(removeMutedFriends(await loadRecommendations(), mutedFriends));
  };
}
