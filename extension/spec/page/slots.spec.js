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
  holdVideos,
  next,
  player,
  playlistTile,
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

function appendTile(page, tile) {
  page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", tile);
  giveTilesData(page);
}

async function askAgain(runtime, schedule, pickedVideoIds) {
  runtime.changeAnswers({ pickedVideoIds });
  runtime.deliverFromWorker({ askAgain: true });
  await schedule.settle();
}

async function startWithPlacedVideo(...tiles) {
  const started = await startOnHomePage(wrapInHomePage(...tiles), { picked: ["LibertyCity"] });
  drawLikeYouTube(findTiles(started.page)[0]);
  await started.schedule.settle();
  return started;
}

function readPickQuestions(runtime) {
  return runtime.sentMessages.filter((message) => message.pickVideos).map((message) => message.pickVideos);
}

describe("the slots stylesheet", () => {
  it("hides a home page video tile until it is settled, and no other tile", () => {
    const settledTile = firstTile.replace("<ytd-rich-item-renderer", "<ytd-rich-item-renderer connoisseur-settled");
    const radioTile = secondTile.replaceAll("/watch?v=nPEbCUHV5HM", "/watch?v=nPEbCUHV5HM&amp;list=RDnPEbCUHV5HM");
    const homePage = wrapInHomePage(firstTile, radioTile, settledTile, playlistTile);
    const page = openPage(homePage + thirdTile, { stylesheets: watcherStylesheets });

    assert.deepEqual(listShown(page), [false, false, true, true, true]);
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

  it("leaves a tile alone when it is no longer hidden once the picked video is ready", async () => {
    const seenTile = firstTile.replace("<ytd-rich-item-renderer", '<ytd-rich-item-renderer style="visibility: visible"');
    const { page } = await startOnHomePage(wrapInHomePage(seenTile), { picked: ["LibertyCity"] });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo"]);
  });

  it("names a video that is still loading as placed, and never writes it once it is dropped", async () => {
    const answers = [{ add: ["LibertyCity"] }, { drop: ["LibertyCity"] }];
    const { fetch, release } = holdVideos({ next, player });
    const { page, runtime, schedule } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), {
      picked: () => answers.shift(),
      fetch,
    });

    appendTile(page, thirdTile);
    await schedule.settle();
    release();
    await schedule.settle();

    assert.deepEqual(readPickQuestions(runtime).at(-1).placedVideoIds, ["LibertyCity"]);
    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM", "RomansCabs1"]);
    assert.deepEqual(listShown(page), [true, true, true]);
  });

  it("gives a tile no video in the round that drops its placed video", async () => {
    const { page, runtime, schedule } = await startWithPlacedVideo(firstTile);

    await askAgain(runtime, schedule, () => ({ add: ["BohanBridge"], drop: ["LibertyCity"] }));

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

  it("tells how many video tiles the page has, which videos it placed and which videos it shows", async () => {
    const { runtime } = await startOnHomePage(wrapInHomePage(firstTile, playlistTile, secondTile));

    assert.deepEqual(readPickQuestions(runtime), [
      { tiles: 2, placedVideoIds: [], shownVideoIds: ["Bg9LC73_SDo", "nPEbCUHV5HM"] },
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

  it("asks again only when more tiles appear, naming the videos it placed as placed and as shown", async () => {
    const { page, runtime, schedule } = await startOnHomePage(wrapInHomePage(firstTile), { picked: ["LibertyCity"] });

    page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", "<span></span>");
    await schedule.settle();
    assert.equal(readPickQuestions(runtime).length, 1);

    page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", secondTile);
    await schedule.settle();
    assert.deepEqual(readPickQuestions(runtime).at(-1), {
      tiles: 2,
      placedVideoIds: ["LibertyCity"],
      shownVideoIds: ["Bg9LC73_SDo", "nPEbCUHV5HM", "LibertyCity"],
    });
  });

  it("fills only the tiles that are new, leaving earlier tiles as they are", async () => {
    const picks = [["LibertyCity"], ["BohanBridge"]];
    const { page, schedule } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), {
      picked: () => ({ add: picks.shift() }),
    });

    appendTile(page, thirdTile);
    await schedule.settle();

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "nPEbCUHV5HM", "BohanBridge"]);
  });

  it("hides a tile the user can see to give it a video, when it is told to look at every tile again", async () => {
    const { page, runtime, schedule } = await startOnHomePage(wrapInHomePage(firstTile, secondTile));

    await askAgain(runtime, schedule, ["LibertyCity"]);

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "nPEbCUHV5HM"]);
    assert.deepEqual(listShown(page), [false, true]);
  });

  it("keeps a placed video in its tile, in view, and fills another tile when it looks at every tile again", async () => {
    const { page, runtime, schedule } = await startWithPlacedVideo(firstTile, secondTile);

    await askAgain(runtime, schedule, ["BohanBridge"]);

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "BohanBridge"]);
    assert.deepEqual(listShown(page), [true, false]);
  });

  it("gives a tile YouTube's video back, and shows the tile, when its placed video is dropped", async () => {
    const answers = [{ add: ["LibertyCity"] }, { drop: ["LibertyCity"] }];
    const { page, schedule } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), {
      picked: () => answers.shift(),
    });

    appendTile(page, thirdTile);
    await schedule.settle();

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM", "RomansCabs1"]);
    assert.deepEqual(listShown(page), [true, true, true]);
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
