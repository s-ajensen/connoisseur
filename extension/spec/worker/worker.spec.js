import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extensionDirectory, readManifest } from "../helpers/extension.js";

const bundledRecommendations = JSON.parse(readFileSync(new URL("recommendations.json", extensionDirectory), "utf8"));
const listeners = [];

function installFakeChrome() {
  globalThis.chrome = {
    runtime: {
      getURL: (path) => new URL(path, extensionDirectory).href,
      onMessage: { addListener: (listener) => listeners.push(listener) },
    },
  };
  globalThis.fetch = async (url) => ({ json: async () => JSON.parse(readFileSync(new URL(url), "utf8")) });
}

describe("the manifest's service worker", () => {
  before(async () => {
    installFakeChrome();
    await import(new URL(readManifest().background.service_worker, extensionDirectory));
  });

  it("answers the bundled recommenders of the asked videos", async () => {
    const [recommendedId] = Object.keys(bundledRecommendations);

    const response = await new Promise((resolve) => {
      listeners.forEach((listener) => listener({ videoIds: [recommendedId, "LibertyCity"] }, {}, resolve));
    });

    assert.deepEqual(response, { [recommendedId]: bundledRecommendations[recommendedId] });
  });
});
