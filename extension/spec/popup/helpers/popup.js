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
  const slider = document.getElementById("share");
  slider.value = percent;
  slider.dispatchEvent(new document.defaultView.Event("input"));
  await wait(0);
}

export async function releaseSlider(document) {
  document.getElementById("share").dispatchEvent(new document.defaultView.Event("change"));
  await wait(0);
}

export function listShownViews(document) {
  return ["email-form", "code-form", "profile"].filter((id) => !document.getElementById(id).hidden);
}

export function readMessage(document) {
  return document.getElementById("message").textContent;
}
