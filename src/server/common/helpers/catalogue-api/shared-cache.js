const millisecondsInSecond = 1000

export function createSharedCache() {
  const cache = new Map()
  const inFlight = new Map()
  let generation = 0

  async function loadAndKeep(key, load) {
    const startedIn = generation
    const { value, seconds } = await load()

    if (seconds > 0 && startedIn === generation) {
      cache.set(key, {
        value,
        expiresAt: Date.now() + seconds * millisecondsInSecond
      })
    }
    return value
  }

  async function loadShared(key, load) {
    const pending = loadAndKeep(key, load)
    inFlight.set(key, pending)
    try {
      return await pending
    } finally {
      if (inFlight.get(key) === pending) {
        inFlight.delete(key)
      }
    }
  }

  return {
    async get(key, load) {
      const cached = cache.get(key)
      if (cached?.expiresAt > Date.now()) {
        return cached.value
      }

      const pending = inFlight.get(key)
      if (pending) {
        try {
          return await pending
        } catch {
          return loadShared(key, load)
        }
      }

      return loadShared(key, load)
    },

    drop(key) {
      generation += 1
      cache.delete(key)
      inFlight.delete(key)
    },

    clear() {
      generation += 1
      cache.clear()
      inFlight.clear()
    }
  }
}
