import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { extensionDirectory, readManifest } from "../helpers/extension.js";
import { createFakeStorage } from "../helpers/fake-storage.js";
import { listShownViews, openPopupDocument } from "./helpers/popup.js";

describe("the manifest's popup", () => {
  it("shows who is logged in from the extension's storage when it runs", async () => {
    const user = { id: 1, nickname: "Niko Bellic", avatarUrl: null };
    globalThis.document = openPopupDocument();
    globalThis.chrome = { storage: { local: createFakeStorage({ session: { secret: "niko-secret", user } }) } };
    const popupPage = new URL(readManifest().action.default_popup, extensionDirectory);
    const script = globalThis.document.querySelector("script").getAttribute("src");

    await import(new URL(script, popupPage));
    await wait(0);

    assert.deepEqual(listShownViews(globalThis.document), ["profile"]);
    assert.equal(globalThis.document.getElementById("nickname").textContent, "Niko Bellic");
  });
});
