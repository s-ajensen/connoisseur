const SLOT_SELECTOR = 'ytd-browse[page-subtype="home"] ytd-rich-item-renderer[rendered-from-rich-grid]';
const SLOT_LINK_SELECTOR = "a.ytLockupViewModelContentImage";
const SETTLED_ATTRIBUTE = "connoisseur-settled";
const STOPPED_ATTRIBUTE = "connoisseur-stopped";

async function fillSlots(watcher) {
  const slots = findSlots(watcher.document);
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
    fillSlot(watcher, takeAtRandom(watcher, open), videoId);
  }
  unknownSlots.filter((slot) => !watcher.placed.has(slot.element)).forEach((slot) => showTile(slot.element));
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

async function fillSlot(watcher, { element }, videoId) {
  const template = readElementData(element);
  if (!template) return;
  hideTile(element);
  const loading = { videoId };
  watcher.placed.set(element, loading);
  const video = await fetchVideoDetails(watcher.document, watcher.fetch, videoId);
  if (watcher.placed.get(element) !== loading) return;
  const data = video && isHidden(element) && tryToBuildTileData(template, video);
  if (data) {
    watcher.placed.set(element, { videoId, data, original: template });
    writeElementData(element, data);
  } else {
    watcher.placed.delete(element);
    showTile(element);
  }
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

function keepPlacedVideos(watcher, changes) {
  const changed = new Set(changes.map((change) => change.target.closest?.(SLOT_SELECTOR)));
  for (const element of changed) {
    const placed = watcher.placed.get(element);
    if (!placed?.data) continue;
    if (readTileVideoId(readElementData(element)) !== placed.videoId) writeElementData(element, placed.data);
    else if (findSlotVideoId(element) === placed.videoId) showTile(element);
  }
}

function removePlacedVideo(watcher, element) {
  const placed = watcher.placed.get(element);
  if (!placed) return;
  watcher.placed.delete(element);
  if (placed.data) writeElementData(element, placed.original);
  showTile(element);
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
