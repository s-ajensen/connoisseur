const SETTLED_ATTRIBUTE = "connoisseur-settled";
const STOPPED_ATTRIBUTE = "connoisseur-stopped";
const HOME_GRID = {
  selector: 'ytd-browse[page-subtype="home"] ytd-rich-item-renderer[rendered-from-rich-grid]',
  readItem: readHomeItem,
  writeItem: writeHomeItem,
};
const LIST_SELECTOR = "ytd-watch-next-secondary-results-renderer ytd-item-section-renderer";
const BESIDE_VIDEO = {
  selector: `${LIST_SELECTOR} yt-lockup-view-model`,
  readItem: readListItem,
  writeItem: writeListItem,
};
const PLACES = [HOME_GRID, BESIDE_VIDEO];

function fillSlots(watcher) {
  PLACES.forEach((place) => fillPlace(watcher, place));
}

async function fillPlace(watcher, place) {
  const slots = findSlots(watcher.document, place);
  const unknownSlots = slots.filter((slot) => !watcher.knownSlots.has(slot.element));
  if (unknownSlots.length === 0 || !knowsRecommenders(watcher, unknownSlots)) return;
  unknownSlots.forEach((slot) => watcher.knownSlots.add(slot.element));
  const open = unknownSlots.filter((slot) => isOpen(watcher, slot));
  const { add, drop } = await pickVideos(watcher, slots);
  for (const { element } of slots) {
    if (drop.includes(watcher.placed.get(element)?.videoId)) removePlacedVideo(watcher, element);
  }
  for (const videoId of add) {
    if (open.length === 0) break;
    fillSlot(watcher, place, takeAtRandom(watcher, open), videoId);
  }
  unknownSlots.filter((slot) => !watcher.placed.has(slot.element)).forEach((slot) => showTile(slot.element));
}

function findSlots(document, place) {
  return Array.from(document.querySelectorAll(place.selector), (element) => ({
    element,
    videoId: findTileVideoId(element),
  })).filter((slot) => slot.videoId !== null);
}

function knowsRecommenders(watcher, slots) {
  return slots.every((slot) => watcher.answers.has(slot.videoId));
}

function isOpen(watcher, slot) {
  return !watcher.placed.has(slot.element) && !(watcher.answers.get(slot.videoId)?.length > 0);
}

async function pickVideos(watcher, slots) {
  const placed = slots.map((slot) => watcher.placed.get(slot.element)).filter(Boolean);
  const shownVideoIds = new Set([...slots, ...placed].map(({ videoId }) => videoId));
  try {
    return await watcher.runtime.sendMessage({
      pickVideos: {
        tiles: slots.length,
        placedVideoIds: placed.map(({ videoId }) => videoId),
        shownVideoIds: [...shownVideoIds],
      },
    });
  } catch {
    return { add: [], drop: [] };
  }
}

function takeAtRandom(watcher, slots) {
  return slots.splice(Math.floor(watcher.random() * slots.length), 1)[0];
}

async function fillSlot(watcher, place, { element }, videoId) {
  const original = place.readItem(element);
  if (!original) return;
  hideTile(element);
  const loading = { videoId };
  watcher.placed.set(element, loading);
  const video = await fetchVideoDetails(watcher.document, watcher.fetch, videoId);
  if (watcher.placed.get(element) !== loading) return;
  watcher.placed.delete(element);
  const item = video && isHidden(element) && tryToBuildTileData(original, video);
  if (item) placeVideo(watcher, element, { place, videoId, item, original });
  else showTile(element);
}

function isHidden(element) {
  return element.ownerDocument.defaultView.getComputedStyle(element).visibility === "hidden";
}

function tryToBuildTileData(template, video) {
  try {
    return buildTileData(template, video);
  } catch {
    return null;
  }
}

function placeVideo(watcher, element, placed) {
  watcher.placed.set(writeSlot(watcher, placed.place, element, placed.item), placed);
}

function writeSlot(watcher, place, element, item) {
  const holder = place.writeItem(element, item);
  watcher.knownSlots.add(holder);
  if (findTileVideoId(holder) === readItemVideoId(item)) showTile(holder);
  return holder;
}

function keepPlacedVideos(watcher, changes) {
  for (const element of new Set(changes.map((change) => findSlotElement(change.target)))) {
    const placed = watcher.placed.get(element);
    if (!placed?.item) continue;
    if (findTileVideoId(element) === placed.videoId) showTile(element);
    else if (readItemVideoId(placed.place.readItem(element)) !== placed.videoId) placeVideo(watcher, element, placed);
  }
}

function findSlotElement(node) {
  return PLACES.map((place) => node.closest?.(place.selector)).find(Boolean);
}

function removePlacedVideo(watcher, element) {
  const placed = watcher.placed.get(element);
  if (!placed) return;
  watcher.placed.delete(element);
  showTile(element);
  if (placed.item) writeSlot(watcher, placed.place, element, placed.original);
}

function readHomeItem(element) {
  return readElementData(element)?.content;
}

function writeHomeItem(element, item) {
  writeElementData(element, { ...readElementData(element), content: item });
  return element;
}

function readListItem(element) {
  const { list, index } = findInList(element);
  return index < 0 ? null : readElementData(list, `data.contents.${index}`);
}

function writeListItem(element, item) {
  const { list, tiles, index } = findInList(element);
  if (index < 0) return element;
  replaceListItem(list, "data.contents", index, item);
  return tiles[index];
}

function findInList(element) {
  const list = element.closest(LIST_SELECTOR);
  const tiles = list?.querySelector(":scope > #contents").children ?? [];
  return { list, tiles, index: Array.from(tiles).indexOf(element) };
}

function hideTile(element) {
  element.removeAttribute(SETTLED_ATTRIBUTE);
}

function showTile(element) {
  element.setAttribute(SETTLED_ATTRIBUTE, "");
}

function showEveryTile(document) {
  document.documentElement.setAttribute(STOPPED_ATTRIBUTE, "");
}
