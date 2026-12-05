import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extensionDirectory } from "../helpers/extension.js";
import { createFakeStorage } from "../helpers/fake-storage.js";
import {
  click,
  createFakeServer,
  listShownViews,
  moveSlider,
  openPopupDocument,
  readMessage,
  releaseSlider,
  submit,
} from "./helpers/popup.js";

const { showPopup } = await import(new URL("popup/popup.js", extensionDirectory));

const niko = { id: 1, nickname: "Niko Bellic", avatarUrl: null };
const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const nikoEmail = "niko@liberty-city.example";
const nikoSession = { secret: "niko-secret", user: niko };
const settings = { replacementRatio: 0.6, mutedFriends: [17] };

async function openPopup({ stored = {}, answers = {} } = {}) {
  const popup = {
    document: openPopupDocument(),
    storage: createFakeStorage(stored),
    server: createFakeServer(answers),
  };
  await showPopup(popup);
  return popup;
}

function openProfile(answers = {}) {
  return openPopup({
    stored: { session: nikoSession },
    answers: { readSettings: { status: 200, settings }, ...answers },
  });
}

describe("the popup", () => {
  it("asks for an email address when nobody is logged in", async () => {
    const { document } = await openPopup();

    assert.deepEqual(listShownViews(document), ["email-form"]);
    assert.equal(readMessage(document), "");
  });

  it("says so when Friendly does not know the address", async () => {
    const { document, storage } = await openPopup({ answers: { requestCode: { status: 404 } } });

    await submit(document, "email-form", { email: nikoEmail });

    assert.deepEqual(listShownViews(document), ["email-form"]);
    assert.equal(readMessage(document), "Friendly does not know that address.");
    assert.deepEqual(storage.stored, {});
  });

  it("says so when it cannot reach the server for a code", async () => {
    const { document } = await openPopup({ answers: { requestCode: { status: 0 } } });

    await submit(document, "email-form", { email: nikoEmail });

    assert.deepEqual(listShownViews(document), ["email-form"]);
    assert.equal(readMessage(document), "Could not send a code. Try again.");
  });

  it("says so when the code is wrong, and keeps asking for it", async () => {
    const { document, storage } = await openPopup({
      stored: { pendingEmail: nikoEmail },
      answers: { logIn: { status: 403, session: null } },
    });

    await submit(document, "code-form", { code: "12345678" });

    assert.deepEqual(listShownViews(document), ["code-form"]);
    assert.equal(readMessage(document), "That code is wrong or has expired.");
    assert.deepEqual(storage.stored, { pendingEmail: nikoEmail });
  });

  it("stays logged in when the server does not confirm the sign out", async () => {
    const session = { secret: "niko-secret", user: niko };
    const { document, storage } = await openPopup({ stored: { session }, answers: { logOut: { status: 502 } } });

    await click(document, "sign-out");

    assert.deepEqual(listShownViews(document), ["profile"]);
    assert.equal(readMessage(document), "Could not sign out. Try again.");
    assert.deepEqual(storage.stored, { session });
  });

  it("forgets the session and asks for an email address when the server no longer knows it on opening", async () => {
    const { document, storage } = await openProfile({ readSettings: { status: 401, settings: null } });

    assert.deepEqual(listShownViews(document), ["email-form"]);
    assert.deepEqual(storage.stored, {});
  });

  it("disables the slider and says so when it cannot load the settings", async () => {
    const { document, storage } = await openProfile({ readSettings: { status: 502, settings: null } });

    assert.deepEqual(listShownViews(document), ["profile"]);
    assert.equal(document.getElementById("share").disabled, true);
    assert.equal(readMessage(document), "Could not load your settings.");
    assert.deepEqual(storage.stored, { session: nikoSession });
  });

  it("forgets the session and asks for an email address when the server no longer knows it on saving", async () => {
    const { document, storage } = await openProfile({ saveSettings: { status: 401 } });

    await moveSlider(document, 40);
    await releaseSlider(document);

    assert.deepEqual(listShownViews(document), ["email-form"]);
    assert.deepEqual(storage.stored, { settings });
  });

  it("puts the slider back to the stored ratio and says so when it cannot save", async () => {
    const { document, storage } = await openProfile({ saveSettings: { status: 502 } });

    await moveSlider(document, 40);
    await releaseSlider(document);

    assert.equal(document.getElementById("share").value, "60");
    assert.equal(document.getElementById("share-shown").textContent, "60%");
    assert.equal(readMessage(document), "Could not save. Try again.");
    assert.deepEqual(storage.stored.settings, settings);
  });

  it("asks for the code once the server has sent one", async () => {
    const { document, server } = await openPopup({ answers: { requestCode: { status: 204 } } });

    await submit(document, "email-form", { email: nikoEmail });

    assert.deepEqual(server.calls, [["requestCode", nikoEmail]]);
    assert.deepEqual(listShownViews(document), ["code-form"]);
    assert.equal(document.getElementById("sent-to").textContent, nikoEmail);
  });

  it("still asks for the code when it is opened again before logging in", async () => {
    const { document } = await openPopup({ stored: { pendingEmail: nikoEmail } });

    assert.deepEqual(listShownViews(document), ["code-form"]);
    assert.equal(document.getElementById("sent-to").textContent, nikoEmail);
  });

  it("asks for an email address again when the user starts over", async () => {
    const { document, storage } = await openPopup({ stored: { pendingEmail: nikoEmail } });

    await click(document, "start-over");

    assert.deepEqual(listShownViews(document), ["email-form"]);
    assert.deepEqual(storage.stored, {});
  });

  it("logs in with the code, shows who is logged in and loads their settings", async () => {
    const session = { secret: "roman-secret", user: roman };
    const { document, storage, server } = await openPopup({
      stored: { pendingEmail: "roman@liberty-city.example" },
      answers: { logIn: { status: 201, session }, readSettings: { status: 200, settings } },
    });

    await submit(document, "code-form", { code: "1234-5678" });

    assert.deepEqual(server.calls, [
      ["logIn", "roman@liberty-city.example", "1234-5678"],
      ["readSettings", "roman-secret"],
    ]);
    assert.deepEqual(storage.stored, { session, settings });
    assert.deepEqual(listShownViews(document), ["profile"]);
    assert.equal(document.getElementById("nickname").textContent, "Roman Bellic");
    assert.equal(document.getElementById("avatar").src, roman.avatarUrl);
    assert.equal(document.getElementById("avatar").hidden, false);
  });

  it("shows who is logged in when it is opened again", async () => {
    const { document } = await openPopup({ stored: { session: { secret: "niko-secret", user: niko } } });

    assert.deepEqual(listShownViews(document), ["profile"]);
    assert.equal(document.getElementById("nickname").textContent, "Niko Bellic");
  });

  it("shows no picture for a user without an avatar", async () => {
    const { document } = await openPopup({ stored: { session: { secret: "niko-secret", user: niko } } });

    assert.equal(document.getElementById("avatar").hidden, true);
  });

  it("shows the share of friends' videos from the user's settings, and stores the settings", async () => {
    const { document, storage, server } = await openProfile();

    assert.deepEqual(server.calls, [["readSettings", "niko-secret"]]);
    assert.equal(document.getElementById("share").value, "60");
    assert.equal(document.getElementById("share").disabled, false);
    assert.equal(document.getElementById("share-shown").textContent, "60%");
    assert.deepEqual(storage.stored.settings, settings);
  });

  it("shows the percentage while the slider moves, and saves nothing", async () => {
    const { document, storage, server } = await openProfile();

    await moveSlider(document, 40);

    assert.equal(document.getElementById("share-shown").textContent, "40%");
    assert.deepEqual(server.calls, [["readSettings", "niko-secret"]]);
    assert.deepEqual(storage.stored.settings, settings);
  });

  it("saves the ratio on the server and in the stored settings when the slider is released", async () => {
    const { document, storage, server } = await openProfile({ saveSettings: { status: 204 } });

    await moveSlider(document, 40);
    await releaseSlider(document);

    assert.deepEqual(server.calls.at(-1), ["saveSettings", "niko-secret", { replacementRatio: 0.4 }]);
    assert.deepEqual(storage.stored.settings, { replacementRatio: 0.4, mutedFriends: [17] });
  });

  it("stops saying it could not save once a later release is saved", async () => {
    const answers = { readSettings: { status: 200, settings }, saveSettings: { status: 502 } };
    const { document } = await openPopup({ stored: { session: nikoSession }, answers });
    await moveSlider(document, 40);
    await releaseSlider(document);

    answers.saveSettings = { status: 204 };
    await moveSlider(document, 40);
    await releaseSlider(document);

    assert.equal(readMessage(document), "");
  });

  it("signs out, forgets the session and asks for an email address", async () => {
    const { document, storage, server } = await openPopup({
      stored: { session: { secret: "niko-secret", user: niko } },
      answers: { logOut: { status: 204 } },
    });

    await click(document, "sign-out");

    assert.deepEqual(server.calls.at(-1), ["logOut", "niko-secret"]);
    assert.deepEqual(storage.stored, {});
    assert.deepEqual(listShownViews(document), ["email-form"]);
  });

  it("forgets a session the server no longer knows", async () => {
    const { document, storage } = await openPopup({
      stored: { session: { secret: "niko-secret", user: niko } },
      answers: { logOut: { status: 401 } },
    });

    await click(document, "sign-out");

    assert.deepEqual(storage.stored, {});
    assert.deepEqual(listShownViews(document), ["email-form"]);
  });
});
