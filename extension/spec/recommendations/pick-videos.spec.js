import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pickVideos } from "../../src/recommendations/pick-videos.js";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse("2026-11-27T12:00:00Z");

const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: null };
const jacob = { id: 17, nickname: "Little Jacob", avatarUrl: null };

function recommend(videoId, friend, { daysAgo = 0, status = null } = {}) {
  return { videoId, friendId: friend.id, recommendedAt: new Date(now - daysAgo * DAY).toISOString(), status };
}

function list(recommendations, ownVideoIds = []) {
  return { friends: [roman, jacob], recommendations, ownVideoIds };
}

function answerInTurn(...numbers) {
  return () => numbers.shift() ?? 0;
}

function pick(listing, { count = 1, shownVideoIds = [], random = () => 0 } = {}) {
  return pickVideos({ listing, count, shownVideoIds, now, random });
}

describe("pickVideos", () => {
  it("picks nothing when no videos are wanted", () => {
    assert.deepEqual(pick(list([recommend("LibertyCity", roman)]), { count: 0 }), []);
  });

  it("picks nothing when friends recommended nothing", () => {
    assert.deepEqual(pick(list([])), []);
  });

  it("never picks a video the page already shows", () => {
    assert.deepEqual(pick(list([recommend("LibertyCity", roman)]), { shownVideoIds: ["LibertyCity"] }), []);
  });

  it("never picks a video the caller recommended too", () => {
    assert.deepEqual(pick(list([recommend("LibertyCity", roman)], ["LibertyCity"])), []);
  });

  it("never picks a video the caller has seen or skipped", () => {
    const listing = list([
      recommend("LibertyCity", roman, { status: "seen" }),
      recommend("BohanBridge", roman, { status: "skipped" }),
    ]);

    assert.deepEqual(pick(listing, { count: 2 }), []);
  });

  it("picks every open video once when more are wanted than exist", () => {
    const listing = list([recommend("LibertyCity", roman), recommend("LibertyCity", jacob), recommend("BohanBridge", jacob)]);

    assert.deepEqual(pick(listing, { count: 5 }).sort(), ["BohanBridge", "LibertyCity"]);
  });

  it("picks a friend at random before it picks one of that friend's videos", () => {
    const listing = list([
      recommend("LibertyCity", roman),
      recommend("BohanBridge", roman),
      recommend("RomansCabs1", roman),
      recommend("CluckinBell", jacob),
    ]);

    assert.deepEqual(pick(listing, { random: answerInTurn(0.99, 0) }), ["CluckinBell"]);
    assert.deepEqual(pick(listing, { random: answerInTurn(0, 0) }), ["LibertyCity"]);
  });

  it("gives a video recommended a week ago half the chance of one recommended now", () => {
    const listing = list([recommend("LibertyCity", roman), recommend("BohanBridge", roman, { daysAgo: 7 })]);

    assert.deepEqual(pick(listing, { random: answerInTurn(0, 0.66) }), ["LibertyCity"]);
    assert.deepEqual(pick(listing, { random: answerInTurn(0, 0.67) }), ["BohanBridge"]);
  });
});
