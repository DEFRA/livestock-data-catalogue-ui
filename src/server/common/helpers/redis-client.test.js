import { vi } from 'vitest'

import { Cluster, Redis } from 'ioredis'

import { config } from '#/config/config.js'
import { buildRedisClient } from './redis-client.js'

const mockLogger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }))

vi.mock('./logging/logger.js', () => ({ createLogger: () => mockLogger }))

vi.mock('ioredis', () => ({
  ...vi.importActual('ioredis'),
  Cluster: vi.fn(function () {
    return { on: vi.fn() }
  }),
  Redis: vi.fn(function () {
    return { on: vi.fn() }
  })
}))

// The handlers the client was given, by event name
function handlersOf(client) {
  return Object.fromEntries(client.on.mock.calls)
}

describe('#buildRedisClient', () => {
  describe('When Redis Single InstanceCache is requested', () => {
    beforeEach(() => {
      buildRedisClient(config.get('redis'))
    })

    test('Should instantiate a single Redis client', () => {
      expect(Redis).toHaveBeenCalledWith({
        db: 0,
        enableReadyCheck: false,
        host: '127.0.0.1',
        keyPrefix: 'livestock-data-catalogue-ui:',
        port: 6379
      })
    })
  })

  describe('When a single Redis instance needs a user name, password and TLS', () => {
    test('Should send the credentials and use TLS', () => {
      buildRedisClient({
        ...config.get('redis'),
        useTLS: true,
        username: 'user',
        password: 'pass'
      })

      expect(Redis).toHaveBeenCalledWith(
        expect.objectContaining({ username: 'user', password: 'pass', tls: {} })
      )
    })
  })

  describe('When a Redis Cluster is requested', () => {
    beforeEach(() => {
      buildRedisClient({
        ...config.get('redis'),
        useSingleInstanceCache: false,
        useTLS: true,
        username: 'user',
        password: 'pass'
      })
    })

    test('Should instantiate a Redis Cluster client', () => {
      expect(Cluster).toHaveBeenCalledWith(
        [{ host: '127.0.0.1', port: 6379 }],
        {
          dnsLookup: expect.any(Function),
          keyPrefix: 'livestock-data-catalogue-ui:',
          redisOptions: {
            db: 0,
            enableReadyCheck: false,
            password: 'pass',
            tls: {},
            username: 'user'
          },
          slotsRefreshTimeout: 10000
        }
      )
    })

    test('Should look up Redis nodes by the address it was given, not by DNS', () => {
      const [, options] = Cluster.mock.calls[0]
      const callback = vi.fn()

      options.dnsLookup('fake-node.example', callback)

      expect(callback).toHaveBeenCalledWith(null, 'fake-node.example')
    })
  })

  describe('Logging', () => {
    test('Should log when it connects to Redis', () => {
      const client = buildRedisClient(config.get('redis'))

      handlersOf(client).connect()

      expect(mockLogger.info).toHaveBeenCalledWith('Connected to Redis server')
    })

    test('Should log a connection error, with its message', () => {
      const client = buildRedisClient(config.get('redis'))

      handlersOf(client).error(new Error('fake connection refused'))

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Redis connection error Error: fake connection refused'
      )
    })
  })
})
