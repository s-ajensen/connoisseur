import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createAvatarAlignListener } from "../../src/worker/avatar-align-listener.js";

function start(settings) {
  const listener = createAvatarAlignListener({ loadSettings: async () => settings });
  return (message) =>
    new Promise((resolve) => {
      if (!listener(message, {}, resolve)) resolve("not handled");
    });
}

describe("the avatar align listener", () => {
  it("leaves other messages to other listeners", async () => {
    const ask = start({ replacementRatio: 0.25, mutedFriends: [], avatarAlign: "right" });

    assert.equal(await ask({ whichRecommended: ["LibertyCity"] }), "not handled");
    assert.equal(await ask(null), "not handled");
  });

  it("answers left when the settings were stored before they held a side", async () => {
    const ask = start({ replacementRatio: 0.25, mutedFriends: [] });

    assert.equal(await ask({ whichAvatarAlign: true }), "left");
  });

  it("answers the side the settings hold", async () => {
    const ask = start({ replacementRatio: 0.25, mutedFriends: [], avatarAlign: "right" });

    assert.equal(await ask({ whichAvatarAlign: true }), "right");
  });
});
