import { createRecommendersListener } from "./recommenders-listener.js";

chrome.runtime.onMessage.addListener(createRecommendersListener(loadBundledRecommendations));

async function loadBundledRecommendations() {
  const response = await fetch(chrome.runtime.getURL("recommendations.json"));
  return response.json();
}
