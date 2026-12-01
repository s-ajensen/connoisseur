async function askWhichRecommended(watcher, videoIds) {
  const unasked = videoIds.filter((videoId) => !watcher.ownVideos.has(videoId));
  if (unasked.length === 0) return;
  unasked.forEach((videoId) => watcher.ownVideos.set(videoId, undefined));
  try {
    const recommended = await watcher.runtime.sendMessage({ whichRecommended: unasked });
    unasked.forEach((videoId) => watcher.ownVideos.set(videoId, recommended && recommended.includes(videoId)));
    requestPass(watcher);
  } catch {
    if (isExtensionGone(watcher.runtime)) stopWatching(watcher);
  }
}

async function toggleRecommended(watcher, videoId) {
  const recommended = watcher.ownVideos.get(videoId);
  if (typeof recommended !== "boolean") return;
  showOwnVideo(watcher, videoId, !recommended);
  const accepted = await sendChange(watcher, recommended ? { unrecommend: videoId } : { recommend: videoId });
  if (!accepted) showOwnVideo(watcher, videoId, recommended);
}

function showOwnVideo(watcher, videoId, recommended) {
  watcher.ownVideos.set(videoId, recommended);
  requestPass(watcher);
}
