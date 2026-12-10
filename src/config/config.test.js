import { vi } from 'vitest'

const fakeTenantId = '00000000-0000-0000-0000-00000000000a'
const fakeClientId = '00000000-0000-0000-0000-00000000000b'
const fakeApiClientId = '00000000-0000-0000-0000-00000000000c'
const fakeCookiePassword = 'fake-cookie-password-that-is-32-characters-plus'
const fakeFeedbackEmail = 'team-mailbox@example.gov.uk'
const placeholderFeedbackEmail = 'feedback@example.gov.uk'
const devBackendAddress =
  'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud'

function stubProductionEnv(overrides = {}) {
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

describe('#config authentication settings', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  describe('In production', () => {
    test('starts with the Entra ID values set', async () => {
      stubProductionEnv()

      const config = await loadConfig()

      expect(config.get('auth')).toMatchObject({
        tenantId: fakeTenantId,
        clientId: fakeClientId,
        apiClientId: fakeApiClientId,
        apiScope: 'access_as_user',
        externalBaseUrl: 'https://livestock-data-catalogue-ui.example',
        responseMode: 'form_post',
        tokenProvider: 'web-identity',
        federatedCredentialAudience: 'api://AzureADTokenExchange',
        stateCookie: { isSecure: true, isSameSite: 'None' }
      })
    })

    test.each([
      ['ENTRA_TENANT_ID', 'ENTRA_TENANT_ID is not set'],
      ['ENTRA_CLIENT_ID', 'ENTRA_CLIENT_ID is not set'],
      ['ENTRA_API_CLIENT_ID', 'ENTRA_API_CLIENT_ID is not set'],
      ['APP_BASE_URL', 'APP_BASE_URL is not set'],
      ['FEEDBACK_EMAIL', 'FEEDBACK_EMAIL is not set']
    ])(
      'refuses to start when %s is missing',
      async (variable, expectedProblem) => {
        stubProductionEnv({ [variable]: undefined })

        await expect(loadConfig()).rejects.toThrow(expectedProblem)
      }
    )

    test('refuses to start with the mock token provider', async () => {
      stubProductionEnv({ ENTRA_TOKEN_PROVIDER: 'mock' })

      await expect(loadConfig()).rejects.toThrow(
        'ENTRA_TOKEN_PROVIDER must not be mock'
      )
    })

    test('refuses to start with the placeholder feedback address', async () => {
      stubProductionEnv({ FEEDBACK_EMAIL: placeholderFeedbackEmail })

      await expect(loadConfig()).rejects.toThrow(
        'FEEDBACK_EMAIL must not be the placeholder address'
      )
    })

    test('refuses the placeholder feedback address in any letter case, without printing the address', async () => {
      stubProductionEnv({ FEEDBACK_EMAIL: 'Feedback@Example.GOV.uk' })

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toContain(
        'FEEDBACK_EMAIL must not be the placeholder address'
      )
      expect(error.message).not.toMatch(/feedback@/i)
    })

    test('reads the feedback address from the environment, with no placeholder', async () => {
      stubProductionEnv()

      const config = await loadConfig()

      expect(config.get('feedbackEmail')).toBe(fakeFeedbackEmail)
    })

    test('refuses to start without a cookie password of its own', async () => {
      stubProductionEnv({ SESSION_COOKIE_PASSWORD: undefined })

      await expect(loadConfig()).rejects.toThrow(
        'SESSION_COOKIE_PASSWORD is not set'
      )
    })

    test.each([
      ['SESSION_COOKIE_SECURE', 'SESSION_COOKIE_SECURE must be true'],
      ['ENTRA_STATE_COOKIE_SECURE', 'ENTRA_STATE_COOKIE_SECURE must be true']
    ])(
      'refuses to start when %s lets cookies go over HTTP',
      async (variable, expectedProblem) => {
        stubProductionEnv({ [variable]: 'false' })

        await expect(loadConfig()).rejects.toThrow(expectedProblem)
      }
    )

    test('refuses to start when the service address does not use HTTPS', async () => {
      stubProductionEnv({ APP_BASE_URL: 'http://livestock.example' })

      await expect(loadConfig()).rejects.toThrow(
        'APP_BASE_URL must start with https://'
      )
    })

    test('lists every problem without printing secret values', async () => {
      stubProductionEnv({
        ENTRA_TENANT_ID: undefined,
        ENTRA_CLIENT_ID: undefined,
        ENTRA_API_CLIENT_ID: undefined,
        ENTRA_TOKEN_PROVIDER: 'mock'
      })

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toBe(
        'Configuration is not valid for production: ENTRA_TENANT_ID is not set; ENTRA_CLIENT_ID is not set; ENTRA_API_CLIENT_ID is not set; ENTRA_TOKEN_PROVIDER must not be mock'
      )
      expect(error.message).not.toContain(fakeCookiePassword)
    })
  })

  describe('Start-up checks on the environment and log settings', () => {
    const fakeLogRedact = 'req.headers.fake-secret-path'

    test('refuses to start without ENVIRONMENT', async () => {
      stubProductionEnv({ ENVIRONMENT: undefined })

      await expect(loadConfig()).rejects.toThrow('ENVIRONMENT is not set')
    })

    test('refuses to start with an empty ENVIRONMENT', async () => {
      stubProductionEnv({ ENVIRONMENT: '' })

      await expect(loadConfig()).rejects.toThrow('ENVIRONMENT is not set')
    })

    test('refuses to start without ENVIRONMENT even when NODE_ENV is not production', async () => {
      vi.stubEnv('ENVIRONMENT', undefined)

      await expect(loadConfig()).rejects.toThrow('ENVIRONMENT is not set')
    })

    test('starts in a CDP environment with safe log settings', async () => {
      stubProductionEnv()

      const config = await loadConfig()

      expect(config.get('environment')).toBe('dev')
      expect(config.get('log')).toMatchObject({
        enabled: true,
        level: 'info',
        format: 'ecs'
      })
    })

    test('redacts the authorization, cookie and referer headers and the response headers from logs in a CDP environment, because a referer can hold search words', async () => {
      stubProductionEnv()

      const config = await loadConfig()

      expect(config.get('log.redact')).toEqual([
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers.referer',
        'res.headers'
      ])
    })

    test.each(['warn', 'info', 'debug', 'trace'])(
      'starts in a CDP environment with the log level %s',
      async (level) => {
        stubProductionEnv({ LOG_LEVEL: level })

        const config = await loadConfig()

        expect(config.get('log.level')).toBe(level)
      }
    )

    test.each([
      [
        'NODE_ENV is not production',
        { NODE_ENV: 'development' },
        'NODE_ENV must be production'
      ],
      [
        'logging is turned off',
        { LOG_ENABLED: 'false' },
        'LOG_ENABLED must not be false'
      ],
      [
        'the log level is silent',
        { LOG_LEVEL: 'silent' },
        'LOG_LEVEL must be warn, info, debug or trace'
      ],
      [
        'the log level is error',
        { LOG_LEVEL: 'error' },
        'LOG_LEVEL must be warn, info, debug or trace'
      ],
      [
        'the log level is fatal',
        { LOG_LEVEL: 'fatal' },
        'LOG_LEVEL must be warn, info, debug or trace'
      ],
      [
        'the log format is not ECS',
        { LOG_FORMAT: 'pino-pretty' },
        'LOG_FORMAT must be ecs'
      ],
      [
        'LOG_REDACT is set',
        { LOG_REDACT: fakeLogRedact },
        'LOG_REDACT must not be set'
      ]
    ])(
      'refuses to start in a CDP environment when %s',
      async (_scenario, overrides, expectedProblem) => {
        stubProductionEnv(overrides)

        await expect(loadConfig()).rejects.toThrow(expectedProblem)
      }
    )

    test('refuses a CDP environment that is not in production mode, with NODE_ENV=development and ENVIRONMENT=dev', async () => {
      vi.stubEnv('NODE_ENV', 'development')
      vi.stubEnv('ENVIRONMENT', 'dev')
      vi.stubEnv('BACKEND_API_URL', devBackendAddress)

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toBe(
        'Configuration is not valid: NODE_ENV must be production; LOG_FORMAT must be ecs'
      )
    })

    test('names the variables and never prints their values', async () => {
      stubProductionEnv({
        LOG_ENABLED: 'false',
        LOG_LEVEL: 'silent',
        LOG_FORMAT: 'pino-pretty',
        LOG_REDACT: fakeLogRedact
      })

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toBe(
        'Configuration is not valid for production: LOG_ENABLED must not be false; LOG_LEVEL must be warn, info, debug or trace; LOG_FORMAT must be ecs; LOG_REDACT must not be set'
      )
      expect(error.message).not.toContain(fakeLogRedact)
      expect(error.message).not.toContain('silent')
      expect(error.message).not.toContain('pino-pretty')
    })

    test('lets local development turn logging down, because it has no security events to protect', async () => {
      vi.stubEnv('ENVIRONMENT', 'local')
      vi.stubEnv('LOG_ENABLED', 'false')
      vi.stubEnv('LOG_LEVEL', 'silent')
      vi.stubEnv('LOG_FORMAT', 'pino-pretty')
      vi.stubEnv('LOG_REDACT', fakeLogRedact)

      const config = await loadConfig()

      expect(config.get('environment')).toBe('local')
      expect(config.get('log')).toMatchObject({
        enabled: false,
        level: 'silent',
        format: 'pino-pretty',
        redact: [fakeLogRedact]
      })
    })
  })

  describe('In any environment', () => {
    test('uses placeholder Entra ID values and local settings for local development', async () => {
      const config = await loadConfig()

      expect(config.get('auth')).toMatchObject({
        tenantId: '00000000-0000-0000-0000-000000000000',
        clientId: '00000000-0000-0000-0000-000000000000',
        apiClientId: '00000000-0000-0000-0000-000000000000',
        externalBaseUrl: 'http://localhost:3000',
        responseMode: 'query',
        tokenProvider: 'mock',
        stateCookie: { isSecure: false, isSameSite: 'Lax' }
      })
    })

    test('uses the placeholder feedback address for local development and tests, and reads it from FEEDBACK_EMAIL', async () => {
      const config = await loadConfig()

      expect(config.get('feedbackEmail')).toBe(placeholderFeedbackEmail)

      vi.stubEnv('FEEDBACK_EMAIL', fakeFeedbackEmail)
      const configWithAddress = await loadConfig()

      expect(configWithAddress.get('feedbackEmail')).toBe(fakeFeedbackEmail)
    })

    test.each([
      'not an email',
      'feedback@',
      '@example.gov.uk',
      'a@b@example.gov.uk'
    ])(
      'refuses to start with the feedback address %j, which is not an email address',
      async (value) => {
        vi.stubEnv('FEEDBACK_EMAIL', value)

        await expect(loadConfig()).rejects.toThrow('feedbackEmail')
      }
    )

    test('ends sessions 21 hours after sign-in by default, and reads the limit from SESSION_ABSOLUTE_TTL', async () => {
      const config = await loadConfig()

      expect(config.get('session.absoluteTtl')).toBe(21 * 60 * 60 * 1000)

      vi.stubEnv('SESSION_ABSOLUTE_TTL', '3600000')
      const configWithLimit = await loadConfig()

      expect(configWithLimit.get('session.absoluteTtl')).toBe(3600000)
    })

    test.each([
      ['0', 'is zero'],
      ['-1', 'is negative'],
      ['1.5', 'is not a whole number'],
      ['1500', 'is not a whole number of seconds'],
      ['a day', 'is not a number'],
      ['', 'is empty']
    ])(
      'refuses to start with SESSION_ABSOLUTE_TTL set to %j, which %s, so the absolute limit can never be turned off',
      async (value) => {
        vi.stubEnv('SESSION_ABSOLUTE_TTL', value)

        await expect(loadConfig()).rejects.toThrow('session.absoluteTtl')
      }
    )

    test('accepts a SESSION_ABSOLUTE_TTL of exactly 21 hours', async () => {
      vi.stubEnv('SESSION_ABSOLUTE_TTL', String(21 * 60 * 60 * 1000))

      const config = await loadConfig()

      expect(config.get('session.absoluteTtl')).toBe(21 * 60 * 60 * 1000)
    })

    test.each([
      ['a second over 21 hours', '75601000'],
      ['a week', '604800000']
    ])(
      'refuses to start with a SESSION_ABSOLUTE_TTL of %s, naming the variable and not the value',
      async (_scenario, value) => {
        vi.stubEnv('SESSION_ABSOLUTE_TTL', value)

        const error = await loadConfig().catch((loadError) => loadError)

        expect(error.message).toBe(
          'Configuration is not valid: SESSION_ABSOLUTE_TTL must be at most 21 hours'
        )
        expect(error.message).not.toContain(value)
      }
    )

    test('warns 2 minutes before the idle limit by default, and reads the time from SESSION_WARNING_SECONDS', async () => {
      const config = await loadConfig()

      expect(config.get('session.warningSeconds')).toBe(120)

      vi.stubEnv('SESSION_WARNING_SECONDS', '60')
      const configWithTime = await loadConfig()

      expect(configWithTime.get('session.warningSeconds')).toBe(60)
    })

    test.each([
      ['0', 'is zero'],
      ['19', 'gives less than the 20 seconds WCAG 2.2.1 asks for'],
      ['-1', 'is negative'],
      ['90.5', 'is not a whole number'],
      ['601', 'is more than 10 minutes'],
      ['two minutes', 'is not a number'],
      ['', 'is empty']
    ])(
      'refuses to start with SESSION_WARNING_SECONDS set to %j, which %s',
      async (value) => {
        vi.stubEnv('SESSION_WARNING_SECONDS', value)

        await expect(loadConfig()).rejects.toThrow('session.warningSeconds')
      }
    )

    test('accepts a SESSION_WARNING_SECONDS of exactly 20 seconds', async () => {
      vi.stubEnv('SESSION_WARNING_SECONDS', '20')

      const config = await loadConfig()

      expect(config.get('session.warningSeconds')).toBe(20)
    })

    test.each([
      ['SESSION_COOKIE_TTL', 'SESSION_COOKIE_TTL', '120000'],
      ['SESSION_CACHE_TTL', 'SESSION_CACHE_TTL', '120000'],
      [
        'SESSION_COOKIE_TTL, less than a minute longer than the warning',
        'SESSION_COOKIE_TTL',
        '179000'
      ]
    ])(
      'refuses to start when the warning is not at least a minute shorter than the idle limit set by %s, naming the variables and not the values',
      async (_name, variable, value) => {
        vi.stubEnv(variable, value)

        const error = await loadConfig().catch((loadError) => loadError)

        expect(error.message).toBe(
          'Configuration is not valid: SESSION_WARNING_SECONDS must be at least 1 minute shorter than SESSION_COOKIE_TTL and SESSION_CACHE_TTL'
        )
        expect(error.message).not.toContain(value)
      }
    )

    test('accepts an idle limit more than a minute longer than the warning', async () => {
      vi.stubEnv('SESSION_COOKIE_TTL', '181000')

      const config = await loadConfig()

      expect(config.get('session.cookie.ttl')).toBe(181000)
    })

    test('keeps the state kept before sign-in for 10 minutes by default, and reads the time from SIGN_IN_STATE_TTL', async () => {
      const config = await loadConfig()

      expect(config.get('auth.stateTtl')).toBe(10 * 60 * 1000)

      vi.stubEnv('SIGN_IN_STATE_TTL', '300000')
      const configWithTime = await loadConfig()

      expect(configWithTime.get('auth.stateTtl')).toBe(300000)
    })

    test.each(['0', '-1', '1.5', '1500', 'ten minutes', ''])(
      'refuses to start with SIGN_IN_STATE_TTL set to %j, so the state can never be kept for ever',
      async (value) => {
        vi.stubEnv('SIGN_IN_STATE_TTL', value)

        await expect(loadConfig()).rejects.toThrow('auth.stateTtl')
      }
    )

    test('accepts a SIGN_IN_STATE_TTL of exactly 1 hour', async () => {
      vi.stubEnv('SIGN_IN_STATE_TTL', '3600000')

      const config = await loadConfig()

      expect(config.get('auth.stateTtl')).toBe(3600000)
    })

    test.each([
      ['a second over 1 hour', '3601000'],
      ['a day', '86400000']
    ])(
      'refuses to start with a SIGN_IN_STATE_TTL of %s, naming the variable and not the value',
      async (_scenario, value) => {
        vi.stubEnv('SIGN_IN_STATE_TTL', value)

        const error = await loadConfig().catch((loadError) => loadError)

        expect(error.message).toBe(
          'Configuration is not valid: SIGN_IN_STATE_TTL must be at most 1 hour'
        )
        expect(error.message).not.toContain(value)
      }
    )

    test('lists both time settings when both are too long, in production too', async () => {
      stubProductionEnv({
        SESSION_ABSOLUTE_TTL: '90000000',
        SIGN_IN_STATE_TTL: '7200000'
      })

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toBe(
        'Configuration is not valid for production: SESSION_ABSOLUTE_TTL must be at most 21 hours; SIGN_IN_STATE_TTL must be at most 1 hour'
      )
    })

    test('names the service once, for its log name, Redis key prefix and sign-in cookie', async () => {
      const config = await loadConfig()

      expect(config.get('serviceName')).toBe('livestock-data-catalogue-ui')
      expect(config.get('serviceDisplayName')).toBe('Livestock Data Catalogue')
      expect(config.get('redis.keyPrefix')).toBe('livestock-data-catalogue-ui:')
      expect(config.get('auth.sessionCookieName')).toBe(
        'livestock-data-catalogue-ui_auth'
      )
    })

    test.each([
      ['ENTRA_TENANT_ID', 'contoso.example/../../evil', 'auth.tenantId'],
      ['ENTRA_CLIENT_ID', 'not-a-guid', 'auth.clientId'],
      ['ENTRA_API_CLIENT_ID', 'not-a-guid', 'auth.apiClientId'],
      [
        'ENTRA_API_CLIENT_ID',
        'api://00000000-0000-0000-0000-00000000000c',
        'auth.apiClientId'
      ],
      ['ENTRA_API_SCOPE', 'access_as_user openid', 'auth.apiScope'],
      ['ENTRA_TOKEN_PROVIDER', 'client-secret', 'auth.tokenProvider'],
      ['APP_BASE_URL', 'not a url', 'auth.externalBaseUrl']
    ])(
      'refuses to start with %s in the wrong format',
      async (variable, value, configKey) => {
        vi.stubEnv(variable, value)

        await expect(loadConfig()).rejects.toThrow(configKey)
      }
    )

    test('rejects a session cookie password shorter than 32 characters without printing it', async () => {
      vi.stubEnv('SESSION_COOKIE_PASSWORD', 'too-short-fake-password')

      const error = await loadConfig().catch((loadError) => loadError)

      expect(error.message).toContain('session.cookie.password')
      expect(error.message).not.toContain('too-short-fake-password')
    })
  })
})
