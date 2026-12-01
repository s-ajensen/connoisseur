const WATCH_MENU_SELECTOR = "ytd-watch-metadata ytd-menu-renderer";
const RECOMMEND_BUTTON_ID = "connoisseur-recommend";
const RECOMMEND_LOOK = { label: "Recommend", iconName: "PERSON_ADD", type: "BUTTON_VIEW_MODEL_TYPE_TONAL" };
const UNRECOMMEND_LOOK = { label: "Un-recommend", iconName: "CHECK", type: "BUTTON_VIEW_MODEL_TYPE_FILLED" };

function showRecommendButton(watcher) {
  const menu = watcher.document.querySelector(WATCH_MENU_SELECTOR);
  const videoId = findWatchedVideoId(watcher.document);
  if (!menu || !videoId) return;
  if (!watcher.ownVideos.has(videoId)) return askWhetherRecommended(watcher, videoId);
  const recommended = watcher.ownVideos.get(videoId);
  if (recommended === undefined) return;
  keepButtonInMenu(menu, recommended);
  dressRecommendButton(watcher);
}

function findWatchedVideoId(document) {
  const { pathname, search } = document.location;
  const videoId = new URLSearchParams(search).get("v");
  return pathname === "/watch" && VIDEO_ID_PATTERN.test(videoId) ? videoId : null;
}

async function askWhetherRecommended(watcher, videoId) {
  watcher.ownVideos.set(videoId, undefined);
  try {
    watcher.ownVideos.set(videoId, await watcher.runtime.sendMessage({ isRecommended: videoId }));
    requestPass(watcher);
  } catch {
    if (isExtensionGone(watcher.runtime)) stopWatching(watcher);
  }
}

function keepButtonInMenu(menu, recommended) {
  const data = readElementData(menu);
  if (!Array.isArray(data?.topLevelButtons)) return;
  const shown = data.topLevelButtons.find(isRecommendButton);
  const wanted = recommended === null ? undefined : buildRecommendButton(data.topLevelButtons, recommended);
  if (shown?.buttonViewModel.accessibilityText === wanted?.buttonViewModel.accessibilityText) return;
  const others = data.topLevelButtons.filter((button) => !isRecommendButton(button));
  if (wanted) others.splice(findPlaceAfterLikes(others), 0, wanted);
  writeElementData(menu, { ...data, topLevelButtons: others });
}

function isRecommendButton(button) {
  return button.buttonViewModel?.targetId === RECOMMEND_BUTTON_ID;
}

function buildRecommendButton(buttons, recommended) {
  const { label, iconName, type } = recommended ? UNRECOMMEND_LOOK : RECOMMEND_LOOK;
  const { onTap, title, accessibilityId, ...shape } = buttons.find((button) => button.buttonViewModel)?.buttonViewModel ?? {};
  return {
    buttonViewModel: { ...shape, targetId: RECOMMEND_BUTTON_ID, iconName, type, accessibilityText: label, tooltip: label },
  };
}

function findPlaceAfterLikes(buttons) {
  return buttons.findIndex((button) => button.segmentedLikeDislikeButtonViewModel) + 1;
}

function dressRecommendButton(watcher) {
  const recommended = watcher.ownVideos.get(findWatchedVideoId(watcher.document));
  if (typeof recommended !== "boolean") return;
  const { label } = recommended ? UNRECOMMEND_LOOK : RECOMMEND_LOOK;
  const button = watcher.document.querySelector(`${WATCH_MENU_SELECTOR} button[aria-label="${label}"]`);
  if (!button) return;
  if (!recommended) showFriendlyIcon(button);
  if (watcher.pressable.has(button)) return;
  watcher.pressable.add(button);
  button.addEventListener("click", () => pressRecommendButton(watcher));
}

function showFriendlyIcon(button) {
  const holder = button.querySelector(".ytIconWrapperHost .yt-icon-shape > div");
  if (holder && !hasFriendlyIcon(holder)) holder.replaceChildren(createFriendlyIcon(button.ownerDocument));
}

async function pressRecommendButton(watcher) {
  const videoId = findWatchedVideoId(watcher.document);
  const recommended = watcher.ownVideos.get(videoId);
  if (typeof recommended !== "boolean") return;
  showOwnVideo(watcher, videoId, !recommended);
  const accepted = await sendOwnVideo(watcher, recommended ? { unrecommend: videoId } : { recommend: videoId });
  if (!accepted) showOwnVideo(watcher, videoId, recommended);
}

function showOwnVideo(watcher, videoId, recommended) {
  watcher.ownVideos.set(videoId, recommended);
  requestPass(watcher);
}

async function sendOwnVideo(watcher, message) {
  try {
    return await watcher.runtime.sendMessage(message);
  } catch {
    return false;
  }
}
