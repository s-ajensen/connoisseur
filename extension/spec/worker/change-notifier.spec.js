import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createChangeNotifier } from "../../src/worker/change-notifier.js";

const session = { secret: "niko-secret", user: { id: 1, nickname: "Niko Bellic", avatarUrl: null } };
const settings = { replacementRatio: 0.25, mutedFriends: [] };
const listing = { userId: 1, fetchedAt: 0, friends: [], recommendations: [], ownVideoIds: ["LibertyCity"] };

function start({ openTabs = [{ id: 4 }, { id: 9 }], deafTabIds = [] } = {}) {
  const sent = [];
  const tabs = {
    query: async () => openTabs,
    sendMessage: async (tabId, message) => {
      sent.push([tabId, message]);
      if (deafTabIds.includes(tabId)) throw new Error("Could not establish connection. Receiving end does not exist.");
    },
  };
  return { notify: createChangeNotifier({ tabs }), sent };
}

describe("the change notifier", () => {
  it("tells no tab about a change outside the local storage area", async () => {
    const { notify, sent } = start();

    await notify({ settings: { newValue: settings } }, "sync");

    assert.deepEqual(sent, []);
  });

  it("tells no tab when only the listing changed", async () => {
    const { notify, sent } = start();

    await notify({ listing: { newValue: listing } }, "local");

    assert.deepEqual(sent, []);
  });

  it("tells no tab when the session and the settings are written with the values they had", async () => {
    const { notify, sent } = start();
    const changes = {
      session: { oldValue: session, newValue: structuredClone(session) },
      settings: { oldValue: settings, newValue: structuredClone(settings) },
    };

    await notify(changes, "local");

    assert.deepEqual(sent, []);
  });

  it("tells every tab to ask again when somebody logs in", async () => {
    const { notify, sent } = start();

    await notify({ session: { newValue: session } }, "local");

    assert.deepEqual(sent, [
      [4, { askAgain: true }],
      [9, { askAgain: true }],
    ]);
  });

  it("tells every tab to ask again when the user signs out", async () => {
    const { notify, sent } = start();

    await notify({ session: { oldValue: session } }, "local");

    assert.deepEqual(sent.map(([tabId]) => tabId), [4, 9]);
  });

  it("tells every tab to ask again when a setting changes", async () => {
    const { notify, sent } = start();
    const muted = { ...settings, mutedFriends: [2184] };

    await notify({ settings: { oldValue: settings, newValue: muted } }, "local");

    assert.deepEqual(sent.map(([tabId]) => tabId), [4, 9]);
  });

  it("passes over a tab that has no id", async () => {
    const { notify, sent } = start({ openTabs: [{}, { id: 9 }] });

    await notify({ session: { newValue: session } }, "local");

    assert.deepEqual(sent.map(([tabId]) => tabId), [9]);
  });

  it("tells the other tabs when one tab cannot receive the message", async () => {
    const { notify, sent } = start({ deafTabIds: [4] });

    await notify({ session: { newValue: session } }, "local");

    assert.deepEqual(sent.map(([tabId]) => tabId), [4, 9]);
  });
});
