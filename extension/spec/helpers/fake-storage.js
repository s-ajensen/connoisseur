export function createFakeStorage(stored = {}) {
  return {
    stored,
    get: async (keys) => Object.fromEntries(Object.entries(stored).filter(([key]) => [keys].flat().includes(key))),
    set: async (items) => void Object.assign(stored, items),
    remove: async (key) => void delete stored[key],
  };
}
