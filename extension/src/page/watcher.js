const WATCHED_CHANGES = { subtree: true, childList: true, attributes: true, attributeFilter: ["href"] };

function watchPage({ document, runtime, schedule, fetch, random }) {
  const watcher = {
    document,
    runtime,
    schedule,
    fetch,
    random,
    knownSlots: new WeakSet(),
    placed: new WeakMap(),
    ownVideos: new Map(),
    markedSeen: new Set(),
    pressable: new WeakSet(),
    answers: new Map(),
    asked: new Set(),
    passWaiting: false,
    stopped: false,
  };
  watcher.observer = new document.defaultView.MutationObserver((changes) => followChanges(watcher, changes));
  watcher.observer.observe(document, WATCHED_CHANGES);
  document.addEventListener("click", (event) => followMenuPress(watcher, event), true);
  runtime.onMessage.addListener((message) => followWorker(watcher, message));
  askWhichAvatarAlign(watcher);
  requestPass(watcher);
}

function followChanges(watcher, changes) {
  keepPlacedVideos(watcher, changes);
  dressRecommendButton(watcher);
  showFriendlyMenu(watcher);
  requestPass(watcher);
}

function followWorker(watcher, message) {
  if (!message?.askAgain) return;
  watcher.knownSlots = new WeakSet();
  watcher.ownVideos.clear();
  watcher.answers.clear();
  watcher.asked.clear();
  askWhichAvatarAlign(watcher);
  requestPass(watcher);
}

async function askWhichAvatarAlign(watcher) {
  try {
    const avatarAlign = await watcher.runtime.sendMessage({ whichAvatarAlign: true });
    watcher.document.documentElement.setAttribute("connoisseur-avatar-align", avatarAlign);
  } catch {
    if (isExtensionGone(watcher.runtime)) stopWatching(watcher);
  }
}

function requestPass(watcher) {
  if (watcher.passWaiting || watcher.stopped) return;
  watcher.passWaiting = true;
  watcher.schedule(() => runPass(watcher));
}

function runPass(watcher) {
  watcher.passWaiting = false;
  if (isExtensionGone(watcher.runtime)) return stopWatching(watcher);
  const unasked = new Set();
  for (const placement of findPlacements(watcher.document)) {
    const { videoId } = placement;
    showRecommenders(placement, watcher.answers.get(videoId));
    if (needsAsking(watcher, videoId)) unasked.add(videoId);
  }
  showRecommendButton(watcher);
  showFriendlyMenu(watcher);
  markWatchedVideoSeen(watcher);
  forgetOwnChanges(watcher);
  if (unasked.size > 0) askAbout(watcher, [...unasked]);
  if (unasked.size > 0) askWhichRecommended(watcher, [...unasked]);
  fillSlots(watcher);
}

function forgetOwnChanges(watcher) {
  watcher.observer.takeRecords();
}

function needsAsking(watcher, videoId) {
  return videoId !== null && !watcher.asked.has(videoId);
}

async function askAbout(watcher, videoIds) {
  videoIds.forEach((videoId) => watcher.asked.add(videoId));
  try {
    const recommenders = await watcher.runtime.sendMessage({ videoIds });
    recordAnswers(watcher, videoIds, recommenders);
    requestPass(watcher);
  } catch {
    if (isExtensionGone(watcher.runtime)) stopWatching(watcher);
  }
}

function recordAnswers(watcher, videoIds, recommenders) {
  for (const videoId of videoIds) {
    watcher.answers.set(videoId, Object.hasOwn(recommenders, videoId) ? recommenders[videoId] : []);
  }
}

async function sendChange(watcher, message) {
  try {
    return await watcher.runtime.sendMessage(message);
  } catch {
    return false;
  }
}

function isExtensionGone(runtime) {
  return !runtime.id;
}

function stopWatching(watcher) {
  watcher.stopped = true;
  watcher.observer.disconnect();
  removeRecommenders(watcher.document);
  removeFriendlyMenu(watcher);
  showEveryTile(watcher.document);
}
