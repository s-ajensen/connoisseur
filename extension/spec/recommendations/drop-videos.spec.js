import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dropVideos } from "../../src/recommendations/drop-videos.js";

const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: null };
const jacob = { id: 17, nickname: "Little Jacob", avatarUrl: null };

function recommend(videoId, friend, status = null) {
  return { videoId, friendId: friend.id, recommendedAt: "2026-11-27T04:10:00Z", status };
}

const listing = {
  friends: [roman, jacob],
  recommendations: [
    recommend("LibertyCity", roman),
    recommend("LibertyCity", jacob),
    recommend("BohanBridge", roman, "seen"),
    recommend("RomansCabs1", jacob, "skipped"),
  ],
  ownVideoIds: [],
};

function drop(placedVideoIds, { wanted = 3, random = () => 0 } = {}) {
  return dropVideos({ listing, placedVideoIds, wanted, random });
}

describe("dropVideos", () => {
  it("drops nothing when nothing is placed", () => {
    assert.deepEqual(drop([]), []);
  });

  it("drops nothing when friends recommend every placed video and no more are placed than wanted", () => {
    assert.deepEqual(drop(["LibertyCity"], { wanted: 1 }), []);
  });

  it("keeps a placed video the user has seen or skipped", () => {
    assert.deepEqual(drop(["BohanBridge", "RomansCabs1"]), []);
  });

  it("drops a placed video no friend recommends", () => {
    assert.deepEqual(drop(["LibertyCity", "CluckinBell"]), ["CluckinBell"]);
  });

  it("drops every placed video when none are wanted", () => {
    assert.deepEqual(drop(["LibertyCity", "BohanBridge"], { wanted: 0 }).sort(), ["BohanBridge", "LibertyCity"]);
  });

  it("drops as many as are placed beyond those wanted, chosen by the dice", () => {
    const placed = ["LibertyCity", "BohanBridge", "RomansCabs1"];

    assert.deepEqual(drop(placed, { wanted: 2, random: () => 0 }), ["LibertyCity"]);
    assert.deepEqual(drop(placed, { wanted: 2, random: () => 0.99 }), ["RomansCabs1"]);
  });

  it("counts only the videos friends still recommend against those wanted", () => {
    assert.deepEqual(drop(["CluckinBell", "LibertyCity", "BohanBridge"], { wanted: 2 }), ["CluckinBell"]);
  });
});
