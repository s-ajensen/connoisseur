import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openPage, readFixture } from "./helpers/page.js";
import { createFakeRuntime } from "./helpers/fake-runtime.js";
import { createManualSchedule } from "./helpers/manual-schedule.js";

const SCRIPTS = [
  "page-world/element-data.js",
  "page/placements.js",
  "page/avatars.js",
  "page/element-data.js",
  "page/video-details.js",
  "page/tile-data.js",
  "page/slots.js",
  "page/friendly-icon.js",
  "page/recommend-button.js",
  "page/watcher.js",
];

const STYLESHEETS = ["page/slots.css"];

const clientVersion = `<script>ytcfg.set({"INNERTUBE_CLIENT_VERSION":"2.20261125.00.00"});</script>`;
const tileData = readFileSync(new URL("fixtures/home-tile-data.json", import.meta.url), "utf8");
const tileDataVideoId = JSON.parse(tileData).content.lockupViewModel.contentId;
const firstTile = readFixture("home-tile");
const secondTile = readFixture("subscriptions-tile");
const thirdTile = secondTile.replaceAll("nPEbCUHV5HM", "RomansCabs1");
const niko = { nickname: "Niko Bellic", avatarUrl: "https://avatars.example/niko.jpg" };

const next = {
  contents: {
    twoColumnWatchNextResults: {
      results: {
        results: {
          contents: [
            { videoPrimaryInfoRenderer: { relativeDateText: { simpleText: "1y ago" } } },
            {
              videoSecondaryInfoRenderer: {
                owner: {
                  videoOwnerRenderer: {
                    title: { runs: [{ text: "Roman's Taxi Depot" }] },
                    thumbnail: { thumbnails: [{ url: "https://yt3.ggpht.com/roman=s88" }] },
                    navigationEndpoint: {
                      commandMetadata: { webCommandMetadata: { url: "/@RomansTaxiDepot" } },
                      browseEndpoint: { browseId: "UCx0_o_1-pt9emNVEmq_Rnug" },
                    },
                  },
                },
              },
            },
          ],
        },
      },
    },
  },
};
const player = { videoDetails: { title: "The Cousins Bellic", lengthSeconds: "234", thumbnail: { thumbnails: [] } } };

function describeVideos(answers) {
  return async (address) => {
    const name = /\/youtubei\/v1\/(\w+)/.exec(address)[1];
    return { ok: answers[name] !== null, json: async () => answers[name] };
  };
}

function wrapInHomePage(...tiles) {
  return `${clientVersion}<ytd-browse page-subtype="home">${tiles.join("")}</ytd-browse>`;
}

function findTiles(page) {
  return Array.from(page.document.querySelectorAll("ytd-rich-item-renderer"));
}

function giveTilesData(page) {
  for (const tile of findTiles(page).filter((tile) => !tile.data)) {
    const videoId = new URL(tile.querySelector("a.ytLockupViewModelContentImage").href).searchParams.get("v");
    tile.data = JSON.parse(tileData.replaceAll(tileDataVideoId, videoId));
  }
}

async function startOn(bodyHtml, { picked = [], recommendations = {}, videos = { next, player }, random = () => 0 } = {}) {
  const page = openPage(bodyHtml, { scripts: SCRIPTS, stylesheets: STYLESHEETS });
  giveTilesData(page);
  const runtime = createFakeRuntime(recommendations, { pickedVideoIds: picked });
  const schedule = createManualSchedule();
  page.watchPage({ document: page.document, runtime, schedule, fetch: describeVideos(videos), random });
  await schedule.settle();
  return { page, runtime, schedule };
}

function readTileVideoIds(page) {
  return findTiles(page).map((tile) => tile.data.content.lockupViewModel.contentId);
}

function listShown(page) {
  return findTiles(page).map((tile) => page.getComputedStyle(tile).visibility === "visible");
}

function drawLikeYouTube(tile) {
  const link = tile.querySelector("a.ytLockupViewModelContentImage");
  link.setAttribute("href", `/watch?v=${tile.data.content.lockupViewModel.contentId}`);
}

function readPickQuestions(runtime) {
  return runtime.sentMessages.filter((message) => message.pickVideos).map((message) => message.pickVideos);
}

describe("the slots stylesheet", () => {
  it("hides a home page video tile until it is settled, and no other tile", () => {
    const settledTile = firstTile.replace("<ytd-rich-item-renderer", "<ytd-rich-item-renderer connoisseur-settled");
    const mixTile = secondTile.replace("/watch?v=nPEbCUHV5HM", "/watch?v=nPEbCUHV5HM&amp;list=RDnPEbCUHV5HM");
    const page = openPage(wrapInHomePage(firstTile, settledTile, mixTile) + thirdTile, { stylesheets: STYLESHEETS });

    assert.deepEqual(listShown(page), [false, true, true, true]);
  });
});

describe("fillSlots", () => {
  it("asks for no videos on a page without home page tiles", async () => {
    const { runtime } = await startOn(firstTile + secondTile, { picked: ["LibertyCity"] });

    assert.deepEqual(readPickQuestions(runtime), []);
  });

  it("leaves every tile alone when no video is picked", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile));

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM"]);
  });

  it("shows a tile as YouTube drew it when YouTube does not describe the picked video", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile), {
      picked: ["LibertyCity"],
      videos: { next, player: null },
    });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM"]);
    assert.deepEqual(listShown(page), [true, true]);
  });

  it("leaves a tile alone when its own data lacks what a home page tile has", async () => {
    const page = openPage(wrapInHomePage(firstTile), { scripts: SCRIPTS, stylesheets: STYLESHEETS });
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
    const { page } = await startOn(wrapInHomePage(seenTile), { picked: ["LibertyCity"] });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo"]);
  });

  it("shows every tile once the extension is gone", async () => {
    const { page, runtime, schedule } = await startOn(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });

    runtime.reloadExtension();
    page.document.body.insertAdjacentHTML("beforeend", "<span></span>");
    await schedule.settle();

    assert.deepEqual(listShown(page), [true, true]);
  });

  it("never fills a tile whose own video a friend recommended", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile), {
      picked: ["LibertyCity", "BohanBridge"],
      recommendations: { Bg9LC73_SDo: [niko] },
    });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "LibertyCity"]);
  });

  it("tells how many tiles the page has, how many it filled and which videos it shows", async () => {
    const { runtime } = await startOn(wrapInHomePage(firstTile, secondTile));

    assert.deepEqual(readPickQuestions(runtime), [
      { tiles: 2, filled: 0, shownVideoIds: ["Bg9LC73_SDo", "nPEbCUHV5HM"] },
    ]);
  });

  it("gives a tile the picked video, drawn from that tile's own data", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });
    const [filled] = findTiles(page);

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "nPEbCUHV5HM"]);
    assert.equal(filled.data.content.lockupViewModel.metadata.lockupMetadataViewModel.title.content, "The Cousins Bellic");
  });

  it("shows the tiles it does not fill once the picks arrive, and keeps the tile it fills hidden", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });

    assert.deepEqual(listShown(page), [false, true]);
  });

  it("shows a filled tile once YouTube has drawn the placed video", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"] });

    drawLikeYouTube(findTiles(page)[0]);
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(listShown(page), [true, true]);
  });

  it("fills the tile the dice choose", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"], random: () => 0.99 });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "LibertyCity"]);
  });

  it("asks again only when more tiles appear, naming the videos it placed as shown", async () => {
    const { page, runtime, schedule } = await startOn(wrapInHomePage(firstTile), { picked: ["LibertyCity"] });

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
    const { page, schedule } = await startOn(wrapInHomePage(firstTile, secondTile), {
      picked: () => picks.shift() ?? [],
    });

    page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", thirdTile);
    giveTilesData(page);
    await schedule.settle();

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity", "nPEbCUHV5HM", "BohanBridge"]);
  });

  it("puts a placed video back at once when YouTube resets its tile", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile), { picked: ["LibertyCity"] });
    const [tile] = findTiles(page);
    const link = tile.querySelector("a.ytLockupViewModelContentImage");

    tile.data = JSON.parse(tileData.replaceAll(tileDataVideoId, "Bg9LC73_SDo"));
    link.setAttribute("href", link.getAttribute("href"));
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(readTileVideoIds(page), ["LibertyCity"]);
  });
});
