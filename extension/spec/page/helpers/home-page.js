import { readFileSync } from "node:fs";
import { openPage, readFixture, watcherScripts, watcherStylesheets, youtubeConfig } from "./page.js";
import { createFakeRuntime } from "./fake-runtime.js";
import { createManualSchedule } from "./manual-schedule.js";
import { drawListLikeYouTube } from "./watch-page.js";

export const tileData = readFileSync(new URL("../fixtures/home-tile-data.json", import.meta.url), "utf8");
export const tileDataVideoId = JSON.parse(tileData).content.lockupViewModel.contentId;
export const firstTile = readFixture("home-tile");
export const secondTile = readFixture("subscriptions-tile");
export const thirdTile = secondTile.replaceAll("nPEbCUHV5HM", "RomansCabs1");
const playlist = readFixture("playlist-tile");
export const playlistTile = `<ytd-rich-item-renderer rendered-from-rich-grid>${playlist}</ytd-rich-item-renderer>`;

export const next = {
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
export const player = { videoDetails: { title: "The Cousins Bellic", lengthSeconds: "234", thumbnail: { thumbnails: [] } } };

export function describeVideos(answers) {
  return async (address) => {
    const name = /\/youtubei\/v1\/(\w+)/.exec(address)[1];
    return { ok: answers[name] !== null, json: async () => answers[name] };
  };
}

export function holdVideos(answers) {
  let release;
  const released = new Promise((resolve) => (release = resolve));
  const fetch = async (address) => {
    await released;
    return describeVideos(answers)(address);
  };
  return { fetch, release };
}

export function wrapInHomePage(...tiles) {
  return `<ytd-browse page-subtype="home">${tiles.join("")}</ytd-browse>`;
}

export function findTiles(page) {
  return Array.from(page.document.querySelectorAll("ytd-rich-item-renderer"));
}

export function giveTilesData(page) {
  for (const tile of findTiles(page).filter((tile) => !tile.data)) {
    const videoId = new URL(tile.querySelector("a.ytLockupViewModelContentImage").href).searchParams.get("v");
    tile.data = JSON.parse(tileData.replaceAll(tileDataVideoId, videoId));
  }
}

export async function startOnHomePage(
  bodyHtml,
  {
    picked = [],
    recommendations = {},
    videos = { next, player },
    fetch = describeVideos(videos),
    random = () => 0,
    ...ownVideos
  } = {},
) {
  const globals = { ytcfg: youtubeConfig };
  const page = openPage(bodyHtml, { scripts: watcherScripts, stylesheets: watcherStylesheets, globals });
  giveTilesData(page);
  drawListLikeYouTube(page);
  const runtime = createFakeRuntime(recommendations, { pickedVideoIds: picked, ...ownVideos });
  const schedule = createManualSchedule();
  page.watchPage({ document: page.document, runtime, schedule, fetch, random });
  await schedule.settle();
  return { page, runtime, schedule };
}

export function readTileVideoIds(page) {
  return findTiles(page).map((tile) => tile.data.content.lockupViewModel.contentId);
}

export function drawLikeYouTube(tile) {
  const link = tile.querySelector("a.ytLockupViewModelContentImage");
  link.setAttribute("href", `/watch?v=${tile.data.content.lockupViewModel.contentId}`);
}
