import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { extensionDirectory } from "../../helpers/extension.js";

export function openPopupDocument() {
  const html = readFileSync(new URL("popup/popup.html", extensionDirectory), "utf8");
  return new JSDOM(html).window.document;
}

export function createFakeServer(answers = {}) {
  const calls = [];
  const answer =
    (name) =>
    async (...given) => {
      calls.push([name, ...given]);
      return answers[name] ?? { status: 0 };
    };
  return {
    calls,
    requestCode: answer("requestCode"),
    logIn: answer("logIn"),
    logOut: answer("logOut"),
    readSettings: answer("readSettings"),
    saveSettings: answer("saveSettings"),
    listFriends: answer("listFriends"),
  };
}

export async function submit(document, formId, values = {}) {
  for (const [inputId, value] of Object.entries(values)) document.getElementById(inputId).value = value;
  const { Event } = document.defaultView;
  document.getElementById(formId).dispatchEvent(new Event("submit", { cancelable: true }));
  await wait(0);
}

export async function click(document, buttonId) {
  document.getElementById(buttonId).click();
  await wait(0);
}

export async function moveSlider(document, percent) {
  const slider = document.getElementById("replacement-ratio");
  slider.value = percent;
  slider.dispatchEvent(new document.defaultView.Event("input"));
  await wait(0);
}

export async function releaseSlider(document) {
  document.getElementById("replacement-ratio").dispatchEvent(new document.defaultView.Event("change"));
  await wait(0);
}

export async function focus(document, id) {
  document.getElementById(id).focus();
  await wait(0);
}

export async function searchFriends(document, text) {
  const search = document.getElementById("friend-search");
  search.value = text;
  search.dispatchEvent(new document.defaultView.Event("input"));
  await wait(0);
}

export async function focusMatch(document, nickname) {
  findMatch(document, nickname).focus();
  await wait(0);
}

export async function pickMatch(document, nickname) {
  const match = findMatch(document, nickname);
  match.focus();
  match.click();
  await wait(0);
}

export async function unmute(document, nickname) {
  const rows = [...document.getElementById("muted-friends").children];
  rows.find((row) => row.querySelector("span").textContent === nickname).querySelector("button").click();
  await wait(0);
}

function findMatch(document, nickname) {
  const matches = document.getElementById("friend-matches").querySelectorAll("button");
  return [...matches].find((match) => match.textContent === nickname);
}

export function readAvatarAlign(document) {
  return document.querySelector("[name=avatar-align]:checked")?.value ?? null;
}

export function readMatches(document) {
  const matches = document.getElementById("friend-matches");
  if (matches.hidden) return [];
  return [...matches.querySelectorAll("button")].map((match) => ({
    nickname: match.textContent,
    avatarUrl: match.querySelector("img").getAttribute("src"),
  }));
}

export function readMutedFriends(document) {
  return [...document.getElementById("muted-friends").children].map((row) => ({
    nickname: row.querySelector("span").textContent,
    avatarUrl: row.querySelector("img").getAttribute("src"),
    button: row.querySelector("button").textContent,
  }));
}

export function listShownViews(document) {
  return ["email-form", "code-form", "profile"].filter((id) => !document.getElementById(id).hidden);
}

export function readMessage(document) {
  return document.getElementById("message").textContent;
}
