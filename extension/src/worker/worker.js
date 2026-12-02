import { groupRecommenders } from "../recommendations/group-recommenders.js";
import * as server from "../server.js";
import { createListingLoader } from "./listing-loader.js";
import { createOwnVideosListener } from "./own-videos-listener.js";
import { createPicksListener } from "./picks-listener.js";
import { createRecommendersListener } from "./recommenders-listener.js";
import { createVideoStatusListener } from "./video-status-listener.js";

const storage = chrome.storage.local;
const loadListing = createListingLoader({ storage, server, now: Date.now });

chrome.runtime.onMessage.addListener(createRecommendersListener(async () => groupRecommenders(await loadListing())));
chrome.runtime.onMessage.addListener(createPicksListener({ loadListing, storage, now: Date.now, random: Math.random }));
chrome.runtime.onMessage.addListener(createOwnVideosListener({ storage, server, loadListing }));
chrome.runtime.onMessage.addListener(createVideoStatusListener({ storage, server, loadListing }));
