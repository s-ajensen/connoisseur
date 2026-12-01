import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extensionDirectory, readManifest } from "../helpers/extension.js";
import { createFakeStorage } from "../helpers/fake-storage.js";

const niko = { id: 1, nickname: "Niko Bellic", avatarUrl: null };
const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };

const listing = {
  userId: niko.id,
  fetchedAt: Date.now(),
  friends: [roman],
  recommendations: [{ videoId: "LibertyCity", friendId: roman.id, recommendedAt: "2026-11-27T04:10:00Z", status: null }],
  ownVideoIds: [],
};

describe("the manifest's service worker", () => {
  it("answers recommenders and picks videos from the listing in the extension's storage", async () => {
    const listeners = [];
    globalThis.chrome = {
      runtime: { onMessage: { addListener: (listener) => listeners.push(listener) } },
      storage: { local: createFakeStorage({ session: { secret: "niko-secret", user: niko }, listing }) },
    };
    await import(new URL(readManifest().background.service_worker, extensionDirectory));

    const response = await new Promise((resolve) => {
      listeners.forEach((listener) => listener({ videoIds: ["LibertyCity", "BohanBridge"] }, {}, resolve));
    });

    assert.deepEqual(response, { LibertyCity: [roman] });

    const picked = await new Promise((resolve) => {
      const pickVideos = { tiles: 4, filled: 0, shownVideoIds: [] };
      listeners.forEach((listener) => listener({ pickVideos }, {}, resolve));
    });

    assert.deepEqual(picked, ["LibertyCity"]);
  });
});
