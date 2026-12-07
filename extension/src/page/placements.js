const PLACEMENT_SELECTORS = {
  tile: "a.ytLockupViewModelContentImage > yt-thumbnail-view-model, ytd-thumbnail > a#thumbnail",
  preview: "#video-preview a.ytdVideoPreviewMediaContainerLink",
};
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

function findPlacements(root) {
  return Object.entries(PLACEMENT_SELECTORS).flatMap(([place, selector]) => findPlacementsMatching(root, place, selector));
}

function findTileVideoId(tile) {
  const thumbnail = tile.querySelector(PLACEMENT_SELECTORS.tile);
  return thumbnail ? findVideoId(thumbnail.closest("a")) : null;
}

function findPlacementsMatching(root, place, selector) {
  return Array.from(root.querySelectorAll(selector), (element) => ({
    place,
    element,
    videoId: findVideoId(element.closest("a")),
  }));
}

function findVideoId(link) {
  if (!isWatchLink(link)) return null;
  const videoId = new URLSearchParams(link.search).get("v");
  return VIDEO_ID_PATTERN.test(videoId) ? videoId : null;
}

function isWatchLink(link) {
  return link.origin === link.ownerDocument.location.origin && link.pathname === "/watch";
}
