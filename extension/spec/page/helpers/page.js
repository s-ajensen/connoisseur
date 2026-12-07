import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { extensionDirectory, readManifest } from "../../helpers/extension.js";

const fixtureDirectory = new URL("../fixtures/", import.meta.url);
const contentScripts = readManifest().content_scripts;
const pageWorld = contentScripts.find((entry) => entry.world === "MAIN");
const extensionWorld = contentScripts.find((entry) => entry.world !== "MAIN");

export const watcherScripts = [...pageWorld.js, ...extensionWorld.js.filter((script) => script !== "page/run.js")];
export const watcherStylesheets = extensionWorld.css;
export const youtubeContext = {
  client: { clientName: "WEB", clientVersion: "2.20261125.00.00", configInfo: { appInstallData: "CLibertyCity" } },
  user: { lockedSafetyMode: false },
  request: { useSsl: true },
};
export const youtubeConfig = { get: (name) => ({ INNERTUBE_CONTEXT: youtubeContext })[name] };

export function openPage(bodyHtml, { scripts = [], stylesheets = [], globals = {}, path = "/" } = {}) {
  const dom = new JSDOM(`<!doctype html><html><body>${bodyHtml}</body></html>`, {
    url: `https://www.youtube.com${path}`,
    runScripts: "outside-only",
  });
  Object.assign(dom.window, globals);
  for (const stylesheet of stylesheets) addStylesheet(dom, stylesheet);
  for (const script of scripts) runPageScript(dom, script);
  return dom.window;
}

export function readFixture(name) {
  return readFileSync(new URL(`${name}.html`, fixtureDirectory), "utf8");
}

function addStylesheet(dom, stylesheet) {
  const style = dom.window.document.createElement("style");
  style.textContent = readExtensionFile(stylesheet);
  dom.window.document.head.append(style);
}

function runPageScript(dom, script) {
  const url = new URL(script, extensionDirectory);
  const source = readExtensionFile(script);
  new vm.Script(source, { filename: fileURLToPath(url) }).runInContext(dom.getInternalVMContext());
}

function readExtensionFile(path) {
  return readFileSync(new URL(path, extensionDirectory), "utf8");
}
