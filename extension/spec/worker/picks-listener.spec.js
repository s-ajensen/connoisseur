import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createPicksListener } from "../../src/worker/picks-listener.js";

const now = Date.parse("2026-11-27T12:00:00Z");
const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: null };
const videoIds = ["LibertyCity", "BohanBridge", "RomansCabs1", "CluckinBell", "BurgerShot1", "ComradesBar"];

const listing = {
  friends: [roman],
  recommendations: videoIds.map((videoId) => ({ videoId, friendId: roman.id, recommendedAt: "2026-11-27T04:10:00Z", status: null })),
  ownVideoIds: [],
};

function ask(pickVideos, { replacementRatio = 0.25, mutedFriends = [] } = {}) {
  const listener = createPicksListener({
    loadRecommendations: async () => listing,
    loadSettings: async () => ({ replacementRatio, mutedFriends }),
    now: () => now,
    random: () => 0,
  });
  return new Promise((resolve) => {
    if (!listener({ pickVideos }, {}, resolve)) resolve("not handled");
  });
}

function askWithPlaced(placedVideoIds, tiles, settings) {
  return ask({ tiles, placedVideoIds, shownVideoIds: placedVideoIds }, settings);
}

describe("the picks listener", () => {
  it("leaves other messages to other listeners", () => {
    const listener = createPicksListener({});

    assert.equal(listener({ videoIds: ["LibertyCity"] }, {}, () => {}), false);
    assert.equal(listener(null, {}, () => {}), false);
  });

  it("adds and drops nothing once the page has its share of friends' videos", async () => {
    const answer = await askWithPlaced(["LibertyCity", "BohanBridge", "RomansCabs1"], 12);

    assert.deepEqual(answer, { add: [], drop: [] });
  });

  it("adds nothing and drops every placed video when the settings ask for no friends' videos", async () => {
    const answer = await askWithPlaced(["LibertyCity"], 12, { replacementRatio: 0 });

    assert.deepEqual(answer, { add: [], drop: ["LibertyCity"] });
  });

  it("adds no video a muted friend recommended, and drops a placed video only that friend recommended", async () => {
    const answer = await askWithPlaced(["LibertyCity"], 12, { mutedFriends: [roman.id] });

    assert.deepEqual(answer, { add: [], drop: ["LibertyCity"] });
  });

  it("drops the placed videos beyond the share, chosen by the dice", async () => {
    const answer = await askWithPlaced(["LibertyCity", "BohanBridge", "RomansCabs1", "CluckinBell"], 12);

    assert.deepEqual(answer, { add: [], drop: ["LibertyCity"] });
  });

  it("adds only as many as the share still lacks", async () => {
    const answer = await askWithPlaced(["LibertyCity", "BohanBridge"], 12);

    assert.deepEqual(answer, { add: ["RomansCabs1"], drop: [] });
  });

  it("adds a video for the place a dropped video leaves", async () => {
    const answer = await askWithPlaced(["AlgonquinSt"], 4);

    assert.deepEqual(answer, { add: ["LibertyCity"], drop: ["AlgonquinSt"] });
  });

  it("adds the share of the page's tiles the settings ask for", async () => {
    const { add } = await ask({ tiles: 12, placedVideoIds: [], shownVideoIds: [] }, { replacementRatio: 0.5 });

    assert.equal(add.length, 6);
  });

  it("adds no video the page already shows", async () => {
    const question = { tiles: 24, placedVideoIds: [], shownVideoIds: ["LibertyCity", "BohanBridge"] };

    const { add } = await ask(question, { replacementRatio: 1 });

    assert.deepEqual(add.sort(), ["BurgerShot1", "CluckinBell", "ComradesBar", "RomansCabs1"]);
  });
});
