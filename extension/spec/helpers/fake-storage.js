export function createFakeStorage(stored = {}) {
  const writes = [];
  return {
    stored,
    writes,
    get: async (keys) => Object.fromEntries(Object.entries(stored).filter(([key]) => [keys].flat().includes(key))),
    set: async (items) => void (writes.push(items), Object.assign(stored, items)),
    remove: async (key) => void delete stored[key],
  };
}
