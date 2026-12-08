import { vi } from 'vitest'

const fakeTenantId = '00000000-0000-0000-0000-00000000000a'
const fakeClientId = '00000000-0000-0000-0000-00000000000b'
const fakeApiClientId = '00000000-0000-0000-0000-00000000000c'
const fakeCookiePassword = 'fake-cookie-password-that-is-32-characters-plus'
const fakeFeedbackEmail = 'team-mailbox@example.gov.uk'
const devBackendAddress =
  'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud'
const otherHost = 'https://backend.example.com'
const problemWording =
  'BACKEND_API_URL must be the backend CDP address for this environment: https://livestock-data-catalogue-backend.<ENVIRONMENT>.cdp-int.defra.cloud'

function stubCdpEnv(overrides = {}) {
  const env = {
    NODE_ENV: 'production',
    ENVIRONMENT: 'dev',
    ENTRA_TENANT_ID: fakeTenantId,
    ENTRA_CLIENT_ID: fakeClientId,
    ENTRA_API_CLIENT_ID: fakeApiClientId,
    APP_BASE_URL: 'https://livestock-data-catalogue-ui.example',
    SESSION_COOKIE_PASSWORD: fakeCookiePassword,
    BACKEND_API_URL: devBackendAddress,
    FEEDBACK_EMAIL: fakeFeedbackEmail,
    ...overrides
  }
  for (const [name, value] of Object.entries(env)) {
    vi.stubEnv(name, value)
  }
}

async function loadConfig() {
  vi.resetModules()
  const { config } = await import('./config.js')
  return config
}

describe('#config backend API settings', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  describe('Locally', () => {
    test('uses the local backend, a 5 second timeout and 5 minute caches by default', async () => {
      const config = await loadConfig()

      expect(config.get('backendApi')).toEqual({
        url: 'http://localhost:3001',
        timeout: 5000
      })
      expect(config.get('referenceData.cacheSeconds')).toBe(300)
      expect(config.get('userPermissions.cacheSeconds')).toBe(300)
    })

    test('reads every setting from its environment variable', async () => {
      vi.stubEnv('BACKEND_API_URL', 'http://host.docker.internal:3001')
      vi.stubEnv('BACKEND_API_TIMEOUT_MILLISECONDS', '2500')
      vi.stubEnv('REFERENCE_DATA_CACHE_SECONDS', '60')
      vi.stubEnv('USER_PERMISSIONS_CACHE_SECONDS', '120')

      const config = await loadConfig()

      expect(config.get('backendApi')).toEqual({
        url: 'http://host.docker.internal:3001',
        timeout: 2500
      })
      expect(config.get('referenceData.cacheSeconds')).toBe(60)
      expect(config.get('userPermissions.cacheSeconds')).toBe(120)
    })

    test.each([
      'http://localhost:3001',
      'http://LOCALHOST:3001',
      'https://localhost',
      'http://127.0.0.1:3001',
      'http://[::1]:3001',
      'http://host.docker.internal:3001'
    ])('accepts the address %s, which is on this machine', async (address) => {
      vi.stubEnv('BACKEND_API_URL', address)

      const config = await loadConfig()

      expect(new URL(config.get('backendApi.url')).hostname).toMatch(
        /^(localhost|127\.0\.0\.1|\[::1\]|host\.docker\.internal)$/
      )
    })

    test.each([
      ['another host', otherHost],
      ['a Compose service name', 'http://backend:3001'],
      ['another address on the network', 'http://192.168.1.20:3001'],
      ['the CDP address', devBackendAddress],
      [
        'a host that only starts with localhost',
        'http://localhost.example.com'
      ],
      ['a host that ends with localhost', 'http://notlocalhost:3001'],
      [
        'a local name before a real host',
        'http://localhost@backend.example.com'
      ],
      [
        'a local address as a user name',
        'http://127.0.0.1:x@backend.example.com'
      ],
      ['a local name in the path', 'http://backend.example.com/localhost'],
      ['0.0.0.0', 'http://0.0.0.0:3001']
    ])(
      'refuses to start with %s, naming the variable and not the address',
      async (_scenario, address) => {
        vi.stubEnv('BACKEND_API_URL', address)

        const error = await loadConfig().catch((loadError) => loadError)

        expect(error.message).toBe(
          'Configuration is not valid: BACKEND_API_URL must be on this machine (localhost, 127.0.0.1, [::1] or host.docker.internal) when ENVIRONMENT is local'
        )
        expect(error.message).not.toContain(address)
      }
    )

    test.each([
      ['BACKEND_API_URL', 'not a url', 'backendApi.url'],
      ['BACKEND_API_TIMEOUT_MILLISECONDS', '0', 'backendApi.timeout'],
      ['BACKEND_API_TIMEOUT_MILLISECONDS', '-1', 'backendApi.timeout'],
      ['BACKEND_API_TIMEOUT_MILLISECONDS', '1.5', 'backendApi.timeout'],
      ['BACKEND_API_TIMEOUT_MILLISECONDS', '60001', 'backendApi.timeout'],
      ['BACKEND_API_TIMEOUT_MILLISECONDS', 'soon', 'backendApi.timeout'],
      ['REFERENCE_DATA_CACHE_SECONDS', '0', 'referenceData.cacheSeconds'],
      ['REFERENCE_DATA_CACHE_SECONDS', '3601', 'referenceData.cacheSeconds'],
      ['USER_PERMISSIONS_CACHE_SECONDS', '0', 'userPermissions.cacheSeconds'],
      ['USER_PERMISSIONS_CACHE_SECONDS', '3601', 'userPermissions.cacheSeconds']
    ])(
      'refuses to start with %s set to %j',
      async (variable, value, configKey) => {
        vi.stubEnv(variable, value)

        await expect(loadConfig()).rejects.toThrow(configKey)
      }
    )
  })

  describe('In a CDP environment', () => {
    test('starts with the backend CDP address for the environment', async () => {
      stubCdpEnv()

      const config = await loadConfig()

      expect(config.get('backendApi.url')).toBe(devBackendAddress)
    })

    test('accepts the address with a trailing slash or capital letters, because they mean the same host', async () => {
      stubCdpEnv({ BACKEND_API_URL: `${devBackendAddress.toUpperCase()}/` })

      const config = await loadConfig()

      expect(config.get('environment')).toBe('dev')
    })

    test('accepts the address of the environment it runs in, such as perf-test', async () => {
      stubCdpEnv({
        ENVIRONMENT: 'perf-test',
        BACKEND_API_URL:
          'https://livestock-data-catalogue-backend.perf-test.cdp-int.defra.cloud'
      })

      const config = await loadConfig()

      expect(config.get('environment')).toBe('perf-test')
    })

    test.each([
      ['another host', otherHost],
      [
        'the address of another environment',
        'https://livestock-data-catalogue-backend.test.cdp-int.defra.cloud'
      ],
      [
        'a different service in the same environment',
        'https://livestock-data-catalogue-ui.dev.cdp-int.defra.cloud'
      ],
      [
        'plain HTTP',
        'http://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud'
      ],
      ['localhost', 'http://localhost:3001'],
      [
        'a port',
        'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud:8443'
      ],
      [
        'a path',
        'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud/v1'
      ],
      [
        'a query',
        'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud/?a=b'
      ],
      [
        'credentials in front of the host',
        'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud@backend.example.com'
      ],
      [
        'the CDP address as a user name',
        'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud:x@backend.example.com'
      ],
      [
        'a host that only starts with the CDP address',
        'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud.example.com'
      ]
    ])(
      'refuses to start with %s, without printing the address',
      async (_scenario, address) => {
        stubCdpEnv({ BACKEND_API_URL: address })

        const error = await loadConfig().catch((loadError) => loadError)

        expect(error.message).toBe(
          `Configuration is not valid for production: ${problemWording}`
        )
        expect(error.message).not.toContain(address)
      }
    )

    test('refuses to start without BACKEND_API_URL, naming it once', async () => {
      stubCdpEnv({ BACKEND_API_URL: undefined })

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toBe(
        'Configuration is not valid for production: BACKEND_API_URL is not set'
      )
    })

    test('refuses an environment name that could change the host', async () => {
      stubCdpEnv({
        ENVIRONMENT: 'dev.example.com/#',
        BACKEND_API_URL:
          'https://livestock-data-catalogue-backend.dev.example.com/#.cdp-int.defra.cloud'
      })

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toContain(
        'ENVIRONMENT must be lower case letters, numbers and hyphens'
      )
    })

    test('refuses a backend address outside local even when NODE_ENV is not production', async () => {
      stubCdpEnv({ NODE_ENV: 'development', BACKEND_API_URL: otherHost })

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toContain(problemWording)
    })
  })

  describe('In production with ENVIRONMENT=local', () => {
    test('still needs BACKEND_API_URL, because production has no local default', async () => {
      stubCdpEnv({ ENVIRONMENT: 'local', BACKEND_API_URL: undefined })

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toContain('BACKEND_API_URL is not set')
    })
  })
})
