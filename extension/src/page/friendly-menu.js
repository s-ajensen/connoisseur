const MENU_POPUP_SELECTOR = "ytd-popup-container";
const MENU_LIST_SELECTOR = "ytd-popup-container tp-yt-iron-dropdown yt-list-view-model";
const MENU_ROW_SELECTOR = "yt-list-item-view-model";
const MENU_ROW_TITLE_SELECTOR = ".ytListItemViewModelTitle";
const MENU_ROW_ICON_SELECTOR = ".yt-icon-shape";
const MENU_ROW_HOVERED_CLASS = "ytListItemViewModelHovered";
const MENU_BUTTON_SELECTOR = "yt-lockup-view-model .ytLockupMetadataViewModelMenuButton";
const FRIENDLY_ROW_ATTRIBUTE = "connoisseur-menu-row";
const FRIENDLY_HEADING_ATTRIBUTE = "connoisseur-menu-heading";
const FRIENDLY_HEADING = { label: "Friendly" };
const RECOMMEND_ROW = { label: "Recommend", press: toggleMenuVideo };
const UNRECOMMEND_ROW = { label: "Un-recommend", press: toggleMenuVideo };
const SKIP_ROW = { label: "Skip", press: skipMenuVideo };

function followMenuPress(watcher, event) {
  if (watcher.stopped || event.target.closest?.(MENU_POPUP_SELECTOR)) return;
  watcher.menuVideo = findMenuVideo(event.target);
  showFriendlyMenu(watcher);
}

function findMenuVideo(pressed) {
  const tile = pressed.closest?.(MENU_BUTTON_SELECTOR)?.closest("yt-lockup-view-model");
  const link = tile?.querySelector(SLOT_LINK_SELECTOR);
  const videoId = link ? findVideoId(link) : null;
  return videoId && { videoId, slot: tile.closest(SLOT_SELECTOR) };
}

function showFriendlyMenu(watcher) {
  const rows = chooseFriendlyRows(watcher);
  for (const list of watcher.document.querySelectorAll(MENU_LIST_SELECTOR)) keepRowsInList(watcher, list, rows);
}

function chooseFriendlyRows(watcher) {
  const { videoId, slot } = watcher.menuVideo ?? {};
  const recommended = watcher.ownVideos.get(videoId);
  if (typeof recommended !== "boolean") return [];
  const isPlaced = Boolean(watcher.placed.get(slot)?.data);
  return [FRIENDLY_HEADING, recommended ? UNRECOMMEND_ROW : RECOMMEND_ROW, ...(isPlaced ? [SKIP_ROW] : [])];
}

function toggleMenuVideo(watcher) {
  return toggleRecommended(watcher, watcher.menuVideo.videoId);
}

async function skipMenuVideo(watcher) {
  const { videoId, slot } = watcher.menuVideo;
  if (await sendChange(watcher, { markVideo: videoId, status: "skipped" })) removePlacedVideo(watcher, slot);
}

function keepRowsInList(watcher, list, rows) {
  const wanted = rows.map((row) => row.label).join("|");
  const shown = Array.from(list.querySelectorAll(`[${FRIENDLY_ROW_ATTRIBUTE}]`));
  const youtubeRow = findYouTubeRow(list);
  if ((shown[0]?.getAttribute(FRIENDLY_ROW_ATTRIBUTE) ?? "") === wanted || !youtubeRow) return;
  shown.forEach((row) => row.remove());
  list.append(...rows.map((row) => drawFriendlyRow(watcher, youtubeRow, wanted, row)));
  list.closest("tp-yt-iron-dropdown").dispatchEvent(new list.ownerDocument.defaultView.CustomEvent("iron-resize"));
}

function findYouTubeRow(list) {
  const title = list.querySelector(`${MENU_ROW_SELECTOR}:not([${FRIENDLY_ROW_ATTRIBUTE}]) ${MENU_ROW_TITLE_SELECTOR}`);
  return title?.closest(MENU_ROW_SELECTOR);
}

function drawFriendlyRow(watcher, youtubeRow, wanted, { label, press }) {
  const row = youtubeRow.cloneNode(true);
  row.setAttribute(FRIENDLY_ROW_ATTRIBUTE, wanted);
  row.toggleAttribute(FRIENDLY_HEADING_ATTRIBUTE, !press);
  row.querySelector(MENU_ROW_TITLE_SELECTOR).textContent = label;
  row.querySelector(MENU_ROW_ICON_SELECTOR)?.replaceChildren(...(press ? [] : [createFriendlyIcon(row.ownerDocument)]));
  showHover(row, false);
  if (press) letPress(watcher, row, press);
  return row;
}

function letPress(watcher, row, press) {
  row.addEventListener("click", () => press(watcher));
  row.addEventListener("pointerenter", () => showHover(row, true));
  row.addEventListener("pointerleave", () => showHover(row, false));
}

function showHover(row, hovered) {
  row.firstElementChild.classList.toggle(MENU_ROW_HOVERED_CLASS, hovered);
}

function removeFriendlyMenu(watcher) {
  watcher.menuVideo = null;
  showFriendlyMenu(watcher);
}
