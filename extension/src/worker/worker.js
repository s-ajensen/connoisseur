import * as server from "../server.js";
import { createAvatarAlignListener } from "./avatar-align-listener.js";
import { createChangeNotifier } from "./change-notifier.js";
import { createLoader } from "./loader.js";
import { createOwnVideosListener } from "./own-videos-listener.js";
import { createPicksListener } from "./picks-listener.js";
import { createRecommendersListener } from "./recommenders-listener.js";
import { createRecommendersLoader } from "./recommenders-loader.js";
import { createVideoStatusListener } from "./video-status-listener.js";

const storage = chrome.storage.local;
const { loadRecommendations, loadSettings } = createLoader({ storage, server, now: Date.now });
const loadRecommenders = createRecommendersLoader({ loadRecommendations, loadSettings });

chrome.runtime.onMessage.addListener(createRecommendersListener(loadRecommenders));
chrome.runtime.onMessage.addListener(
  createPicksListener({ loadRecommendations, loadSettings, now: Date.now, random: Math.random }),
);
chrome.runtime.onMessage.addListener(createOwnVideosListener({ storage, server, loadRecommendations }));
chrome.runtime.onMessage.addListener(createVideoStatusListener({ storage, server, loadRecommendations }));
chrome.runtime.onMessage.addListener(createAvatarAlignListener({ loadSettings }));
chrome.storage.onChanged.addListener(createChangeNotifier({ tabs: chrome.tabs }));
