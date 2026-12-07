import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage } from "../helpers/fake-storage.js";
import { createLoader } from "../../src/worker/loader.js";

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

const quarterSettings = { replacementRatio: 0.25, mutedFriends: [] };
const halfSettings = { replacementRatio: 0.5, mutedFriends: [roman.id] };
const noSettings = { replacementRatio: 0, mutedFriends: [], avatarAlign: "left" };

const fromServer = {
  recommendations: { status: 200, listing: jacobsListing },
  settings: { status: 200, settings: halfSettings },
};
const askedOnce = [
  ["listRecommendations", "niko-secret"],
  ["readSettings", "niko-secret"],
];

function store(listing, { user = niko, fetchedAt = noon } = {}) {
  return { ...listing, userId: user.id, fetchedAt };
}

function start({
  stored = {},
  recommendations = { status: 0, listing: null },
  settings = { status: 0, settings: null },
} = {}) {
  const storage = createFakeStorage(stored);
  const asked = [];
  const server = {
    listRecommendations: async (secret) => (asked.push(["listRecommendations", secret]), recommendations),
    readSettings: async (secret) => (asked.push(["readSettings", secret]), settings),
  };
  return { ...createLoader({ storage, server, now: () => noon }), storage, asked };
}

describe("the loader", () => {
  it("answers an empty listing and a ratio of zero, and asks the server nothing, when nobody is logged in", async () => {
    const { loadRecommendations, loadSettings, asked } = start({
      stored: { listing: store(romansListing), settings: quarterSettings },
    });

    assert.deepEqual(await loadRecommendations(), nothing);
    assert.deepEqual(await loadSettings(), noSettings);
    assert.deepEqual(asked, []);
  });

  it("forgets a session the server no longer knows when asked for recommendations, and stores nothing", async () => {
    const old = store(romansListing, { fetchedAt: noon - TEN_MINUTES });
    const { loadRecommendations, loadSettings, storage } = start({
      stored: { session: nikoSession, listing: old, settings: quarterSettings },
      ...fromServer,
      recommendations: { status: 401, listing: null },
    });

    assert.deepEqual(await loadRecommendations(), nothing);
    assert.deepEqual(await loadSettings(), noSettings);
    assert.deepEqual(storage.stored, { listing: old, settings: quarterSettings });
  });

  it("forgets a session the server no longer knows when asked for settings, and stores nothing", async () => {
    const old = store(romansListing, { fetchedAt: noon - TEN_MINUTES });
    const { loadRecommendations, storage } = start({
      stored: { session: nikoSession, listing: old, settings: quarterSettings },
      ...fromServer,
      settings: { status: 401, settings: null },
    });

    assert.deepEqual(await loadRecommendations(), nothing);
    assert.deepEqual(storage.stored, { listing: old, settings: quarterSettings });
  });

  it("answers nothing when it cannot reach the server and has nothing stored", async () => {
    const { loadRecommendations, loadSettings, storage } = start({ stored: { session: nikoSession } });

    assert.deepEqual(await loadRecommendations(), nothing);
    assert.deepEqual(await loadSettings(), noSettings);
    assert.deepEqual(storage.stored, { session: nikoSession });
  });

  it("answers nothing from a listing stored without settings when it cannot reach the server", async () => {
    const { loadRecommendations } = start({ stored: { session: nikoSession, listing: store(romansListing) } });

    assert.deepEqual(await loadRecommendations(), nothing);
  });

  it("never answers from another user's listing, nor from the settings stored with it", async () => {
    const { loadRecommendations, loadSettings } = start({
      stored: { session: nikoSession, listing: store(romansListing, { user: roman }), settings: halfSettings },
    });

    assert.deepEqual(await loadRecommendations(), nothing);
    assert.deepEqual(await loadSettings(), noSettings);
  });

  it("keeps answering from the stored listing and settings when it cannot reach the server", async () => {
    const old = store(romansListing, { fetchedAt: noon - TEN_MINUTES });
    const { loadRecommendations, loadSettings, storage } = start({
      stored: { session: nikoSession, listing: old, settings: quarterSettings },
    });

    assert.deepEqual(await loadRecommendations(), old);
    assert.deepEqual(await loadSettings(), quarterSettings);
    assert.deepEqual(storage.stored, { session: nikoSession, listing: old, settings: quarterSettings });
  });

  it("answers from a listing stored less than ten minutes ago without asking the server", async () => {
    const fresh = store(romansListing, { fetchedAt: noon - TEN_MINUTES + 1 });
    const { loadRecommendations, loadSettings, asked } = start({
      stored: { session: nikoSession, listing: fresh, settings: quarterSettings },
      ...fromServer,
    });

    assert.deepEqual(await loadRecommendations(), fresh);
    assert.deepEqual(await loadSettings(), quarterSettings);
    assert.deepEqual(asked, []);
  });

  it("answers the settings stored since it last answered", async () => {
    const { loadSettings, storage } = start({
      stored: { session: nikoSession, listing: store(romansListing), settings: quarterSettings },
    });
    await loadSettings();

    await storage.set({ settings: halfSettings });

    assert.deepEqual(await loadSettings(), halfSettings);
  });

  it("asks the server once the stored listing is ten minutes old, and stores both answers at once", async () => {
    const { loadRecommendations, loadSettings, storage, asked } = start({
      stored: {
        session: nikoSession,
        listing: store(romansListing, { fetchedAt: noon - TEN_MINUTES }),
        settings: quarterSettings,
      },
      ...fromServer,
    });

    assert.deepEqual(await loadRecommendations(), store(jacobsListing));
    assert.deepEqual(await loadSettings(), halfSettings);
    assert.deepEqual(asked, askedOnce);
    assert.deepEqual(storage.writes, [{ listing: store(jacobsListing), settings: halfSettings }]);
  });

  it("asks the server when the stored listing belongs to another user", async () => {
    const { loadRecommendations, asked } = start({
      stored: { session: nikoSession, listing: store(romansListing, { user: roman }), settings: quarterSettings },
      ...fromServer,
    });

    assert.deepEqual(await loadRecommendations(), store(jacobsListing));
    assert.deepEqual(asked, askedOnce);
  });

  it("asks the server when no settings are stored", async () => {
    const { loadSettings, asked } = start({
      stored: { session: nikoSession, listing: store(romansListing) },
      ...fromServer,
    });

    assert.deepEqual(await loadSettings(), halfSettings);
    assert.deepEqual(asked, askedOnce);
  });

  it("asks the server once for questions that arrive together", async () => {
    const { loadRecommendations, loadSettings, asked } = start({ stored: { session: nikoSession }, ...fromServer });

    const answers = await Promise.all([loadRecommendations(), loadSettings(), loadRecommendations()]);

    assert.deepEqual(answers, [store(jacobsListing), halfSettings, store(jacobsListing)]);
    assert.deepEqual(asked, askedOnce);
  });
});
