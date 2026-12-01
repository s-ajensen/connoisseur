import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage } from "../page/helpers/page.js";

function openTile() {
  const page = openPage("<ytd-rich-item-renderer></ytd-rich-item-renderer>", { scripts: ["page-world/element-data.js"] });
  return { page, tile: page.document.querySelector("ytd-rich-item-renderer") };
}

function ask(page, tile) {
  const answers = [];
  tile.addEventListener("connoisseur-element-data", (event) => answers.push(event.detail));
  tile.dispatchEvent(new page.CustomEvent("connoisseur-read-data", { bubbles: true }));
  return answers;
}

describe("the page's own element data", () => {
  it("answers null for an element YouTube gave no data", () => {
    const { page, tile } = openTile();

    assert.deepEqual(ask(page, tile), ["null"]);
  });

  it("answers an element's data as text, on the element that was asked", () => {
    const { page, tile } = openTile();
    tile.data = { content: { lockupViewModel: { contentId: "LibertyCity" } } };

    assert.deepEqual(ask(page, tile), [JSON.stringify(tile.data)]);
  });

  it("gives an element the data it is sent as text", () => {
    const { page, tile } = openTile();
    const data = { content: { lockupViewModel: { contentId: "BohanBridge" } } };

    tile.dispatchEvent(new page.CustomEvent("connoisseur-write-data", { bubbles: true, detail: JSON.stringify(data) }));

    assert.deepEqual(JSON.parse(JSON.stringify(tile.data)), data);
  });

  it("adds no names to the page's own scripts", () => {
    const before = Object.keys(openPage(""));
    const { page } = openTile();

    assert.deepEqual(Object.keys(page).filter((name) => !before.includes(name)), []);
  });
});
