const WATCHED_KEYS = ["session", "settings"];

export function createChangeNotifier({ tabs }) {
  return async (changes, areaName) => {
    if (areaName !== "local" || !WATCHED_KEYS.some((key) => hasChanged(changes[key]))) return;
    const withId = (await tabs.query({})).filter((tab) => tab.id !== undefined);
    await Promise.allSettled(withId.map((tab) => tabs.sendMessage(tab.id, { askAgain: true })));
  };
}

function hasChanged(change) {
  return change !== undefined && JSON.stringify(change.oldValue) !== JSON.stringify(change.newValue);
}
