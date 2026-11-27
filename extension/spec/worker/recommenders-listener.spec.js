import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRecommendersListener } from "../../src/worker/recommenders-listener.js";

const niko = { nickname: "Niko Bellic", avatarUrl: "https://avatars.example/niko.jpg" };
const loadRecommendations = async () => ({ LibertyCity: [niko] });

function deliver(listener, message) {
  const responses = [];
  const handled = listener(message, {}, (response) => responses.push(response));
  return { handled, responses };
}

describe("createRecommendersListener", () => {
  it("leaves a message that is not an object to other listeners", () => {
    const listener = createRecommendersListener(loadRecommendations);

    assert.deepEqual(deliver(listener, null), { handled: false, responses: [] });
  });

  it("leaves a message without a list of video ids to other listeners", () => {
    const listener = createRecommendersListener(loadRecommendations);

    assert.deepEqual(deliver(listener, { videoIds: "LibertyCity" }), { handled: false, responses: [] });
  });

  it("answers the friends who recommended the asked videos", async () => {
    const listener = createRecommendersListener(loadRecommendations);

    const response = await new Promise((resolve) => {
      assert.equal(listener({ videoIds: ["LibertyCity", "BohanBridge"] }, {}, resolve), true);
    });

    assert.deepEqual(response, { LibertyCity: [niko] });
  });
});
