import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage } from "../helpers/fake-storage.js";
import { createPicksListener } from "../../src/worker/picks-listener.js";

const now = Date.parse("2026-11-27T12:00:00Z");
const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: null };
const videoIds = ["LibertyCity", "BohanBridge", "RomansCabs1", "CluckinBell", "BurgerShot1", "ComradesBar"];

const listing = {
  friends: [roman],
  recommendations: videoIds.map((videoId) => ({ videoId, friendId: roman.id, recommendedAt: "2026-11-27T04:10:00Z", status: null })),
  ownVideoIds: [],
};

function ask(pickVideos, stored = {}) {
  const listener = createPicksListener({
    loadListing: async () => listing,
    storage: createFakeStorage(stored),
    now: () => now,
    random: () => 0,
  });
  return new Promise((resolve) => {
    if (!listener({ pickVideos }, {}, resolve)) resolve("not handled");
  });
}

describe("the picks listener", () => {
  it("leaves other messages to other listeners", () => {
    const listener = createPicksListener({ loadListing: async () => listing, storage: createFakeStorage(), now: () => now });

    assert.equal(listener({ videoIds: ["LibertyCity"] }, {}, () => {}), false);
    assert.equal(listener(null, {}, () => {}), false);
  });

  it("picks nothing once the page has its share of friends' videos", async () => {
    assert.deepEqual(await ask({ tiles: 12, filled: 3, shownVideoIds: [] }), []);
  });

  it("picks nothing when the share is set to zero", async () => {
    assert.deepEqual(await ask({ tiles: 12, filled: 0, shownVideoIds: [] }, { share: 0 }), []);
  });

  it("picks a quarter of the page's tiles when no share is set", async () => {
    assert.equal((await ask({ tiles: 12, filled: 0, shownVideoIds: [] })).length, 3);
  });

  it("picks only as many as the share still lacks", async () => {
    assert.equal((await ask({ tiles: 12, filled: 2, shownVideoIds: [] })).length, 1);
  });

  it("picks the share the user set", async () => {
    assert.equal((await ask({ tiles: 12, filled: 0, shownVideoIds: [] }, { share: 0.5 })).length, 6);
  });

  it("picks no video the page already shows", async () => {
    const picked = await ask({ tiles: 24, filled: 0, shownVideoIds: ["LibertyCity", "BohanBridge"] }, { share: 1 });

    assert.deepEqual(picked.sort(), ["BurgerShot1", "CluckinBell", "ComradesBar", "RomansCabs1"]);
  });
});
