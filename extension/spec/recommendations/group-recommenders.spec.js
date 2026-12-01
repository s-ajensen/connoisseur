import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { groupRecommenders } from "../../src/recommendations/group-recommenders.js";

const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const jacob = { id: 17, nickname: "Little Jacob", avatarUrl: null };

function recommend(videoId, friend) {
  return { videoId, friendId: friend.id, recommendedAt: "2026-11-27T04:10:00Z", status: null };
}

describe("groupRecommenders", () => {
  it("answers nothing for a listing without recommendations", () => {
    assert.deepEqual(groupRecommenders({ friends: [], recommendations: [], ownVideoIds: ["LibertyCity"] }), {});
  });

  it("names the friend who recommended each video", () => {
    const listing = {
      friends: [jacob, roman],
      recommendations: [recommend("LibertyCity", roman), recommend("BohanBridge", jacob)],
    };

    assert.deepEqual(groupRecommenders(listing), { LibertyCity: [roman], BohanBridge: [jacob] });
  });

  it("names every friend who recommended the same video, in the listing's order", () => {
    const listing = {
      friends: [jacob, roman],
      recommendations: [recommend("LibertyCity", roman), recommend("LibertyCity", jacob)],
    };

    assert.deepEqual(groupRecommenders(listing), { LibertyCity: [roman, jacob] });
  });

  it("groups a video whose id names a built-in object property", () => {
    const listing = { friends: [roman], recommendations: [recommend("constructor", roman)] };

    assert.deepEqual(groupRecommenders(listing), { constructor: [roman] });
  });
});
