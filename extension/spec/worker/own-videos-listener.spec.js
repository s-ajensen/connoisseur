import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage } from "../helpers/fake-storage.js";
import { createOwnVideosListener } from "../../src/worker/own-videos-listener.js";

const session = { secret: "niko-secret", user: { id: 1, nickname: "Niko Bellic", avatarUrl: null } };
const listing = { userId: 1, fetchedAt: 0, friends: [], recommendations: [], ownVideoIds: ["LibertyCity"] };

function start({ stored = { session, listing }, status = 204 } = {}) {
  const storage = createFakeStorage(structuredClone(stored));
  const calls = [];
  const server = {
    recommend: async (...given) => (calls.push(["recommend", ...given]), { status }),
    unrecommend: async (...given) => (calls.push(["unrecommend", ...given]), { status }),
  };
  const loadRecommendations = async () => storage.stored.listing;
  const listener = createOwnVideosListener({ storage, server, loadRecommendations });
  const ask = (message) =>
    new Promise((resolve) => {
      if (!listener(message, {}, resolve)) resolve("not handled");
    });
  return { ask, storage, calls };
}

describe("the own videos listener", () => {
  it("leaves other messages to other listeners", async () => {
    const { ask } = start();

    assert.equal(await ask({ videoIds: ["LibertyCity"] }), "not handled");
    assert.equal(await ask(null), "not handled");
  });

  it("answers null about videos when nobody is logged in", async () => {
    const { ask } = start({ stored: {} });

    assert.equal(await ask({ whichRecommended: ["LibertyCity"] }), null);
  });

  it("changes nothing when nobody is logged in", async () => {
    const { ask, calls } = start({ stored: {} });

    assert.equal(await ask({ recommend: "BohanBridge" }), false);
    assert.deepEqual(calls, []);
  });

  it("answers false and keeps the listing when the server refuses", async () => {
    const { ask, storage } = start({ status: 502 });

    assert.equal(await ask({ recommend: "BohanBridge" }), false);
    assert.deepEqual(storage.stored.listing.ownVideoIds, ["LibertyCity"]);
  });

  it("forgets the session when the server no longer knows it", async () => {
    const { ask, storage } = start({ status: 401 });

    assert.equal(await ask({ unrecommend: "LibertyCity" }), false);
    assert.equal("session" in storage.stored, false);
  });

  it("answers which of the videos the logged-in user recommended", async () => {
    const { ask } = start();

    assert.deepEqual(await ask({ whichRecommended: ["BohanBridge", "LibertyCity"] }), ["LibertyCity"]);
    assert.deepEqual(await ask({ whichRecommended: ["BohanBridge"] }), []);
  });

  it("recommends a video on the server and in the stored listing", async () => {
    const { ask, storage, calls } = start();

    assert.equal(await ask({ recommend: "BohanBridge" }), true);
    assert.deepEqual(calls, [["recommend", "niko-secret", ["BohanBridge"]]]);
    assert.deepEqual(storage.stored.listing.ownVideoIds, ["BohanBridge", "LibertyCity"]);
    assert.deepEqual(await ask({ whichRecommended: ["BohanBridge"] }), ["BohanBridge"]);
  });

  it("un-recommends a video on the server and in the stored listing", async () => {
    const { ask, storage, calls } = start();

    assert.equal(await ask({ unrecommend: "LibertyCity" }), true);
    assert.deepEqual(calls, [["unrecommend", "niko-secret", "LibertyCity"]]);
    assert.deepEqual(storage.stored.listing.ownVideoIds, []);
  });
});
