import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { removeMutedFriends } from "../../src/recommendations/remove-muted-friends.js";

const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const jacob = { id: 17, nickname: "Little Jacob", avatarUrl: null };

function recommend(videoId, friend) {
  return { videoId, friendId: friend.id, recommendedAt: "2026-11-27T04:10:00Z", status: null };
}

function list() {
  return {
    friends: [roman, jacob],
    recommendations: [recommend("LibertyCity", roman), recommend("LibertyCity", jacob), recommend("BohanBridge", roman)],
    ownVideoIds: ["RomansCabs1"],
  };
}

describe("removeMutedFriends", () => {
  it("removes nothing when no friend is muted", () => {
    assert.deepEqual(removeMutedFriends(list(), []), list());
  });

  it("removes a muted friend and that friend's recommendations, and leaves the given listing as it was", () => {
    const listing = list();

    assert.deepEqual(removeMutedFriends(listing, [roman.id]), {
      friends: [jacob],
      recommendations: [recommend("LibertyCity", jacob)],
      ownVideoIds: ["RomansCabs1"],
    });
    assert.deepEqual(listing, list());
  });

  it("removes every muted friend", () => {
    assert.deepEqual(removeMutedFriends(list(), [jacob.id, roman.id]), {
      friends: [],
      recommendations: [],
      ownVideoIds: ["RomansCabs1"],
    });
  });
});
