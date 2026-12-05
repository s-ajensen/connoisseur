export function createVideoStatusListener({ storage, server, loadRecommendations }) {
  return (message, sender, sendResponse) => {
    if (typeof message?.markVideo !== "string") return false;
    mark(message.markVideo, message.status).then(sendResponse);
    return true;
  };

  async function mark(videoId, status) {
    const { session } = await storage.get("session");
    if (!session || !(await needsMarking(videoId, status))) return false;
    const answer = await server.markVideo(session.secret, videoId, status);
    if (answer.status === 401) await storage.remove("session");
    if (answer.status !== 204) return false;
    await keepInListing(videoId, status);
    return true;
  }

  async function needsMarking(videoId, status) {
    const { recommendations } = await loadRecommendations();
    return recommendations.some((recommendation) => recommendation.videoId === videoId && recommendation.status !== status);
  }

  async function keepInListing(videoId, status) {
    const { listing } = await storage.get("listing");
    if (!listing) return;
    const recommendations = listing.recommendations.map((recommendation) =>
      recommendation.videoId === videoId ? { ...recommendation, status } : recommendation,
    );
    await storage.set({ listing: { ...listing, recommendations } });
  }
}
