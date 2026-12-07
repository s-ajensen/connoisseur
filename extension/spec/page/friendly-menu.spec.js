import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  drawLikeYouTube,
  findTiles,
  firstTile,
  playlistTile,
  readTileVideoIds,
  secondTile,
  startOnHomePage,
  wrapInHomePage,
} from "./helpers/home-page.js";
import { drawTileMenuLikeYouTube, popupContainer } from "./helpers/tile-menu.js";
import { findListTiles, listBesideVideo, readListVideoIds } from "./helpers/watch-page.js";

function start(tiles, options) {
  return startOnHomePage(tiles + popupContainer, { ownVideoIds: [], ...options });
}

async function startWithFilledTile(options) {
  const started = await start(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"], ...options });
  drawLikeYouTube(findTiles(started.page)[0]);
  await started.schedule.settle();
  return started;
}

async function openMenu(page, tile) {
  tile.querySelector(".ytLockupMetadataViewModelMenuButton button").click();
  const list = drawTileMenuLikeYouTube(page);
  await new Promise((resolve) => setImmediate(resolve));
  return list;
}

function findRows(list) {
  return Array.from(list.querySelectorAll("yt-list-item-view-model"));
}

function listRows(list) {
  return findRows(list).map((row) => row.querySelector(".ytListItemViewModelTitle").textContent);
}

async function pressRow(list, title, schedule) {
  const row = findRows(list).find((candidate) => candidate.textContent.trim() === title);
  row.querySelector("button").click();
  await schedule.settle();
}

function listChanges(runtime) {
  return runtime.sentMessages.filter((message) => message.recommend || message.unrecommend || message.markVideo);
}

describe("the Friendly rows in a tile's menu", () => {
  it("adds nothing to a menu that no video tile opened", async () => {
    const { page } = await start(firstTile);

    const list = drawTileMenuLikeYouTube(page);
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(listRows(list), ["Add to queue", "Share"]);
  });

  it("adds nothing when nobody is logged in", async () => {
    const { page } = await start(firstTile, { ownVideoIds: null });

    assert.deepEqual(listRows(await openMenu(page, findTiles(page)[0])), ["Add to queue", "Share"]);
  });

  it("adds nothing to the menu of a tile that shows a playlist", async () => {
    const firstVideoTile = firstTile.replaceAll("Bg9LC73_SDo", "UuizNQUOFCI");
    const { page } = await start(playlistTile + firstVideoTile);

    assert.deepEqual(listRows(await openMenu(page, findTiles(page)[0])), ["Add to queue", "Share"]);
  });

  it("removes its rows when something other than a video tile opens the popup", async () => {
    const { page } = await start(firstTile);
    const list = await openMenu(page, findTiles(page)[0]);

    page.document.body.click();

    assert.deepEqual(listRows(list), ["Add to queue", "Share"]);
  });

  it("removes its rows when the extension is gone", async () => {
    const { page, runtime, schedule } = await start(firstTile);
    const list = await openMenu(page, findTiles(page)[0]);

    runtime.reloadExtension();
    page.document.body.insertAdjacentHTML("beforeend", "<span></span>");
    await schedule.settle();

    assert.deepEqual(listRows(list), ["Add to queue", "Share"]);
  });

  it("keeps offering Recommend when the change is refused", async () => {
    const { page, schedule } = await start(firstTile, { acceptChanges: false });
    const [tile] = findTiles(page);

    await pressRow(await openMenu(page, tile), "Recommend", schedule);

    assert.deepEqual(listRows(await openMenu(page, tile)), ["Add to queue", "Share", "Friendly", "Recommend"]);
  });

  it("leaves a filled tile as it is when the skip is refused", async () => {
    const { page, schedule } = await startWithFilledTile({ acceptChanges: false });

    await pressRow(await openMenu(page, findTiles(page)[0]), "Skip", schedule);

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "nPEbCUHV5HM"]);
  });

  it("adds a Friendly heading and Recommend below YouTube's rows", async () => {
    const { page } = await start(firstTile);

    const list = await openMenu(page, findTiles(page)[0]);
    const [queue, share, heading, recommend] = findRows(list);

    assert.deepEqual(listRows(list), ["Add to queue", "Share", "Friendly", "Recommend"]);
    assert.equal(heading.hasAttribute("connoisseur-menu-heading"), true);
    assert.notEqual(heading.querySelector("svg[connoisseur-icon]"), null);
    assert.equal(recommend.hasAttribute("connoisseur-menu-heading"), false);
    assert.equal(recommend.querySelector("svg"), null);
    assert.notEqual(queue.querySelector("svg"), null);
    assert.notEqual(share.querySelector("svg"), null);
  });

  it("gives the rows that can be pressed YouTube's hover look while the pointer is on them", async () => {
    const { page } = await start(firstTile);
    const [, , heading, recommend] = findRows(await openMenu(page, findTiles(page)[0]));
    const looksHovered = (row) => row.firstElementChild.classList.contains("ytListItemViewModelHovered");

    heading.dispatchEvent(new page.Event("pointerenter"));
    recommend.dispatchEvent(new page.Event("pointerenter"));
    assert.deepEqual([looksHovered(heading), looksHovered(recommend)], [false, true]);

    recommend.dispatchEvent(new page.Event("pointerleave"));
    assert.equal(looksHovered(recommend), false);
  });

  it("offers Un-recommend for a video the user recommended", async () => {
    const { page } = await start(firstTile, { ownVideoIds: ["Bg9LC73_SDo"] });

    assert.deepEqual(listRows(await openMenu(page, findTiles(page)[0])), ["Add to queue", "Share", "Friendly", "Un-recommend"]);
  });

  it("recommends the video when Recommend is pressed, and offers Un-recommend the next time", async () => {
    const { page, runtime, schedule } = await start(firstTile);
    const [tile] = findTiles(page);

    await pressRow(await openMenu(page, tile), "Recommend", schedule);

    assert.deepEqual(listChanges(runtime), [{ recommend: "Bg9LC73_SDo" }]);
    assert.deepEqual(listRows(await openMenu(page, tile)), ["Add to queue", "Share", "Friendly", "Un-recommend"]);
  });

  it("un-recommends the video when Un-recommend is pressed, and offers Recommend the next time", async () => {
    const { page, runtime, schedule } = await start(firstTile, { ownVideoIds: ["Bg9LC73_SDo"] });
    const [tile] = findTiles(page);

    await pressRow(await openMenu(page, tile), "Un-recommend", schedule);

    assert.deepEqual(listChanges(runtime), [{ unrecommend: "Bg9LC73_SDo" }]);
    assert.deepEqual(listRows(await openMenu(page, tile)), ["Add to queue", "Share", "Friendly", "Recommend"]);
  });

  it("shows the rows of the tile whose menu opens, when YouTube uses the same popup again", async () => {
    const { page } = await start(firstTile + secondTile, { ownVideoIds: ["Bg9LC73_SDo"] });
    const [first, second] = findTiles(page);

    await openMenu(page, first);

    assert.deepEqual(listRows(await openMenu(page, second)), ["Add to queue", "Share", "Friendly", "Recommend"]);
  });

  it("has the right rows in the moment a tile's menu button is pressed, having asked when the tiles appeared", async () => {
    const { page, runtime } = await start(firstTile + secondTile, { ownVideoIds: ["nPEbCUHV5HM"] });
    const [first, second] = findTiles(page);
    const list = await openMenu(page, first);

    second.querySelector(".ytLockupMetadataViewModelMenuButton button").click();

    assert.deepEqual(listRows(list), ["Add to queue", "Share", "Friendly", "Un-recommend"]);
    assert.deepEqual(
      runtime.sentMessages.filter((message) => message.whichRecommended),
      [{ whichRecommended: ["Bg9LC73_SDo", "nPEbCUHV5HM"] }],
    );
  });

  it("tells the popup to measure itself again when it changes the rows", async () => {
    const { page } = await start(firstTile);
    let measured = 0;
    drawTileMenuLikeYouTube(page).closest("tp-yt-iron-dropdown").addEventListener("iron-resize", () => measured++);

    await openMenu(page, findTiles(page)[0]);

    assert.equal(measured, 1);
  });

  it("offers Skip only on a tile the extension filled", async () => {
    const { page } = await startWithFilledTile();
    const [filled, other] = findTiles(page);

    assert.deepEqual(listRows(await openMenu(page, filled)), ["Add to queue", "Share", "Friendly", "Recommend", "Skip"]);
    assert.deepEqual(listRows(await openMenu(page, other)), ["Add to queue", "Share", "Friendly", "Recommend"]);
  });

  it("skips a placed video when Skip is pressed, and shows YouTube's video in that tile again", async () => {
    const { page, runtime, schedule } = await startWithFilledTile();

    await pressRow(await openMenu(page, findTiles(page)[0]), "Skip", schedule);

    assert.deepEqual(listChanges(runtime), [{ markVideo: "LibertyCity", status: "skipped" }]);
    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM"]);
  });

  it("offers Skip on a tile filled beside a video, and shows YouTube's video there again when Skip is pressed", async () => {
    const { page, schedule } = await start(listBesideVideo, { picked: ["LibertyCity"] });
    const list = await openMenu(page, findListTiles(page)[0]);

    assert.deepEqual(listRows(list), ["Add to queue", "Share", "Friendly", "Recommend", "Skip"]);

    await pressRow(list, "Skip", schedule);

    assert.deepEqual(readListVideoIds(page).slice(1, -1), ["xuXHrHRZzLk", "m_HWzv5mkRg", "teTpxVcYkH4"]);
  });

  it.todo("adds the Friendly rows to the older menu that a search result opens");
  it.todo("adds the Friendly rows to the older menu that a playlist panel row opens");
});
