import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extensionDirectory } from "../helpers/extension.js";
import { createFakeStorage } from "../helpers/fake-storage.js";
import {
  click,
  createFakeServer,
  listShownViews,
  openPopupDocument,
  readMessage,
  submit,
} from "./helpers/popup.js";

const { showPopup } = await import(new URL("popup/popup.js", extensionDirectory));

const niko = { id: 1, nickname: "Niko Bellic", avatarUrl: null };
const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const nikoEmail = "niko@liberty-city.example";

async function openPopup({ stored = {}, answers = {} } = {}) {
  const popup = {
    document: openPopupDocument(),
    storage: createFakeStorage(stored),
    server: createFakeServer(answers),
  };
  await showPopup(popup);
  return popup;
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

  it("logs in with the code and shows who is logged in", async () => {
    const session = { secret: "roman-secret", user: roman };
    const { document, storage, server } = await openPopup({
      stored: { pendingEmail: "roman@liberty-city.example" },
      answers: { logIn: { status: 201, session } },
    });

    await submit(document, "code-form", { code: "1234-5678" });

    assert.deepEqual(server.calls, [["logIn", "roman@liberty-city.example", "1234-5678"]]);
    assert.deepEqual(storage.stored, { session });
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

  it("shows a quarter as the share of friends' videos until the user sets one", async () => {
    const { document } = await openPopup({ stored: { session: { secret: "niko-secret", user: niko } } });

    assert.equal(document.getElementById("share").value, "25");
    assert.equal(document.getElementById("share-shown").textContent, "25%");
  });

  it("shows the share of friends' videos the user set earlier", async () => {
    const { document } = await openPopup({ stored: { session: { secret: "niko-secret", user: niko }, share: 0.6 } });

    assert.equal(document.getElementById("share").value, "60");
    assert.equal(document.getElementById("share-shown").textContent, "60%");
  });

  it("keeps the share of friends' videos the user sets", async () => {
    const { document, storage } = await openPopup({ stored: { session: { secret: "niko-secret", user: niko } } });

    document.getElementById("share").value = "40";
    document.getElementById("share").dispatchEvent(new document.defaultView.Event("input"));
    await new Promise((resolve) => setTimeout(resolve));

    assert.equal(storage.stored.share, 0.4);
    assert.equal(document.getElementById("share-shown").textContent, "40%");
  });

  it("signs out, forgets the session and asks for an email address", async () => {
    const { document, storage, server } = await openPopup({
      stored: { session: { secret: "niko-secret", user: niko } },
      answers: { logOut: { status: 204 } },
    });

    await click(document, "sign-out");

    assert.deepEqual(server.calls, [["logOut", "niko-secret"]]);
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
