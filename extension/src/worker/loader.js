const MAX_AGE_MS = 10 * 60 * 1000;
const EMPTY_LISTING = { friends: [], recommendations: [], ownVideoIds: [] };
const NO_SETTINGS = { replacementRatio: 0, mutedFriends: [], avatarAlign: "left" };

export function createLoader({ storage, server, now }) {
  let refreshing = null;

  return { loadRecommendations, loadSettings };

  async function loadRecommendations() {
    const stored = await load();
    return isUsable(stored) ? stored.listing : EMPTY_LISTING;
  }

  async function loadSettings() {
    const stored = await load();
    return isUsable(stored) ? stored.settings : NO_SETTINGS;
  }

  async function load() {
    const stored = await read();
    if (!isDue(stored)) return stored;
    await (refreshing ??= refresh(stored.session).finally(() => (refreshing = null)));
    return read();
  }

  function read() {
    return storage.get(["session", "listing", "settings"]);
  }

  function isDue(stored) {
    if (!stored.session) return false;
    return !isUsable(stored) || now() - stored.listing.fetchedAt >= MAX_AGE_MS;
  }

  async function refresh(session) {
    const answers = await Promise.all([
      server.listRecommendations(session.secret),
      server.readSettings(session.secret),
    ]);
    if (answers.some(({ status }) => status === 401)) await storage.remove("session");
    if (answers.some(({ status }) => status !== 200)) return;
    const [{ listing }, { settings }] = answers;
    await storage.set({ listing: { ...listing, userId: session.user.id, fetchedAt: now() }, settings });
  }
}

function isUsable({ session, listing, settings }) {
  return Boolean(session && listing && settings && listing.userId === session.user.id);
}
