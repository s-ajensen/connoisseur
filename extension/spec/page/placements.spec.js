import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage, readFixture } from "./helpers/page.js";

const homeTile = readFixture("home-tile");
const subscriptionsTile = readFixture("subscriptions-tile");
const shelfTile = readFixture("shelf-tile");
const playlistTile = readFixture("playlist-tile");
const idlePreview = `<ytd-app>${readFixture("idle-preview")}</ytd-app>`;
const playingPreview = `<ytd-app>${readFixture("playing-preview")}</ytd-app>`;

function findPlacements(bodyHtml) {
  const page = openPage(bodyHtml, { scripts: ["page/placements.js"] });
  return { page, found: findOnPage(page) };
}

function findOnPage(page) {
  return Array.from(page.findPlacements(page.document), ({ place, element, videoId }) => ({ place, element, videoId }));
}

function findTileVideoIds(bodyHtml) {
  const page = openPage(bodyHtml, { scripts: ["page/placements.js"] });
  return Array.from(page.document.body.children, (tile) => page.findTileVideoId(tile));
}

function relinkTile(page, href) {
  page.document.querySelector("a.ytLockupViewModelContentImage").setAttribute("href", href);
}

function unlinkTile(page) {
  page.document.querySelector("a.ytLockupViewModelContentImage").removeAttribute("href");
}

describe("findPlacements", () => {
  it("finds nothing on a page without tiles", () => {
    assert.deepEqual(findPlacements("<ytd-app></ytd-app>").found, []);
  });

  it("finds nothing on a Shorts tile", () => {
    assert.deepEqual(findPlacements(readFixture("shorts-tile")).found, []);
  });

  it("finds nothing on a playlist tile", () => {
    assert.deepEqual(findPlacements(playlistTile).found, []);
  });

  it("finds no video on a tile whose link has no address yet", () => {
    const page = openPage(homeTile, { scripts: ["page/placements.js"] });
    unlinkTile(page);

    assert.deepEqual(findOnPage(page).map(({ videoId }) => videoId), [null]);
  });

  it("finds no video on an ad tile, though the ad names one", () => {
    const { found } = findPlacements(readFixture("ad-tile"));

    assert.deepEqual(found.map(({ videoId }) => videoId), [null]);
  });

  it("finds no video on a tile whose video id is malformed", () => {
    const page = openPage(homeTile, { scripts: ["page/placements.js"] });
    relinkTile(page, "/watch?v=NikoBellic");

    assert.deepEqual(findOnPage(page).map(({ videoId }) => videoId), [null]);
  });

  it("finds the preview, with no video, while no preview plays", () => {
    const { page, found } = findPlacements(idlePreview);

    assert.deepEqual(found, [
      { place: "preview", element: page.document.querySelector("a.ytdVideoPreviewMediaContainerLink"), videoId: null },
    ]);
  });

  it("finds the thumbnail and video of a home page tile", () => {
    const { page, found } = findPlacements(homeTile);

    assert.deepEqual(found, [
      { place: "tile", element: page.document.querySelector("yt-thumbnail-view-model"), videoId: "Bg9LC73_SDo" },
    ]);
  });

  it("finds the thumbnail link and video of YouTube's older tiles, a search result and a playlist panel row", () => {
    const { page, found } = findPlacements(readFixture("search-result") + readFixture("playlist-panel-row"));

    assert.deepEqual(found, [
      { place: "tile", element: page.document.querySelector("ytd-video-renderer a#thumbnail"), videoId: "dwsSbAKs3yo" },
      {
        place: "tile",
        element: page.document.querySelector("ytd-playlist-panel-video-renderer a#thumbnail"),
        videoId: "UuizNQUOFCI",
      },
    ]);
  });

  it("finds the link of the playing preview and the video it plays", () => {
    const { page, found } = findPlacements(playingPreview);

    assert.deepEqual(found, [
      {
        place: "preview",
        element: page.document.querySelector("a.ytdVideoPreviewMediaContainerLink"),
        videoId: "Sj_FRA8TM5g",
      },
    ]);
  });

  it("finds the video of a tile whose link also starts a radio list", () => {
    const page = openPage(homeTile, { scripts: ["page/placements.js"] });
    relinkTile(page, "/watch?v=Bg9LC73_SDo&list=RDBg9LC73_SDo&start_radio=1");

    assert.deepEqual(findOnPage(page).map(({ videoId }) => videoId), ["Bg9LC73_SDo"]);
  });

  it("finds the video of a shelf tile whose link carries tracking parameters", () => {
    const { found } = findPlacements(shelfTile);

    assert.deepEqual(found.map(({ videoId }) => videoId), ["1a1xzIdZdA8"]);
  });

  it("finds tiles on the visible page and on the page YouTube keeps hidden, in document order", () => {
    const { found } = findPlacements(`
      <ytd-browse page-subtype="home">${homeTile}${shelfTile}</ytd-browse>
      <ytd-browse page-subtype="subscriptions" hidden>${subscriptionsTile}</ytd-browse>
    `);

    assert.deepEqual(found.map(({ videoId }) => videoId), ["Bg9LC73_SDo", "1a1xzIdZdA8", "nPEbCUHV5HM"]);
  });
});

describe("findTileVideoId", () => {
  it("finds no video on a Shorts tile", () => {
    assert.deepEqual(findTileVideoIds(readFixture("shorts-tile")), [null]);
  });

  it("finds no video on a playlist tile, though its link names the playlist's first video", () => {
    assert.deepEqual(findTileVideoIds(playlistTile), [null]);
  });

  it("finds each tile's own video on a page with several tiles", () => {
    assert.deepEqual(findTileVideoIds(homeTile + shelfTile), ["Bg9LC73_SDo", "1a1xzIdZdA8"]);
  });
});
