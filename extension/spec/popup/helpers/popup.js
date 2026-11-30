import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { extensionDirectory } from "../../helpers/extension.js";

export function openPopupDocument() {
  const html = readFileSync(new URL("popup/popup.html", extensionDirectory), "utf8");
  return new JSDOM(html).window.document;
}

export function createFakeStorage(stored = {}) {
  return {
    stored,
    get: async (keys) => Object.fromEntries(Object.entries(stored).filter(([key]) => [keys].flat().includes(key))),
    set: async (items) => void Object.assign(stored, items),
    remove: async (key) => void delete stored[key],
  };
}

export function createFakeServer(answers = {}) {
  const calls = [];
  const answer =
    (name) =>
    async (...given) => {
      calls.push([name, ...given]);
      return answers[name] ?? { status: 0 };
    };
  return { calls, requestCode: answer("requestCode"), logIn: answer("logIn"), logOut: answer("logOut") };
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

export function listShownViews(document) {
  return ["email-form", "code-form", "profile"].filter((id) => !document.getElementById(id).hidden);
}

export function readMessage(document) {
  return document.getElementById("message").textContent;
}
