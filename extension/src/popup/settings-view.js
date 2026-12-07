import { forgetSession, say } from "./views.js";

export function createSettingsView(popup) {
  const view = { ...popup, friends: [] };
  const { document } = view;
  const settings = document.getElementById("settings");
  const slider = document.getElementById("replacement-ratio");
  const sides = document.getElementById("avatar-align");
  const search = document.getElementById("friend-search");
  slider.addEventListener("input", () => showPercent(document));
  slider.addEventListener("change", () => saveRatio(view));
  sides.addEventListener("change", (event) => saveAvatarAlign(view, event));
  search.addEventListener("focus", () => showMatches(view));
  search.addEventListener("input", () => showMatches(view));
  settings.addEventListener("focusout", (event) => hideMatchesWhenFocusLeaves(document, event));
  return () => loadSettings(view);
}

async function loadSettings(view) {
  const { document, storage, server } = view;
  disableControls(document, true);
  hideMatches(document);
  document.getElementById("friend-matches").replaceChildren();
  document.getElementById("muted-friends").replaceChildren();
  const { session } = await storage.get("session");
  const [read, listed] = await Promise.all([server.readSettings(session.secret), server.listFriends(session.secret)]);
  if (read.status === 401 || listed.status === 401) return forgetSession(view);
  if (read.status !== 200 || listed.status !== 200) return say(document, "Could not load your settings.");
  view.friends = listed.friends;
  await storage.set({ settings: read.settings });
  drawSettings(view, read.settings);
  disableControls(document, false);
}

function saveRatio(view) {
  const replacementRatio = Number(view.document.getElementById("replacement-ratio").value) / 100;
  return saveChanges(view, () => ({ replacementRatio }));
}

function saveAvatarAlign(view, { target }) {
  return saveChanges(view, () => ({ avatarAlign: target.value }));
}

async function showMatches(view) {
  view.document.getElementById("friend-matches").hidden = false;
  const { settings } = await view.storage.get("settings");
  drawMatches(view, settings);
}

function hideMatchesWhenFocusLeaves(document, { relatedTarget }) {
  const kept = [document.getElementById("friend-search"), document.getElementById("friend-matches")];
  if (!kept.some((element) => element.contains(relatedTarget))) hideMatches(document);
}

function muteFriend(view, friend) {
  view.document.getElementById("friend-search").value = "";
  hideMatches(view.document);
  return saveChanges(view, ({ mutedFriends }) => ({ mutedFriends: [...mutedFriends, friend.id] }));
}

function unmuteFriend(view, friend) {
  return saveChanges(view, ({ mutedFriends }) => ({ mutedFriends: mutedFriends.filter((id) => id !== friend.id) }));
}

async function saveChanges(view, buildChanges) {
  const { document, storage, server } = view;
  const { session, settings } = await storage.get(["session", "settings"]);
  const changes = buildChanges(settings);
  const { status } = await server.saveSettings(session.secret, changes);
  if (status === 401) return forgetSession(view);
  if (status !== 204) {
    drawSettings(view, settings);
    return say(document, "Could not save. Try again.");
  }
  await storage.set({ settings: { ...settings, ...changes } });
  drawSettings(view, { ...settings, ...changes });
  say(document, "");
}

function disableControls(document, disabled) {
  document.getElementById("replacement-ratio").disabled = disabled;
  document.getElementById("avatar-align").disabled = disabled;
  document.getElementById("friend-search").disabled = disabled;
}

function drawSettings(view, settings) {
  showRatio(view.document, settings.replacementRatio);
  showAvatarAlign(view.document, settings.avatarAlign);
  drawMatches(view, settings);
  drawMutedFriends(view, settings);
}

function showRatio(document, replacementRatio) {
  document.getElementById("replacement-ratio").value = Math.round(replacementRatio * 100);
  showPercent(document);
}

function showPercent(document) {
  const percent = document.getElementById("replacement-ratio").value;
  document.getElementById("replacement-ratio-shown").textContent = `${percent}%`;
}

function showAvatarAlign(document, avatarAlign) {
  const options = document.getElementById("avatar-align").elements;
  for (const option of options) option.checked = option.value === avatarAlign;
}

function drawMatches(view, settings) {
  const { document, friends } = view;
  const text = document.getElementById("friend-search").value.toLowerCase();
  const matches = friends
    .filter((friend) => !settings.mutedFriends.includes(friend.id))
    .filter((friend) => friend.nickname.toLowerCase().includes(text));
  const rows = matches.length ? matches.map((friend) => buildMatchRow(view, friend)) : [buildEmptyRow(document)];
  document.getElementById("friend-matches").replaceChildren(...rows);
}

function buildMatchRow(view, friend) {
  const row = view.document.createElement("li");
  const match = view.document.createElement("button");
  match.type = "button";
  match.append(...buildFriendLabel(view.document, friend));
  match.addEventListener("click", () => muteFriend(view, friend));
  row.append(match);
  return row;
}

function buildEmptyRow(document) {
  const row = document.createElement("li");
  row.className = "caption";
  row.textContent = "No friends found";
  return row;
}

function drawMutedFriends(view, settings) {
  const muted = view.friends.filter((friend) => settings.mutedFriends.includes(friend.id));
  const rows = muted.map((friend) => buildMutedRow(view, friend));
  view.document.getElementById("muted-friends").replaceChildren(...rows);
}

function buildMutedRow(view, friend) {
  const row = view.document.createElement("li");
  const unmute = view.document.createElement("button");
  unmute.type = "button";
  unmute.className = "quiet";
  unmute.textContent = "Unmute";
  unmute.addEventListener("click", () => unmuteFriend(view, friend));
  row.append(...buildFriendLabel(view.document, friend), unmute);
  return row;
}

function buildFriendLabel(document, friend) {
  const avatar = document.createElement("img");
  avatar.alt = "";
  if (friend.avatarUrl) avatar.src = friend.avatarUrl;
  const nickname = document.createElement("span");
  nickname.textContent = friend.nickname;
  return [avatar, nickname];
}

function hideMatches(document) {
  document.getElementById("friend-matches").hidden = true;
}
