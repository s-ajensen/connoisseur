const MAX_AGE_MS = 10 * 60 * 1000;
const EMPTY_LISTING = { friends: [], recommendations: [], ownVideoIds: [] };

export function createListingLoader({ storage, server, now }) {
  let refreshing = null;

  return async function loadListing() {
    let stored = await read();
    if (isDue(stored)) {
      await (refreshing ??= refresh(stored.session).finally(() => (refreshing = null)));
      stored = await read();
    }
    return isOwn(stored) ? stored.listing : EMPTY_LISTING;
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
