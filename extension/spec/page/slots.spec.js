import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage, watcherScripts, watcherStylesheets } from "./helpers/page.js";
import { createFakeRuntime } from "./helpers/fake-runtime.js";
import { createManualSchedule } from "./helpers/manual-schedule.js";
import {
  describeVideos,
  drawLikeYouTube,
  findTiles,
  firstTile,
  giveTilesData,
  next,
  player,
  readTileVideoIds,
  secondTile,
  startOnHomePage,
  thirdTile,
  tileData,
  tileDataVideoId,
  wrapInHomePage,
} from "./helpers/home-page.js";

const niko = { nickname: "Niko Bellic", avatarUrl: "https://avatars.example/niko.jpg" };

function listShown(page) {
  return findTiles(page).map((tile) => page.getComputedStyle(tile).visibility === "visible");
}

function readPickQuestions(runtime) {
  return runtime.sentMessages.filter((message) => message.pickVideos).map((message) => message.pickVideos);
}

describe("the slots stylesheet", () => {
  it("hides a home page video tile until it is settled, and no other tile", () => {
    const settledTile = firstTile.replace("<ytd-rich-item-renderer", "<ytd-rich-item-renderer connoisseur-settled");
    const mixTile = secondTile.replace("/watch?v=nPEbCUHV5HM", "/watch?v=nPEbCUHV5HM&amp;list=RDnPEbCUHV5HM");
    const page = openPage(wrapInHomePage(firstTile, settledTile, mixTile) + thirdTile, { stylesheets: watcherStylesheets });

    assert.deepEqual(listShown(page), [false, true, true, true]);
  });
});

describe("fillSlots", () => {
  it("asks for no videos on a page without home page tiles", async () => {
    const { runtime } = await startOnHomePage(firstTile + secondTile, { picked: ["LibertyCity"] });

    assert.deepEqual(readPickQuestions(runtime), []);
  });

  it("leaves every tile alone when no video is picked", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile, secondTile));

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM"]);
  });

  it("shows a tile as YouTube drew it when YouTube does not describe the picked video", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), {
      picked: ["LibertyCity"],
      videos: { next, player: null },
    });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM"]);
    assert.deepEqual(listShown(page), [true, true]);
  });

  it("leaves a tile alone when its own data lacks what a home page tile has", async () => {
    const page = openPage(wrapInHomePage(firstTile), { scripts: watcherScripts, stylesheets: watcherStylesheets });
    const [tile] = findTiles(page);
    tile.data = { content: { lockupViewModel: { contentId: "Bg9LC73_SDo", metadata: { lockupMetadataViewModel: {} } } } };
    const schedule = createManualSchedule();
    const runtime = createFakeRuntime({}, { pickedVideoIds: ["LibertyCity"] });
    page.watchPage({ document: page.document, runtime, schedule, fetch: describeVideos({ next, player }), random: () => 0 });
    await schedule.settle();

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo"]);
  });

  it("leaves a tile alone when the user can already see it", async () => {
    const seenTile = firstTile.replace("<ytd-rich-item-renderer", '<ytd-rich-item-renderer style="visibility: visible"');
    const { page } = await startOnHomePage(wrapInHomePage(seenTile), { picked: ["LibertyCity"] });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo"]);
  });

  it("shows every tile once the extension is gone", async () => {
    const { page, runtime, schedule } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });

    runtime.reloadExtension();
    page.document.body.insertAdjacentHTML("beforeend", "<span></span>");
    await schedule.settle();

    assert.deepEqual(listShown(page), [true, true]);
  });

  it("never fills a tile whose own video a friend recommended", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), {
      picked: ["LibertyCity", "BohanBridge"],
      recommendations: { Bg9LC73_SDo: [niko] },
    });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "LibertyCity"]);
  });

  it("tells how many tiles the page has, how many it filled and which videos it shows", async () => {
    const { runtime } = await startOnHomePage(wrapInHomePage(firstTile, secondTile));

    assert.deepEqual(readPickQuestions(runtime), [
      { tiles: 2, filled: 0, shownVideoIds: ["Bg9LC73_SDo", "nPEbCUHV5HM"] },
    ]);
  });

  it("gives a tile the picked video, drawn from that tile's own data", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });
    const [filled] = findTiles(page);

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "nPEbCUHV5HM"]);
    assert.equal(filled.data.content.lockupViewModel.metadata.lockupMetadataViewModel.title.content, "The Cousins Bellic");
  });

  it("shows the tiles it does not fill once the picks arrive, and keeps the tile it fills hidden", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });

    assert.deepEqual(listShown(page), [false, true]);
  });

  it("shows a filled tile once YouTube has drawn the placed video", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });

    drawLikeYouTube(findTiles(page)[0]);
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(listShown(page), [true, true]);
  });

  it("fills the tile the dice choose", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"], random: () => 0.99 });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "LibertyCity"]);
  });

  it("asks again only when more tiles appear, naming the videos it placed as shown", async () => {
    const { page, runtime, schedule } = await startOnHomePage(wrapInHomePage(firstTile), { picked: ["LibertyCity"] });

    page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", "<span></span>");
    await schedule.settle();
    assert.equal(readPickQuestions(runtime).length, 1);

    page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", secondTile);
    await schedule.settle();
    assert.deepEqual(readPickQuestions(runtime).at(-1), {
      tiles: 2,
      filled: 1,
      shownVideoIds: ["Bg9LC73_SDo", "nPEbCUHV5HM", "LibertyCity"],
    });
  });

  it("fills only the tiles that are new, leaving earlier tiles as they are", async () => {
    const picks = [["LibertyCity"], ["BohanBridge"]];
    const { page, schedule } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), {
      picked: () => picks.shift() ?? [],
    });

    page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", thirdTile);
    giveTilesData(page);
    await schedule.settle();

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "nPEbCUHV5HM", "BohanBridge"]);
  });

  it("puts a placed video back at once when YouTube resets its tile", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile), { picked: ["LibertyCity"] });
    const [tile] = findTiles(page);
    const link = tile.querySelector("a.ytLockupViewModelContentImage");

    tile.data = JSON.parse(tileData.replaceAll(tileDataVideoId, "Bg9LC73_SDo"));
    link.setAttribute("href", link.getAttribute("href"));
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity"]);
  });
});
