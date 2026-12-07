import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage, youtubeConfig, youtubeContext } from "../page/helpers/page.js";

function openTile(globals) {
  const page = openPage("<ytd-rich-item-renderer></ytd-rich-item-renderer>", {
    scripts: ["page-world/youtube-data.js"],
    globals,
  });
  return { page, tile: page.document.querySelector("ytd-rich-item-renderer") };
}

function ask(page, tile, path = "data") {
  const answers = [];
  tile.addEventListener("connoisseur-element-data", (event) => answers.push(event.detail));
  tile.dispatchEvent(new page.CustomEvent("connoisseur-read-data", { bubbles: true, detail: path }));
  return answers;
}

function askForContext(page) {
  const answers = [];
  page.document.addEventListener("connoisseur-context", (event) => answers.push(event.detail));
  page.document.dispatchEvent(new page.CustomEvent("connoisseur-read-context"));
  return answers;
}

describe("the page's own data", () => {
  it("answers null for an element YouTube gave no data", () => {
    const { page, tile } = openTile();

    assert.deepEqual(ask(page, tile), ["null"]);
  });

  it("answers null for a part of its data that an element lacks", () => {
    const { page, tile } = openTile();

    assert.deepEqual(ask(page, tile, "data.contents.5"), ["null"]);
  });

  it("answers null for a page YouTube gave no context", () => {
    const { page } = openTile();

    assert.deepEqual(askForContext(page), ["null"]);
  });

  it("answers an element's data as text, on the element that was asked", () => {
    const { page, tile } = openTile();
    tile.data = { content: { lockupViewModel: { contentId: "LibertyCity" } } };

    assert.deepEqual(ask(page, tile), [JSON.stringify(tile.data)]);
  });

  it("answers only the part of an element's data at the path it is asked for", () => {
    const { page, tile } = openTile();
    const item = { lockupViewModel: { contentId: "BohanBridge" } };
    tile.data = { contents: [{ lockupViewModel: { contentId: "LibertyCity" } }, item] };

    assert.deepEqual(ask(page, tile, "data.contents.1"), [JSON.stringify(item)]);
  });

  it("answers the context YouTube gave the page as text, on the document", () => {
    const { page } = openTile({ ytcfg: youtubeConfig });

    assert.deepEqual(askForContext(page), [JSON.stringify(youtubeContext)]);
  });

  it("gives an element the data it is sent as text", () => {
    const { page, tile } = openTile();
    const data = { content: { lockupViewModel: { contentId: "BohanBridge" } } };

    tile.dispatchEvent(new page.CustomEvent("connoisseur-write-data", { bubbles: true, detail: JSON.stringify(data) }));

    assert.deepEqual(JSON.parse(JSON.stringify(tile.data)), data);
  });

  it("replaces one item of an element's list with the item it is sent as text", () => {
    const { page, tile } = openTile();
    const spliced = [];
    tile.splice = (...given) => spliced.push(given);
    const item = { lockupViewModel: { contentId: "BohanBridge" } };
    const detail = JSON.stringify({ path: "data.contents", index: 2, item });

    tile.dispatchEvent(new page.CustomEvent("connoisseur-replace-item", { bubbles: true, detail }));

    assert.deepEqual(JSON.parse(JSON.stringify(spliced)), [["data.contents", 2, 1, item]]);
  });

  it("adds no names to the page's own scripts", () => {
    const before = Object.keys(openPage(""));
    const { page } = openTile();

    assert.deepEqual(Object.keys(page).filter((name) => !before.includes(name)), []);
  });
});
