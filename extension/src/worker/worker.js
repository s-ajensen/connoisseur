import * as server from "../server.js";
import { createRecommendationsLoader } from "./recommendations-loader.js";
import { createRecommendersListener } from "./recommenders-listener.js";

const loadRecommendations = createRecommendationsLoader({ storage: chrome.storage.local, server, now: Date.now });

chrome.runtime.onMessage.addListener(createRecommendersListener(loadRecommendations));
