import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { readManifest } from "../helpers/extension.js";
import { openPage, readFixture } from "./helpers/page.js";
import { createFakeRuntime } from "./helpers/fake-runtime.js";

const niko = { nickname: "Niko Bellic", avatarUrl: "https://avatars.example/niko.jpg" };

async function waitForRecommenders(page) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const shown = page.document.querySelector("connoisseur-recommenders");
    if (shown) return shown;
    await wait(20);
  }
  return null;
}

describe("the manifest's page scripts", () => {
  it("show friends' avatars on YouTube's tiles when run in the listed order", async () => {
    const [contentScripts] = readManifest().content_scripts;
    const runtime = createFakeRuntime({ Bg9LC73_SDo: [niko] });

    const page = openPage(readFixture("home-tile"), { scripts: contentScripts.js, globals: { chrome: { runtime } } });

    const shown = await waitForRecommenders(page);
    assert.equal(shown?.querySelector(".label").textContent, "Niko Bellic");
  });
});
