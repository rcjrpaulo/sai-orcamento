// State of the app in localStorage. One key per app: on github.io all projects of the same user share the origin.

/**
 * `parse` receives whatever was stored (or null) and must always return a valid state: it is the product's only
 * defense against old, damaged or tampered data.
 */
export function createStore({ key, parse, storage }) {
  const read = () => {
    try {
      return JSON.parse(storage.getItem(key));
    } catch {
      return null;
    }
  };
  let state = parse(read());
  return {
    get: () => state,
    /** Changes a copy and saves it. Returns false, keeping the previous state, when the device refuses to save. */
    update(change) {
      const next = structuredClone(state);
      change(next);
      const valid = parse(next);
      try {
        storage.setItem(key, JSON.stringify(valid));
      } catch {
        return false;
      }
      state = valid;
      return true;
    },
    /** Reads again what another tab may have changed. */
    reload() {
      state = parse(read());
    },
    clear() {
      try {
        storage.removeItem(key);
      } catch {
        // Blocked storage: there is nothing saved to erase.
      }
      state = parse(null);
    },
  };
}

/** localStorage or, when the browser blocks it, a stand-in that lasts while the page is open. */
export function safeStorage(getStorage = () => window.localStorage) {
  try {
    const storage = getStorage();
    storage.setItem('storage-test', '1');
    storage.removeItem('storage-test');
    return storage;
  } catch {
    const memory = new Map();
    return {
      getItem: key => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
      removeItem: key => memory.delete(key),
    };
  }
}
