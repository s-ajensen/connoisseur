export function createOwnVideosListener({ storage, server, loadRecommendations }) {
  return (message, sender, sendResponse) => {
    const answer = chooseAnswer(message);
    if (!answer) return false;
    answer().then(sendResponse);
    return true;
  };

  function chooseAnswer(message) {
    if (Array.isArray(message?.whichRecommended)) return () => findRecommended(message.whichRecommended);
    if (typeof message?.recommend === "string") return () => change(message.recommend, true);
    if (typeof message?.unrecommend === "string") return () => change(message.unrecommend, false);
    return null;
  }

  async function findRecommended(videoIds) {
    const { session } = await storage.get("session");
    if (!session) return null;
    const { ownVideoIds } = await loadRecommendations();
    return videoIds.filter((videoId) => ownVideoIds.includes(videoId));
  }

  async function change(videoId, recommended) {
    const { session } = await storage.get("session");
    if (!session) return false;
    const { status } = recommended
      ? await server.recommend(session.secret, [videoId])
      : await server.unrecommend(session.secret, videoId);
    if (status === 401) await storage.remove("session");
    if (status !== 204) return false;
    await keepInListing(videoId, recommended);
    return true;
  }

  async function keepInListing(videoId, recommended) {
    const { listing } = await storage.get("listing");
    if (!listing) return;
    const others = listing.ownVideoIds.filter((ownVideoId) => ownVideoId !== videoId);
    await storage.set({ listing: { ...listing, ownVideoIds: recommended ? [videoId, ...others] : others } });
  }
}
