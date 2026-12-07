const MOST_AVATARS_SHOWN = 3;
const RECOMMENDERS_TAG = "connoisseur-recommenders";
const drawnRecommenders = new WeakMap();

function showRecommenders({ place, element, videoId }, friends) {
  const shown = findShownRecommenders(element);
  if (isShowing(shown, videoId, friends)) return;
  shown?.remove();
  if (friends?.length > 0) element.append(createRecommenders(element.ownerDocument, place, videoId, friends));
}

function removeRecommenders(root) {
  root.querySelectorAll(RECOMMENDERS_TAG).forEach((shown) => shown.remove());
}

function findShownRecommenders(element) {
  return element.querySelector(`:scope > ${RECOMMENDERS_TAG}`);
}

function isShowing(shown, videoId, friends) {
  const drawn = drawnRecommenders.get(shown);
  if (drawn?.videoId !== videoId) return false;
  return friends === undefined || drawn.friends === JSON.stringify(friends);
}

function createRecommenders(document, place, videoId, friends) {
  const recommenders = document.createElement(RECOMMENDERS_TAG);
  recommenders.setAttribute("place", place);
  recommenders.append(createRow(document, friends));
  drawnRecommenders.set(recommenders, { videoId, friends: JSON.stringify(friends) });
  return recommenders;
}

function createRow(document, friends) {
  const row = createElement(document, "div", "row");
  row.append(...friends.slice(0, MOST_AVATARS_SHOWN).map((friend) => createFriend(document, friend)));
  const rest = friends.slice(MOST_AVATARS_SHOWN);
  if (rest.length > 0) row.append(createMore(document, rest));
  return row;
}

function createFriend(document, friend) {
  const avatar = createElement(document, "img", "avatar");
  avatar.alt = "";
  if (friend.avatarUrl) avatar.src = friend.avatarUrl;
  const element = createElement(document, "div", "friend");
  element.append(avatar, createLabel(document, friend.nickname));
  return element;
}

function createMore(document, rest) {
  const count = createElement(document, "span", "count");
  count.textContent = `+${rest.length}`;
  const element = createElement(document, "div", "more");
  element.append(count, createLabel(document, rest.map((friend) => friend.nickname).join(", ")));
  return element;
}

function createLabel(document, text) {
  const label = createElement(document, "span", "label");
  label.textContent = text;
  return label;
}

function createElement(document, tag, className) {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}
