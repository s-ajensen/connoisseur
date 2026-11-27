const PASS_DELAY_MS = 100;

watchPage({
  document,
  runtime: chrome.runtime,
  schedule: (work) => setTimeout(work, PASS_DELAY_MS),
});
