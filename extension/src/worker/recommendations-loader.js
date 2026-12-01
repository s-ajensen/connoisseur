import { groupRecommenders } from "../recommendations/group-recommenders.js";

const MAX_AGE_MS = 10 * 60 * 1000;

export function createRecommendationsLoader({ storage, server, now }) {
  let refreshing = null;

  return async function loadRecommendations() {
    let stored = await read();
    if (isDue(stored)) {
      await (refreshing ??= refresh(stored.session).finally(() => (refreshing = null)));
      stored = await read();
    }
    return isOwn(stored) ? groupRecommenders(stored.listing) : {};
  };

  function read() {
    return storage.get(["session", "listing"]);
  }

  function isDue(stored) {
    if (!stored.session) return false;
    return !isOwn(stored) || now() - stored.listing.fetchedAt >= MAX_AGE_MS;
  }

  async function refresh(session) {
    const { status, listing } = await server.listRecommendations(session.secret);
    if (status === 401) await storage.remove("session");
    if (status === 200) await storage.set({ listing: { ...listing, userId: session.user.id, fetchedAt: now() } });
  }
}

function isOwn({ session, listing }) {
  return Boolean(session && listing && listing.userId === session.user.id);
}
