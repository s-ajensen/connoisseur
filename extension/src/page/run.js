const PASS_DELAY_MS = 100;

watchPage({
  document,
  runtime: chrome.runtime,
  schedule: (work) => setTimeout(work, PASS_DELAY_MS),
  fetch: (address, options) => fetch(address, options),
  random: Math.random,
});
