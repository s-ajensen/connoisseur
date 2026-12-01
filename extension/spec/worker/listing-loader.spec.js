import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage } from "../helpers/fake-storage.js";
import { createListingLoader } from "../../src/worker/listing-loader.js";

const TEN_MINUTES = 10 * 60 * 1000;
const noon = Date.parse("2026-11-27T12:00:00Z");

const niko = { id: 1, nickname: "Niko Bellic", avatarUrl: null };
const roman = { id: 2184, nickname: "Roman Bellic", avatarUrl: "https://avatars.example/roman.jpg" };
const jacob = { id: 17, nickname: "Little Jacob", avatarUrl: null };
const nikoSession = { secret: "niko-secret", user: niko };

function list(videoId, friend) {
  return {
    friends: [friend],
    recommendations: [{ videoId, friendId: friend.id, recommendedAt: "2026-11-27T04:10:00Z", status: null }],
    ownVideoIds: [],
  };
}

const romansListing = list("LibertyCity", roman);
const jacobsListing = list("BohanBridge", jacob);
const nothing = { friends: [], recommendations: [], ownVideoIds: [] };

function store(listing, { user = niko, fetchedAt = noon } = {}) {
  return { ...listing, userId: user.id, fetchedAt };
}

function createLoader({ stored = {}, answer = { status: 0, listing: null }, now = noon } = {}) {
  const storage = createFakeStorage(stored);
  const asked = [];
  const server = {
    listRecommendations: async (secret) => {
      asked.push(secret);
      return answer;
    },
  };
  const load = createListingLoader({ storage, server, now: () => now });
  return { load, storage, asked };
}

describe("the listing loader", () => {
  it("answers an empty listing and asks the server nothing when nobody is logged in", async () => {
    const { load, asked } = createLoader({ stored: { listing: store(romansListing) } });

    assert.deepEqual(await load(), nothing);
    assert.deepEqual(asked, []);
  });

  it("forgets the session and answers nothing when the server no longer knows it", async () => {
    const { load, storage } = createLoader({
      stored: { session: nikoSession, listing: store(romansListing, { fetchedAt: noon - TEN_MINUTES }) },
      answer: { status: 401, listing: null },
    });

    assert.deepEqual(await load(), nothing);
    assert.equal("session" in storage.stored, false);
  });

  it("answers nothing when it cannot reach the server and has no listing stored", async () => {
    const { load, storage } = createLoader({ stored: { session: nikoSession } });

    assert.deepEqual(await load(), nothing);
    assert.deepEqual(storage.stored, { session: nikoSession });
  });

  it("keeps answering from the stored listing when it cannot reach the server", async () => {
    const old = store(romansListing, { fetchedAt: noon - TEN_MINUTES });
    const { load, storage } = createLoader({ stored: { session: nikoSession, listing: old } });

    assert.deepEqual(await load(), old);
    assert.deepEqual(storage.stored, { session: nikoSession, listing: old });
  });

  it("answers from a listing stored less than ten minutes ago without asking the server", async () => {
    const fresh = store(romansListing, { fetchedAt: noon - TEN_MINUTES + 1 });
    const { load, asked } = createLoader({
      stored: { session: nikoSession, listing: fresh },
      answer: { status: 200, listing: jacobsListing },
    });

    assert.deepEqual(await load(), fresh);
    assert.deepEqual(asked, []);
  });

  it("asks the server once the stored listing is ten minutes old, and stores the answer", async () => {
    const { load, storage, asked } = createLoader({
      stored: { session: nikoSession, listing: store(romansListing, { fetchedAt: noon - TEN_MINUTES }) },
      answer: { status: 200, listing: jacobsListing },
    });

    assert.deepEqual(await load(), store(jacobsListing));
    assert.deepEqual(asked, ["niko-secret"]);
    assert.deepEqual(storage.stored.listing, store(jacobsListing));
  });

  it("asks the server when the stored listing belongs to another user", async () => {
    const { load, asked } = createLoader({
      stored: { session: nikoSession, listing: store(romansListing, { user: roman }) },
      answer: { status: 200, listing: jacobsListing },
    });

    assert.deepEqual(await load(), store(jacobsListing));
    assert.deepEqual(asked, ["niko-secret"]);
  });

  it("never answers from another user's listing", async () => {
    const { load } = createLoader({
      stored: { session: nikoSession, listing: store(romansListing, { user: roman }) },
    });

    assert.deepEqual(await load(), nothing);
  });

  it("asks the server once for questions that arrive together", async () => {
    const { load, asked } = createLoader({
      stored: { session: nikoSession },
      answer: { status: 200, listing: romansListing },
    });

    const answers = await Promise.all([load(), load(), load()]);

    assert.deepEqual(answers, [store(romansListing), store(romansListing), store(romansListing)]);
    assert.deepEqual(asked, ["niko-secret"]);
  });
});
