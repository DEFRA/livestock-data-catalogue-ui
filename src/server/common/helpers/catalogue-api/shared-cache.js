/**
 * A small in-memory cache for values every user shares, such as the reference
 * lists (UD11). It keeps each value for as long as its loader says, and lets
 * users who ask for a value that isn't kept at the same moment share one load,
 * so a cold start or an expiry makes one call, not one for each user.
 *
 * The load uses the token of whoever asked first, so a user who shared a load
 * and saw it fail makes their own call with their own token: one user's
 * refused token is never another's error. A failure is never kept.
 *
 * Only for values that hold no personal data and that every user may read.
 * The caller keeps the number of keys small (a fixed list of names), so the
 * cache can't grow without bound.
 */

const millisecondsInSecond = 1000

/**
 * @template T
 * @returns {{
 *   get: (key: string, load: () => Promise<{ value: T, seconds: number }>) => Promise<T>,
 *   drop: (key: string) => void,
 *   clear: () => void
 * }}
 */
export function createSharedCache() {
  const cache = new Map()
  // The load each key has under way, so users who arrive together share it
  const inFlight = new Map()
  // Goes up whenever a key is dropped, so a load that started before the drop
  // can't put its out-of-date value back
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
      // Not deleted if a drop has already cleared it, or another load replaced it
      if (inFlight.get(key) === pending) {
        inFlight.delete(key)
      }
    }
  }

  return {
    /**
     * @param {string} key
     * @param {() => Promise<{ value: unknown, seconds: number }>} load - how
     * to load the value, and for how many seconds it may be kept (0: not kept)
     */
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
          // The failure may be the first user's (their token, their timeout),
          // so this user asks for themselves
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
