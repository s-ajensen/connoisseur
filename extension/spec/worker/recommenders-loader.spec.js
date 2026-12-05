import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRecommendersLoader } from "../../src/worker/recommenders-loader.js";

const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const jacob = { id: 17, nickname: "Little Jacob", avatarUrl: null };

function recommend(videoId, friend) {
  return { videoId, friendId: friend.id, recommendedAt: "2026-11-27T04:10:00Z", status: null };
}

const listing = {
  friends: [roman, jacob],
  recommendations: [recommend("LibertyCity", roman), recommend("LibertyCity", jacob), recommend("BohanBridge", roman)],
  ownVideoIds: [],
};

function load(mutedFriends) {
  const loadRecommenders = createRecommendersLoader({
    loadRecommendations: async () => listing,
    loadSettings: async () => ({ replacementRatio: 0.25, mutedFriends }),
  });
  return loadRecommenders();
}

describe("the recommenders loader", () => {
  it("answers the friends who recommended each video", async () => {
    assert.deepEqual(await load([]), { LibertyCity: [roman, jacob], BohanBridge: [roman] });
  });

  it("leaves out a muted friend, and a video only that friend recommended", async () => {
    assert.deepEqual(await load([roman.id]), { LibertyCity: [jacob] });
  });
});
