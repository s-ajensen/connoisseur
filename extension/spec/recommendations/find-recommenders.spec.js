import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { findRecommenders } from "../../src/recommendations/find-recommenders.js";

const niko = { nickname: "Niko Bellic", avatarUrl: "https://avatars.example/niko.jpg" };
const roman = { nickname: "Cousin Roman", avatarUrl: "https://avatars.example/roman.jpg" };

describe("findRecommenders", () => {
  it("answers nothing when no videos are asked about", () => {
    assert.deepEqual(findRecommenders({ LibertyCity: [niko] }, []), {});
  });

  it("leaves out a video nobody recommended", () => {
    assert.deepEqual(findRecommenders({ LibertyCity: [niko] }, ["BohanBridge"]), {});
  });

  it("leaves out a video whose id names a built-in object property", () => {
    assert.deepEqual(findRecommenders({}, ["constructor", "__proto__", "toString"]), {});
  });

  it("leaves out a video listed with no friends", () => {
    assert.deepEqual(findRecommenders({ LibertyCity: [] }, ["LibertyCity"]), {});
  });

  it("answers the friends who recommended an asked video", () => {
    assert.deepEqual(findRecommenders({ LibertyCity: [niko, roman] }, ["LibertyCity"]), {
      LibertyCity: [niko, roman],
    });
  });

  it("answers only the asked videos that friends recommended", () => {
    const recommendations = { LibertyCity: [niko], BohanBridge: [roman], RomansCabs1: [niko, roman] };

    assert.deepEqual(findRecommenders(recommendations, ["RomansCabs1", "CluckinBell", "LibertyCity"]), {
      RomansCabs1: [niko, roman],
      LibertyCity: [niko],
    });
  });
});
