import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage } from "../helpers/fake-storage.js";
import { createVideoStatusListener } from "../../src/worker/video-status-listener.js";

const session = { secret: "niko-secret", user: { id: 1, nickname: "Niko Bellic", avatarUrl: null } };
const listing = {
  userId: 1,
  fetchedAt: 0,
  friends: [],
  ownVideoIds: [],
  recommendations: [
    { videoId: "LibertyCity", friendId: 2184, recommendedAt: "2026-11-27T04:10:00Z", status: null },
    { videoId: "LibertyCity", friendId: 17, recommendedAt: "2026-11-27T12:00:00Z", status: null },
    { videoId: "BohanBridge", friendId: 2184, recommendedAt: "2026-11-27T19:30:00Z", status: null },
  ],
};

function start({ stored = { session, listing }, status = 204 } = {}) {
  const storage = createFakeStorage(structuredClone(stored));
  const calls = [];
  const server = { markVideo: async (...given) => (calls.push(given), { status }) };
  const loadRecommendations = async () => storage.stored.listing;
  const listener = createVideoStatusListener({ storage, server, loadRecommendations });
  const ask = (message) =>
    new Promise((resolve) => {
      if (!listener(message, {}, resolve)) resolve("not handled");
    });
  return { ask, storage, calls };
}

function readStatuses(storage) {
  return storage.stored.listing.recommendations.map((recommendation) => recommendation.status);
}

describe("the video status listener", () => {
  it("leaves other messages to other listeners", async () => {
    const { ask } = start();

    assert.equal(await ask({ recommend: "LibertyCity" }), "not handled");
    assert.equal(await ask(null), "not handled");
  });

  it("marks nothing when nobody is logged in", async () => {
    const { ask, calls } = start({ stored: {} });

    assert.equal(await ask({ markVideo: "LibertyCity", status: "skipped" }), false);
    assert.deepEqual(calls, []);
  });

  it("tells the server nothing about a video no friend recommended", async () => {
    const { ask, calls } = start();

    assert.equal(await ask({ markVideo: "RomansCabs1", status: "seen" }), false);
    assert.deepEqual(calls, []);
  });

  it("tells the server nothing about a video that already has the status", async () => {
    const { ask, calls } = start();
    await ask({ markVideo: "LibertyCity", status: "seen" });

    assert.equal(await ask({ markVideo: "LibertyCity", status: "seen" }), false);
    assert.equal(calls.length, 1);
  });

  it("answers false and keeps the listing when the server refuses", async () => {
    const { ask, storage } = start({ status: 404 });

    assert.equal(await ask({ markVideo: "LibertyCity", status: "skipped" }), false);
    assert.deepEqual(readStatuses(storage), [null, null, null]);
  });

  it("forgets the session when the server no longer knows it", async () => {
    const { ask, storage } = start({ status: 401 });

    assert.equal(await ask({ markVideo: "LibertyCity", status: "skipped" }), false);
    assert.equal("session" in storage.stored, false);
  });

  it("marks the video on the server, and on each friend's recommendation of it in the stored listing", async () => {
    const { ask, storage, calls } = start();

    assert.equal(await ask({ markVideo: "LibertyCity", status: "skipped" }), true);
    assert.deepEqual(calls, [["niko-secret", "LibertyCity", "skipped"]]);
    assert.deepEqual(readStatuses(storage), ["skipped", "skipped", null]);
  });

  it("marks a skipped video as seen when the later report says so", async () => {
    const { ask, storage, calls } = start();
    await ask({ markVideo: "LibertyCity", status: "skipped" });

    assert.equal(await ask({ markVideo: "LibertyCity", status: "seen" }), true);
    assert.deepEqual(calls.at(-1), ["niko-secret", "LibertyCity", "seen"]);
    assert.deepEqual(readStatuses(storage), ["seen", "seen", null]);
  });
});
