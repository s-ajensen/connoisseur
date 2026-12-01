const SLOT_SELECTOR = 'ytd-browse[page-subtype="home"] ytd-rich-item-renderer[rendered-from-rich-grid]';
const SLOT_LINK_SELECTOR = "a.ytLockupViewModelContentImage";
const FILLED_ATTRIBUTE = "connoisseur-video";

async function fillSlots(watcher) {
  const slots = findSlots(watcher.document);
  if (slots.length === watcher.slotsAskedAbout || !knowsRecommenders(watcher, slots)) return;
  watcher.slotsAskedAbout = slots.length;
  const open = slots.filter((slot) => isOpen(watcher, slot));
  for (const videoId of await pickVideos(watcher, slots)) {
    if (open.length === 0) return;
    fillSlot(watcher, takeAtRandom(watcher, open), videoId);
  }
}

function knowsRecommenders(watcher, slots) {
  return slots.every((slot) => watcher.answers.has(slot.videoId));
}

function findSlots(document) {
  return Array.from(document.querySelectorAll(SLOT_SELECTOR), (element) => ({
    element,
    videoId: findSlotVideoId(element),
  })).filter((slot) => slot.videoId !== null);
}

function findSlotVideoId(element) {
  const link = element.querySelector(SLOT_LINK_SELECTOR);
  return link ? findVideoId(link) : null;
}

function isOpen(watcher, slot) {
  return !isFilled(slot) && !(watcher.answers.get(slot.videoId)?.length > 0);
}

function isFilled(slot) {
  return slot.element.hasAttribute(FILLED_ATTRIBUTE);
}

async function pickVideos(watcher, slots) {
  const pickVideos = {
    tiles: slots.length,
    filled: slots.filter(isFilled).length,
    shownVideoIds: slots.map((slot) => slot.videoId),
  };
  try {
    return await watcher.runtime.sendMessage({ pickVideos });
  } catch {
    return [];
  }
}

function takeAtRandom(watcher, slots) {
  return slots.splice(Math.floor(watcher.random() * slots.length), 1)[0];
}

async function fillSlot(watcher, { element }, videoId) {
  const template = readTileData(element);
  if (!template) return;
  element.setAttribute(FILLED_ATTRIBUTE, videoId);
  const video = await fetchVideoDetails(watcher.document, watcher.fetch, videoId);
  if (!video || !tryToShow(element, template, video)) element.removeAttribute(FILLED_ATTRIBUTE);
}

function tryToShow(element, template, video) {
  try {
    writeTileData(element, buildTileData(template, video));
    return true;
  } catch {
    return false;
  }
}

function readTileData(element) {
  let data = null;
  const receive = (event) => (data = JSON.parse(event.detail));
  element.addEventListener("connoisseur-tile-data", receive);
  element.dispatchEvent(new element.ownerDocument.defaultView.CustomEvent("connoisseur-read-tile", { bubbles: true }));
  element.removeEventListener("connoisseur-tile-data", receive);
  return data;
}

function writeTileData(element, data) {
  const { CustomEvent } = element.ownerDocument.defaultView;
  element.dispatchEvent(new CustomEvent("connoisseur-write-tile", { bubbles: true, detail: JSON.stringify(data) }));
}
