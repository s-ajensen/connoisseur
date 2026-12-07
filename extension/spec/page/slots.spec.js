import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage, readFixture, watcherScripts, watcherStylesheets, youtubeConfig } from "./helpers/page.js";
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
import {
  findListTiles,
  listBesideVideo,
  loadMoreLikeYouTube,
  openVideoLikeYouTube,
  readListVideoIds,
} from "./helpers/watch-page.js";

const niko = { nickname: "Niko Bellic", avatarUrl: "https://avatars.example/niko.jpg" };

function listShown(page, tiles = findTiles(page)) {
  return tiles.map((tile) => page.getComputedStyle(tile).visibility === "visible");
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

  it("hides a video tile beside a video until it is settled, and no other tile", () => {
    const page = openPage(listBesideVideo, { stylesheets: watcherStylesheets });
    const [, settledTile, lastTile] = findListTiles(page);
    settledTile.setAttribute("connoisseur-settled", "");
    lastTile.insertAdjacentHTML("afterend", readFixture("playlist-tile"));

    assert.deepEqual(listShown(page, findListTiles(page)), [false, true, false, true]);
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
    const globals = { ytcfg: youtubeConfig };
    const page = openPage(wrapInHomePage(firstTile), { scripts: watcherScripts, stylesheets: watcherStylesheets, globals });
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

  it("writes nothing for the tiles of a list that left the page while its videos were picked", async () => {
    const answers = [{ add: ["LibertyCity"] }, { add: ["BohanBridge"], drop: ["LibertyCity"] }];
    const { page, schedule } = await startOnHomePage(listBesideVideo, {
      picked: () => {
        if (answers.length === 1) openVideoLikeYouTube(page, "AlgonquinBr");
        return answers.shift();
      },
    });

    loadMoreLikeYouTube(page, "RomansCabs1");
    await schedule.settle();

    assert.deepEqual(readListVideoIds(page), ["adSlotRenderer", "AlgonquinBr", "continuationItemRenderer"]);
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

  it("asks about the tiles beside a video apart from the home page's tiles", async () => {
    const { runtime } = await startOnHomePage(wrapInHomePage(firstTile) + listBesideVideo);

    assert.deepEqual(readPickQuestions(runtime), [
      { tiles: 1, placedVideoIds: [], shownVideoIds: ["Bg9LC73_SDo"] },
      { tiles: 3, placedVideoIds: [], shownVideoIds: ["xuXHrHRZzLk", "m_HWzv5mkRg", "teTpxVcYkH4"] },
    ]);
  });

  it("gives a tile the picked video, drawn from that tile's own data", async () => {
    const { page } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });
    const [filled] = findTiles(page);

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "nPEbCUHV5HM"]);
    assert.equal(filled.data.content.lockupViewModel.metadata.lockupMetadataViewModel.title.content, "The Cousins Bellic");
  });

  it("gives a tile beside a video the picked video in the list's item for it, and shows the tile YouTube draws", async () => {
    const { page } = await startOnHomePage(listBesideVideo, { picked: ["LibertyCity"] });

    assert.deepEqual(readListVideoIds(page), [
      "adSlotRenderer",
      "LibertyCity",
      "m_HWzv5mkRg",
      "teTpxVcYkH4",
      "continuationItemRenderer",
    ]);
    assert.deepEqual(listShown(page, findListTiles(page)), [true, true, true]);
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

  it("takes the tile YouTube drew anew beside a video as placed, and fills only a new tile when more load", async () => {
    const picks = [["LibertyCity"], ["BohanBridge"]];
    const { page, runtime, schedule } = await startOnHomePage(listBesideVideo, {
      picked: () => ({ add: picks.shift() }),
    });

    loadMoreLikeYouTube(page, "RomansCabs1");
    await schedule.settle();

    assert.deepEqual(readPickQuestions(runtime).at(-1), {
      tiles: 4,
      placedVideoIds: ["LibertyCity"],
      shownVideoIds: ["LibertyCity", "m_HWzv5mkRg", "teTpxVcYkH4", "RomansCabs1"],
    });
    assert.deepEqual(readListVideoIds(page).slice(1, -1), ["LibertyCity", "m_HWzv5mkRg", "teTpxVcYkH4", "BohanBridge"]);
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

  it("gives a tile beside a video YouTube's item back when its placed video is dropped, and no other video", async () => {
    const answers = [{ add: ["LibertyCity"] }, { drop: ["LibertyCity"] }];
    const { page, schedule } = await startOnHomePage(listBesideVideo, {
      picked: () => answers.shift() ?? { add: ["BohanBridge"] },
    });

    loadMoreLikeYouTube(page, "RomansCabs1");
    await schedule.settle();

    assert.deepEqual(readListVideoIds(page).slice(1, -1), ["xuXHrHRZzLk", "m_HWzv5mkRg", "teTpxVcYkH4", "RomansCabs1"]);
    assert.deepEqual(listShown(page, findListTiles(page)), [true, true, true, true]);
  });

  it("takes a tile YouTube shows on its own as not placed, when its video was placed and given back earlier", async () => {
    const answers = [{ add: ["LibertyCity"] }, { drop: ["LibertyCity"] }];
    const { page, runtime, schedule } = await startOnHomePage(wrapInHomePage(firstTile, secondTile), {
      picked: () => answers.shift(),
    });
    appendTile(page, thirdTile);
    await schedule.settle();

    appendTile(page, thirdTile.replaceAll("RomansCabs1", "LibertyCity"));
    await schedule.settle();

    assert.deepEqual(readPickQuestions(runtime).at(-1), {
      tiles: 4,
      placedVideoIds: [],
      shownVideoIds: ["Bg9LC73_SDo", "nPEbCUHV5HM", "RomansCabs1", "LibertyCity"],
    });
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
