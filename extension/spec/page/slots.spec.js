import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openPage, readFixture } from "./helpers/page.js";
import { createFakeRuntime } from "./helpers/fake-runtime.js";
import { createManualSchedule } from "./helpers/manual-schedule.js";

const SCRIPTS = [
  "page-world/tile-data.js",
  "page/placements.js",
  "page/avatars.js",
  "page/video-details.js",
  "page/tile-data.js",
  "page/slots.js",
  "page/watcher.js",
];

const clientVersion = `<script>ytcfg.set({"INNERTUBE_CLIENT_VERSION":"2.20261125.00.00"});</script>`;
const tileData = readFileSync(new URL("fixtures/home-tile-data.json", import.meta.url), "utf8");
const tileDataVideoId = JSON.parse(tileData).content.lockupViewModel.contentId;
const firstTile = readFixture("home-tile");
const secondTile = readFixture("subscriptions-tile");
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
  for (const tile of findTiles(page)) {
    const videoId = new URL(tile.querySelector("a.ytLockupViewModelContentImage").href).searchParams.get("v");
    tile.data = JSON.parse(tileData.replaceAll(tileDataVideoId, videoId));
  }
}

async function startOn(bodyHtml, { picked = [], recommendations = {}, videos = { next, player }, random = () => 0 } = {}) {
  const page = openPage(bodyHtml, { scripts: SCRIPTS });
  giveTilesData(page);
  const runtime = createFakeRuntime(recommendations, picked);
  const schedule = createManualSchedule();
  page.watchPage({ document: page.document, runtime, schedule, fetch: describeVideos(videos), random });
  await schedule.settle();
  return { page, runtime, schedule };
}

function readTileVideoIds(page) {
  return findTiles(page).map((tile) => tile.data.content.lockupViewModel.contentId);
}

function readFilledWith(page) {
  return findTiles(page).map((tile) => tile.getAttribute("connoisseur-video"));
}

function readPickQuestions(runtime) {
  return runtime.sentMessages.filter((message) => message.pickVideos).map((message) => message.pickVideos);
}

describe("fillSlots", () => {
  it("asks for no videos on a page without home page tiles", async () => {
    const { runtime } = await startOn(firstTile + secondTile, { picked: ["LibertyCity"] });

    assert.deepEqual(readPickQuestions(runtime), []);
  });

  it("leaves every tile alone when no video is picked", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile));

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM"]);
    assert.deepEqual(readFilledWith(page), [null, null]);
  });

  it("leaves a tile alone when YouTube does not describe the picked video", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile), {
      picked: ["LibertyCity"],
      videos: { next, player: null },
    });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "nPEbCUHV5HM"]);
    assert.deepEqual(readFilledWith(page), [null, null]);
  });

  it("leaves a tile alone when its own data lacks what a home page tile has", async () => {
    const page = openPage(wrapInHomePage(firstTile), { scripts: SCRIPTS });
    const [tile] = findTiles(page);
    tile.data = { content: { lockupViewModel: { contentId: "Bg9LC73_SDo", metadata: { lockupMetadataViewModel: {} } } } };
    const schedule = createManualSchedule();
    const runtime = createFakeRuntime({}, ["LibertyCity"]);
    page.watchPage({ document: page.document, runtime, schedule, fetch: describeVideos({ next, player }), random: () => 0 });
    await schedule.settle();

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo"]);
    assert.deepEqual(readFilledWith(page), [null]);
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
    assert.deepEqual(readFilledWith(page), ["LibertyCity", null]);
    assert.equal(filled.data.content.lockupViewModel.metadata.lockupMetadataViewModel.title.content, "The Cousins Bellic");
  });

  it("fills the tile the dice choose", async () => {
    const { page } = await startOn(wrapInHomePage(firstTile, secondTile), { picked: ["LibertyCity"], random: () => 0.99 });

    assert.deepEqual(readTileVideoIds(page), ["Bg9LC73_SDo", "LibertyCity"]);
  });

  it("asks again only when more tiles appear, counting the tiles it filled", async () => {
    const { page, runtime, schedule } = await startOn(wrapInHomePage(firstTile), { picked: ["LibertyCity"] });

    page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", "<span></span>");
    await schedule.settle();
    assert.equal(readPickQuestions(runtime).length, 1);

    page.document.querySelector("ytd-browse").insertAdjacentHTML("beforeend", secondTile);
    await schedule.settle();
    assert.deepEqual(readPickQuestions(runtime).at(-1), {
      tiles: 2,
      filled: 1,
      shownVideoIds: ["Bg9LC73_SDo", "nPEbCUHV5HM"],
    });
  });
});
