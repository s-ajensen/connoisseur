const PLACEMENT_SELECTORS = {
  tile: "a.ytLockupViewModelContentImage > yt-thumbnail-view-model",
  preview: "#video-preview a.ytdVideoPreviewMediaContainerLink",
};
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

function findPlacements(root) {
  return Object.entries(PLACEMENT_SELECTORS).flatMap(([place, selector]) => findPlacementsMatching(root, place, selector));
}

function findPlacementsMatching(root, place, selector) {
  return Array.from(root.querySelectorAll(selector), (element) => ({
    place,
    element,
    videoId: findVideoId(element.closest("a")),
  }));
}

function findVideoId(link) {
  const parameters = new URLSearchParams(link.search);
  if (!isSingleVideoLink(link, parameters)) return null;
  const videoId = parameters.get("v");
  return VIDEO_ID_PATTERN.test(videoId) ? videoId : null;
}

function isSingleVideoLink(link, parameters) {
  return link.origin === link.ownerDocument.location.origin && link.pathname === "/watch" && !parameters.has("list");
}
