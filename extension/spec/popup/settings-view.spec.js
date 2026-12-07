import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { extensionDirectory } from "../helpers/extension.js";
import { createFakeStorage } from "../helpers/fake-storage.js";
import {
  click,
  createFakeServer,
  focus,
  focusMatch,
  listShownViews,
  moveSlider,
  openPopupDocument,
  pickMatch,
  readAvatarAlign,
  readMatches,
  readMessage,
  readMutedFriends,
  releaseSlider,
  searchFriends,
  unmute,
} from "./helpers/popup.js";

const { createSettingsView } = await import(new URL("popup/settings-view.js", extensionDirectory));

const niko = { id: 1, nickname: "Niko Bellic", avatarUrl: null };
const jacob = { id: 17, nickname: "Little Jacob", avatarUrl: null };
const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const brucie = { id: 3051, nickname: "Brucie Kibbutz", avatarUrl: null };
const packie = { id: 4410, nickname: "Packie McReary", avatarUrl: "https://avatars.example/packie.jpg" };
const friends = [jacob, roman, brucie, packie];
const session = { secret: "niko-secret", user: niko };
const settings = { replacementRatio: 0.6, mutedFriends: [17], avatarAlign: "right" };

function answerSettings(mutedFriends) {
  return { status: 200, settings: { ...settings, mutedFriends } };
}

function createSettings(given = {}) {
  const answers = { readSettings: { status: 200, settings }, listFriends: { status: 200, friends }, ...given };
  const popup = {
    document: openPopupDocument(),
    storage: createFakeStorage({ session }),
    server: createFakeServer(answers),
  };
  popup.document.getElementById("profile").hidden = false;
  return { ...popup, answers, load: createSettingsView(popup) };
}

async function loadSettings(given = {}) {
  const view = createSettings(given);
  await view.load();
  return view;
}

const CONTROLS = ["replacement-ratio", "avatar-align", "friend-search"];

function listDisabledControls(document) {
  return CONTROLS.filter((id) => document.getElementById(id).disabled);
}

describe("the settings view", () => {
  it("forgets the session and asks for an email address when the server no longer knows it on loading", async () => {
    const refusals = [
      { readSettings: { status: 401, settings: null } },
      { listFriends: { status: 401, friends: null } },
    ];
    for (const refusal of refusals) {
      const { document, storage } = await loadSettings(refusal);

      assert.deepEqual(listShownViews(document), ["email-form"]);
      assert.deepEqual(storage.stored, {});
    }
  });

  it("keeps its controls disabled and says so when it cannot load", async () => {
    const failures = [{ readSettings: { status: 502, settings: null } }, { listFriends: { status: 0, friends: null } }];
    for (const failure of failures) {
      const { document, storage } = await loadSettings(failure);

      assert.deepEqual(listDisabledControls(document), CONTROLS);
      assert.equal(readMessage(document), "Could not load your settings.");
      assert.deepEqual(storage.stored, { session });
    }
  });

  it("forgets the session and asks for an email address when the server no longer knows it on saving", async () => {
    const { document, storage } = await loadSettings({ saveSettings: { status: 401 } });

    await moveSlider(document, 40);
    await releaseSlider(document);

    assert.deepEqual(listShownViews(document), ["email-form"]);
    assert.deepEqual(storage.stored, { settings });
  });

  it("keeps a picked friend out of the muted friends and says so when it cannot save", async () => {
    const { document, storage } = await loadSettings({ saveSettings: { status: 502 } });
    await focus(document, "friend-search");

    await pickMatch(document, "Roman Bellic");

    assert.deepEqual(readMutedFriends(document).map((friend) => friend.nickname), ["Little Jacob"]);
    assert.equal(readMessage(document), "Could not save. Try again.");
    assert.deepEqual(storage.stored.settings, settings);
  });

  it("puts the slider back to the stored ratio and says so when it cannot save", async () => {
    const { document, storage } = await loadSettings({ saveSettings: { status: 502 } });

    await moveSlider(document, 40);
    await releaseSlider(document);

    assert.equal(document.getElementById("replacement-ratio").value, "60");
    assert.equal(document.getElementById("replacement-ratio-shown").textContent, "60%");
    assert.equal(readMessage(document), "Could not save. Try again.");
    assert.deepEqual(storage.stored.settings, settings);
  });

  it("puts the side back to the stored one when it cannot save", async () => {
    const { document } = await loadSettings({ saveSettings: { status: 502 } });

    await click(document, "avatar-align-left");

    assert.equal(readAvatarAlign(document), "right");
  });

  it("empties both lists and disables its controls at once on every load, asking for both together", async () => {
    const { document, server, answers, load } = await loadSettings();
    await focus(document, "friend-search");
    answers.readSettings = new Promise(() => {});

    load();
    assert.equal(document.getElementById("friend-matches").children.length, 0);
    assert.equal(document.getElementById("friend-matches").hidden, true);
    assert.deepEqual(readMutedFriends(document), []);
    assert.deepEqual(listDisabledControls(document), CONTROLS);

    await wait(0);
    assert.deepEqual(server.calls.slice(2), [
      ["readSettings", "niko-secret"],
      ["listFriends", "niko-secret"],
    ]);
  });

  it("shows the user's ratio and side, stores the settings and enables the controls", async () => {
    const { document, storage } = await loadSettings();

    assert.equal(document.getElementById("replacement-ratio").value, "60");
    assert.equal(document.getElementById("replacement-ratio-shown").textContent, "60%");
    assert.equal(readAvatarAlign(document), "right");
    assert.deepEqual(listDisabledControls(document), []);
    assert.deepEqual(storage.stored, { session, settings });
  });

  it("lists the muted friends in the server's order, each with an avatar and a button to unmute", async () => {
    const { document } = await loadSettings({ readSettings: answerSettings([4410, 52, 17]) });

    assert.deepEqual(readMutedFriends(document), [
      { nickname: "Little Jacob", avatarUrl: null, button: "Unmute" },
      { nickname: "Packie McReary", avatarUrl: packie.avatarUrl, button: "Unmute" },
    ]);
  });

  it("offers every friend who is not muted, as a button with an avatar, once the search field has focus", async () => {
    const { document } = await loadSettings();
    assert.deepEqual(readMatches(document), []);

    await focus(document, "friend-search");

    assert.deepEqual(readMatches(document), [
      { nickname: "Roman Bellic", avatarUrl: roman.avatarUrl },
      { nickname: "Brucie Kibbutz", avatarUrl: null },
      { nickname: "Packie McReary", avatarUrl: packie.avatarUrl },
    ]);
  });

  it("offers the friends who are not muted and whose nickname contains the typed text, ignoring case", async () => {
    const { document } = await loadSettings();

    await searchFriends(document, "LI");

    assert.deepEqual(readMatches(document), [{ nickname: "Roman Bellic", avatarUrl: roman.avatarUrl }]);
  });

  it("says that no friends were found, and offers nothing to pick, when no nickname contains the text", async () => {
    const { document } = await loadSettings();

    await searchFriends(document, "Dimitri");

    assert.equal(document.getElementById("friend-matches").hidden, false);
    assert.equal(document.getElementById("friend-matches").textContent, "No friends found");
    assert.deepEqual(readMatches(document), []);
  });

  it("keeps offering the matches while focus moves between the search field and a match", async () => {
    const { document } = await loadSettings();
    await focus(document, "friend-search");

    await focusMatch(document, "Roman Bellic");
    await focus(document, "friend-search");

    assert.equal(readMatches(document).length, 3);
  });

  it("stops offering the matches when focus moves to something else", async () => {
    const { document } = await loadSettings();
    await focus(document, "friend-search");

    await focus(document, "replacement-ratio");

    assert.deepEqual(readMatches(document), []);
  });

  it("mutes a picked friend on the server and in the stored settings, and clears the search", async () => {
    const { document, storage, server } = await loadSettings({
      readSettings: answerSettings([52, 17]),
      saveSettings: { status: 204 },
    });
    await searchFriends(document, "rom");

    await pickMatch(document, "Roman Bellic");

    assert.deepEqual(server.calls.at(-1), ["saveSettings", "niko-secret", { mutedFriends: [52, 17, 2184] }]);
    assert.deepEqual(storage.stored.settings, { ...settings, mutedFriends: [52, 17, 2184] });
    assert.deepEqual(readMutedFriends(document).map((friend) => friend.nickname), ["Little Jacob", "Roman Bellic"]);
    assert.equal(document.getElementById("friend-search").value, "");
    assert.deepEqual(readMatches(document), []);
  });

  it("stops offering a friend once they are muted, when the search field has focus again by then", async () => {
    let confirmSave;
    const saveSettings = new Promise((resolve) => (confirmSave = resolve));
    const { document } = await loadSettings({ saveSettings });
    await focus(document, "friend-search");
    await pickMatch(document, "Roman Bellic");
    await focus(document, "friend-search");

    confirmSave({ status: 204 });
    await wait(0);

    assert.deepEqual(readMatches(document).map((friend) => friend.nickname), ["Brucie Kibbutz", "Packie McReary"]);
  });

  it("unmutes a friend on the server and in the stored settings", async () => {
    const { document, storage, server } = await loadSettings({
      readSettings: answerSettings([52, 17, 2184]),
      saveSettings: { status: 204 },
    });

    await unmute(document, "Little Jacob");

    assert.deepEqual(server.calls.at(-1), ["saveSettings", "niko-secret", { mutedFriends: [52, 2184] }]);
    assert.deepEqual(storage.stored.settings, { ...settings, mutedFriends: [52, 2184] });
    assert.deepEqual(readMutedFriends(document).map((friend) => friend.nickname), ["Roman Bellic"]);
  });

  it("shows the percentage while the slider moves, and saves nothing", async () => {
    const { document, storage, server } = await loadSettings();

    await moveSlider(document, 40);

    assert.equal(document.getElementById("replacement-ratio-shown").textContent, "40%");
    assert.equal(server.calls.length, 2);
    assert.deepEqual(storage.stored.settings, settings);
  });

  it("saves the ratio on the server and in the stored settings when the slider is released", async () => {
    const { document, storage, server } = await loadSettings({ saveSettings: { status: 204 } });

    await moveSlider(document, 40);
    await releaseSlider(document);

    assert.deepEqual(server.calls.at(-1), ["saveSettings", "niko-secret", { replacementRatio: 0.4 }]);
    assert.deepEqual(storage.stored.settings, { ...settings, replacementRatio: 0.4 });
  });

  it("saves the side on the server and in the stored settings when the other side is picked", async () => {
    const { document, storage, server } = await loadSettings({ saveSettings: { status: 204 } });

    await click(document, "avatar-align-left");

    assert.deepEqual(server.calls.at(-1), ["saveSettings", "niko-secret", { avatarAlign: "left" }]);
    assert.deepEqual(storage.stored.settings, { ...settings, avatarAlign: "left" });
  });

  it("stops saying it could not save once a later release is saved", async () => {
    const failing = { status: 502 };
    const { document } = await loadSettings({ saveSettings: failing });
    await moveSlider(document, 40);
    await releaseSlider(document);

    failing.status = 204;
    await moveSlider(document, 40);
    await releaseSlider(document);

    assert.equal(readMessage(document), "");
  });
});
