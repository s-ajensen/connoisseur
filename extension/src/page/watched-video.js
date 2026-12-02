function markWatchedVideoSeen(watcher) {
  const videoId = findWatchedVideoId(watcher.document);
  if (!videoId || watcher.markedSeen.has(videoId)) return;
  watcher.markedSeen.add(videoId);
  sendChange(watcher, { markVideo: videoId, status: "seen" });
}

function findWatchedVideoId(document) {
  const { pathname, search } = document.location;
  const videoId = new URLSearchParams(search).get("v");
  return pathname === "/watch" && VIDEO_ID_PATTERN.test(videoId) ? videoId : null;
}
