import { readFileSync } from "node:fs";
import { readFixture } from "./page.js";

const list = readFixture("watch-list");
const [listTile] = /<yt-lockup-view-model.*?<\/yt-lockup-view-model>/s.exec(list);
const listItem = readFileSync(new URL("../fixtures/watch-tile-data.json", import.meta.url), "utf8");
const listItemVideoId = JSON.parse(listItem).lockupViewModel.contentId;

export const listBesideVideo = `
  <div id="related">
    <ytd-watch-next-secondary-results-renderer><div id="items">${list}</div></ytd-watch-next-secondary-results-renderer>
  </div>
`;

export const watchPage = `
  <ytd-watch-metadata>
    <ytd-menu-renderer><div id="top-level-buttons-computed"></div></ytd-menu-renderer>
  </ytd-watch-metadata>
`;

export const youtubeButtons = [
  { segmentedLikeDislikeButtonViewModel: { likeCountEntity: { key: "likes" } } },
  {
    buttonViewModel: {
      iconName: "SHARE",
      onTap: { innertubeCommand: { shareEntityServiceEndpoint: { serializedShareEntity: "share" } } },
      accessibilityText: "Share",
      style: "BUTTON_VIEW_MODEL_STYLE_MONO",
      type: "BUTTON_VIEW_MODEL_TYPE_TONAL",
      buttonSize: "BUTTON_VIEW_MODEL_SIZE_DEFAULT",
      state: "BUTTON_VIEW_MODEL_STATE_ACTIVE",
      accessibilityId: "id.video.share.button",
      tooltip: "Share",
    },
  },
];

export function findListTiles(page) {
  return Array.from(page.document.querySelectorAll("ytd-item-section-renderer yt-lockup-view-model"));
}

export function readListVideoIds(page) {
  const { contents } = page.document.querySelector("ytd-item-section-renderer").data;
  return contents.map((item) => item.lockupViewModel?.contentId ?? Object.keys(item)[0]);
}

export function drawListLikeYouTube(page) {
  const section = page.document.querySelector("ytd-item-section-renderer");
  if (!section) return;
  const items = findListTiles(page).map((tile) => describeListItem(readListTileVideoId(tile)));
  section.data = { contents: [{ adSlotRenderer: {} }, ...items, { continuationItemRenderer: {} }] };
  section.splice = (path, index, count, item) => {
    path.split(".").reduce((holder, key) => holder[key], section).splice(index, count, item);
    const drawn = section.querySelector(":scope > #contents").children[index];
    drawn.replaceWith(drawListTile(page, item.lockupViewModel.contentId));
  };
}

export function loadMoreLikeYouTube(page, ...videoIds) {
  const section = page.document.querySelector("ytd-item-section-renderer");
  section.data.contents.splice(-1, 0, ...videoIds.map(describeListItem));
  const tiles = videoIds.map((videoId) => drawListTile(page, videoId));
  section.querySelector("ytd-continuation-item-renderer").before(...tiles);
}

export function openVideoLikeYouTube(page, ...videoIds) {
  const section = page.document.querySelector("ytd-item-section-renderer");
  findListTiles(page).forEach((tile) => tile.remove());
  section.data = { contents: [{ adSlotRenderer: {} }, { continuationItemRenderer: {} }] };
  loadMoreLikeYouTube(page, ...videoIds);
}

export function drawMenuLikeYouTube(page) {
  const menu = page.document.querySelector("ytd-menu-renderer");
  const written = [];
  let data;
  Object.defineProperty(menu, "data", {
    get: () => data,
    set: (value) => {
      data = value;
      written.push(value);
      drawButtons(page.document, menu, value.topLevelButtons);
    },
  });
  menu.data = { topLevelButtons: structuredClone(youtubeButtons), trackingParams: "tracking" };
  return { menu, written };
}

function describeListItem(videoId) {
  return JSON.parse(listItem.replaceAll(listItemVideoId, videoId));
}

function readListTileVideoId(tile) {
  return new URL(tile.querySelector("a.ytLockupViewModelContentImage").href).searchParams.get("v");
}

function drawListTile(page, videoId) {
  const holder = page.document.createElement("div");
  holder.innerHTML = listTile.replaceAll(listItemVideoId, videoId);
  return holder.firstElementChild;
}

function drawButtons(document, menu, buttons) {
  menu.querySelector("#top-level-buttons-computed").replaceChildren(
    ...buttons.map((button) =>
      button.buttonViewModel
        ? drawButton(document, button.buttonViewModel)
        : document.createElement("segmented-like-dislike-button-view-model"),
    ),
  );
}

function drawButton(document, { accessibilityText, iconName, type }) {
  const host = document.createElement("yt-button-view-model");
  const button = host.appendChild(document.createElement("button"));
  button.setAttribute("aria-label", accessibilityText);
  button.setAttribute("drawn-type", type);
  let holder = button;
  for (const [tag, className] of [["div", "ytSpecButtonShapeNextIcon"], ["span", "ytIconWrapperHost"], ["span", "yt-icon-shape"], ["div", ""]]) {
    holder = holder.appendChild(document.createElement(tag));
    holder.className = className;
  }
  holder.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg")).setAttribute("drawn-icon", iconName);
  return host;
}
