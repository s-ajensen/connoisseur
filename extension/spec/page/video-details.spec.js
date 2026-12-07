import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openPage, youtubeConfig, youtubeContext } from "./helpers/page.js";

const scripts = ["page-world/youtube-data.js", "page/youtube-data.js", "page/video-details.js"];

const next = {
  contents: {
    twoColumnWatchNextResults: {
      results: {
        results: {
          contents: [
            {
              videoPrimaryInfoRenderer: {
                viewCount: { videoViewCountRenderer: { shortViewCount: { simpleText: "55K views" } } },
                relativeDateText: { simpleText: "1y ago" },
              },
            },
            {
              videoSecondaryInfoRenderer: {
                owner: {
                  videoOwnerRenderer: {
                    title: { runs: [{ text: "Roman's Taxi Depot" }] },
                    thumbnail: { thumbnails: [{ url: "https://yt3.ggpht.com/roman=s48" }, { url: "https://yt3.ggpht.com/roman=s88" }] },
                    navigationEndpoint: {
                      commandMetadata: { webCommandMetadata: { url: "/@RomansTaxiDepot" } },
                      browseEndpoint: { browseId: "UCx0_o_1-pt9emNVEmq_Rnug", canonicalBaseUrl: "/@RomansTaxiDepot" },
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

const thumbnails = [{ url: "https://i.ytimg.com/vi/LibertyCity/hqdefault.jpg?sqp=signed", width: 336, height: 188 }];

function describePlayer(lengthSeconds) {
  return { videoDetails: { title: "The Cousins Bellic", lengthSeconds, thumbnail: { thumbnails } } };
}

function answerWith(answers) {
  const requests = [];
  const fetch = async (url, options) => {
    requests.push({ url, ...options, body: JSON.parse(options.body) });
    const name = /\/youtubei\/v1\/(\w+)/.exec(url)[1];
    if (answers[name] instanceof Error) throw answers[name];
    return { ok: answers[name] !== null, json: async () => answers[name] };
  };
  return { fetch, requests };
}

async function fetchDetails(answers, globals = { ytcfg: youtubeConfig }) {
  const page = openPage("", { scripts, globals });
  const { fetch, requests } = answerWith(answers);
  const details = await page.fetchVideoDetails(page.document, fetch, "LibertyCity");
  return { details: details && JSON.parse(JSON.stringify(details)), requests };
}

describe("fetchVideoDetails", () => {
  it("asks YouTube nothing, and answers nothing, on a page YouTube gave no context", async () => {
    const { details, requests } = await fetchDetails({ next, player: describePlayer("234") }, {});

    assert.equal(details, null);
    assert.deepEqual(requests, []);
  });

  it("answers nothing when YouTube refuses a question", async () => {
    assert.equal((await fetchDetails({ next, player: null })).details, null);
  });

  it("answers nothing when YouTube cannot be reached", async () => {
    assert.equal((await fetchDetails({ next: new TypeError("Failed to fetch"), player: describePlayer("234") })).details, null);
  });

  it("answers nothing for a video YouTube describes no longer", async () => {
    assert.equal((await fetchDetails({ next: { contents: {} }, player: {} })).details, null);
  });

  it("asks YouTube about the video with the page's own context, unchanged", async () => {
    const { requests } = await fetchDetails({ next, player: describePlayer("234") });

    assert.deepEqual(requests.map((request) => request.url).sort(), [
      "/youtubei/v1/next?prettyPrint=false",
      "/youtubei/v1/player?prettyPrint=false",
    ]);
    for (const request of requests) {
      assert.equal(request.method, "POST");
      assert.deepEqual(request.body, { context: youtubeContext, videoId: "LibertyCity" });
    }
  });

  it("reads what a tile shows about the video from YouTube's answers", async () => {
    const { details } = await fetchDetails({ next, player: describePlayer("234") });

    assert.deepEqual(details, {
      videoId: "LibertyCity",
      title: "The Cousins Bellic",
      length: "3:54",
      thumbnails,
      views: "55K",
      age: "1y ago",
      channel: {
        name: "Roman's Taxi Depot",
        url: "/@RomansTaxiDepot",
        browseId: "UCx0_o_1-pt9emNVEmq_Rnug",
        avatarUrl: "https://yt3.ggpht.com/roman=s88",
      },
    });
  });

  it("reads the views of a video whose count YouTube gives only in its shortest form", async () => {
    const counted = structuredClone(next);
    const [{ videoPrimaryInfoRenderer }] = counted.contents.twoColumnWatchNextResults.results.results.contents;
    videoPrimaryInfoRenderer.viewCount.videoViewCountRenderer = {
      viewCount: { simpleText: "7,167,791,947 views" },
      extraShortViewCount: { simpleText: "7.1B" },
    };

    const { details } = await fetchDetails({ next: counted, player: describePlayer("234") });

    assert.equal(details.views, "7.1B");
  });

  it("writes the length of a video over an hour with its hours", async () => {
    const { details } = await fetchDetails({ next, player: describePlayer("3723") });

    assert.equal(details.length, "1:02:03");
  });
});
