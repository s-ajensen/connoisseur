import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extensionDirectory } from "./helpers/extension.js";

const recommendations = JSON.parse(readFileSync(new URL("recommendations.json", extensionDirectory), "utf8"));
const entries = Object.entries(recommendations);

describe("the bundled recommendations", () => {
  it("are keyed by YouTube video ids", () => {
    assert.deepEqual(
      entries.filter(([videoId]) => !/^[A-Za-z0-9_-]{11}$/.test(videoId)),
      [],
    );
  });

  it("name each recommending friend with a nickname and an https avatar address", () => {
    const malformed = entries
      .flatMap(([, friends]) => friends)
      .filter((friend) => typeof friend.nickname !== "string" || friend.nickname === "" || !friend.avatarUrl?.startsWith("https://"));

    assert.deepEqual(malformed, []);
  });

  it("include videos recommended by each number of friends from one to six", () => {
    const counts = new Set(entries.map(([, friends]) => friends.length));

    assert.deepEqual([...counts].sort(), [1, 2, 3, 4, 5, 6]);
  });
});
