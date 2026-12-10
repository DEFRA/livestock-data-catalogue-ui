import convict from 'convict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import convictFormatWithValidator from 'convict-format-with-validator'

import {
  findBackendApiProblems,
  findEnvironmentProblems,
  findTimeLimitProblems,
  maxSessionAbsoluteTtlMs
} from './start-up-checks.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const fourHoursMs = 14400000
const oneSecondMs = 1000
const tenMinutesMs = 600000
const oneWeekMs = 604800000
const minimumCookiePasswordLength = 32
const fiveSeconds = 5000
const oneMinuteMs = 60000
const fiveMinutesSeconds = 300
const oneHourSeconds = 3600
// WCAG 2.2.1 (Timing Adjustable) asks for at least 20 seconds to answer a
// warning; the timeout warning opens 2 minutes before the idle limit
const minimumWarningSeconds = 20
const defaultWarningSeconds = 120
const maxWarningSeconds = 600

// The service's own name, used for its Redis key prefix and cookie name
const serviceName = 'livestock-data-catalogue-ui'

// Lets the service start locally without an App Registration. Sign-in cannot
// complete with it, and production refuses to start without real values.
const placeholderEntraId = '00000000-0000-0000-0000-000000000000'
const guidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const scopeNamePattern = /^[A-Za-z0-9_.-]{1,64}$/
// An address on example.gov.uk, a made-up domain, so it is never a real mailbox
const placeholderFeedbackEmail = 'feedback@example.gov.uk'

const isProduction = process.env.NODE_ENV === 'production'
const isTest = process.env.NODE_ENV === 'test'
const isDevelopment = process.env.NODE_ENV === 'development'

function guidFormat(value) {
  if (!guidPattern.test(value)) {
    throw new Error('must be a GUID, like 00000000-0000-0000-0000-000000000000')
  }
}

function scopeNameFormat(value) {
  if (!scopeNamePattern.test(value)) {
    throw new Error(
      'must be a single scope name of letters, numbers, dots, dashes or underscores'
    )
  }
}

function wholeSecondsFormat(value) {
  if (!Number.isInteger(value) || value <= 0 || value % oneSecondMs !== 0) {
    throw new Error(
      'must be a whole number of seconds above 0, written in milliseconds'
    )
  }
}

/**
 * A convict format for a whole number in a range, so a setting can never be
 * zero, negative, a fraction or so large it switches a protection off.
 * @param {number} minimum
 * @param {number} maximum
 * @returns {(value: unknown) => void}
 */
function wholeNumberBetween(minimum = 0, maximum = Number.MAX_SAFE_INTEGER) {
  return (value) => {
    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < minimum ||
      value > maximum
    ) {
      throw new Error(`must be a whole number from ${minimum} to ${maximum}`)
    }
  }
}

function cookiePasswordFormat(value) {
  if (typeof value !== 'string' || value.length < minimumCookiePasswordLength) {
    throw new Error(
      `must be at least ${minimumCookiePasswordLength} characters long`
    )
  }
}

convict.addFormats(convictFormatWithValidator)

export const config = convict({
  serviceVersion: {
    doc: 'The service version, this variable is injected into your docker container in CDP environments',
    format: String,
    nullable: true,
    default: null,
    env: 'SERVICE_VERSION'
  },
  host: {
    doc: 'The IP address to bind',
    format: 'ipaddress',
    default: '0.0.0.0',
    env: 'HOST'
  },
  port: {
    doc: 'The port to bind.',
    format: 'port',
    default: 3000,
    env: 'PORT'
  },
  staticCacheTimeout: {
    doc: 'Static cache timeout in milliseconds',
    format: Number,
    default: oneWeekMs,
    env: 'STATIC_CACHE_TIMEOUT'
  },
  environment: {
    doc: 'The environment the service runs in: local, or a CDP environment such as dev or prod. CDP sets it. It has no default, and the service refuses to start without it, so a CDP environment can never run with the relaxed local settings by accident',
    format: String,
    nullable: true,
    default: null,
    env: 'ENVIRONMENT'
  },
  serviceName: {
    doc: 'Applications Service Name',
    format: String,
    default: serviceName
  },
  serviceDisplayName: {
    doc: 'The name of the service on pages, in page titles and in the header. serviceName stays the machine name used in logs, cookie names and cache keys',
    format: String,
    default: 'Livestock Data Catalogue'
  },
  feedbackEmail: {
    doc: "The team mailbox for feedback and for reporting a problem, shown on the support pages. A team mailbox, never a person's address. Required in production, where it is set in cdp-app-config; the placeholder is for local development and tests only",
    format: 'email',
    nullable: true,
    default: isProduction ? null : placeholderFeedbackEmail,
    env: 'FEEDBACK_EMAIL'
  },
  root: {
    doc: 'Project root',
    format: String,
    default: path.resolve(dirname, '../..')
  },
  assetPath: {
    doc: 'Asset path',
    format: String,
    default: '/public',
    env: 'ASSET_PATH'
  },
  isProduction: {
    doc: 'If this application running in the production environment',
    format: Boolean,
    default: isProduction
  },
  isDevelopment: {
    doc: 'If this application running in the development environment',
    format: Boolean,
    default: isDevelopment
  },
  isTest: {
    doc: 'If this application running in the test environment',
    format: Boolean,
    default: isTest
  },
  log: {
    enabled: {
      doc: 'Is logging enabled',
      format: Boolean,
      default: process.env.NODE_ENV !== 'test',
      env: 'LOG_ENABLED'
    },
    level: {
      doc: 'Logging level',
      format: ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'],
      default: 'info',
      env: 'LOG_LEVEL'
    },
    format: {
      doc: 'Format to output logs in.',
      format: ['ecs', 'pino-pretty'],
      default: isProduction ? 'ecs' : 'pino-pretty',
      env: 'LOG_FORMAT'
    },
    redact: {
      doc: 'Log paths to redact',
      format: Array,
      default: isProduction
        ? [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers.referer',
            'res.headers'
          ]
        : [],
      env: 'LOG_REDACT'
    }
  },
  httpProxy: {
    doc: 'HTTP Proxy',
    format: String,
    nullable: true,
    default: null,
    env: 'HTTP_PROXY'
  },
  backendApi: {
    url: {
      doc: "The catalogue backend's address. Whenever ENVIRONMENT isn't local it must be the backend's CDP address, https://livestock-data-catalogue-backend.<ENVIRONMENT>.cdp-int.defra.cloud, and when it is local it must be on this machine (localhost, 127.0.0.1, [::1] or host.docker.internal), so a changed setting can't send users' tokens anywhere else. Required in production",
      format: 'url',
      nullable: true,
      default: isProduction ? null : 'http://localhost:3001',
      env: 'BACKEND_API_URL'
    },
    timeout: {
      doc: 'How long to wait for each call to the backend, in milliseconds. A call that takes longer is stopped',
      format: wholeNumberBetween(1, oneMinuteMs),
      default: fiveSeconds,
      env: 'BACKEND_API_TIMEOUT_MILLISECONDS'
    }
  },
  referenceData: {
    cacheSeconds: {
      doc: "How long the reference lists, and the names of organisations and delivery groups, stay in each instance's memory, shared by every user, in seconds. The backend allows the reference lists 5 minutes (Cache-Control: public, max-age=300), and a list's own Cache-Control can only shorten this",
      format: wholeNumberBetween(1, oneHourSeconds),
      default: fiveMinutesSeconds,
      env: 'REFERENCE_DATA_CACHE_SECONDS'
    }
  },
  userPermissions: {
    cacheSeconds: {
      doc: "How long a user's catalogue roles, read from the backend, stay in their server-side session, in seconds. A role taken away shows in the navigation after this long, and the backend checks every request again",
      format: wholeNumberBetween(1, oneHourSeconds),
      default: fiveMinutesSeconds,
      env: 'USER_PERMISSIONS_CACHE_SECONDS'
    }
  },
  isSecureContextEnabled: {
    doc: 'Enable Secure Context',
    format: Boolean,
    default: isProduction,
    env: 'ENABLE_SECURE_CONTEXT'
  },
  session: {
    absoluteTtl: {
      doc: 'How long a session lasts after sign-in, in milliseconds, however active the user is. Then the user must sign in again. 21 hours by default, and at most 21 hours. Redis never keeps a session past it',
      format: wholeSecondsFormat,
      default: maxSessionAbsoluteTtlMs,
      env: 'SESSION_ABSOLUTE_TTL'
    },
    warningSeconds: {
      doc: 'How long before the idle limit the timeout warning opens, in seconds, and so how long the user has to answer it. At least 20 seconds (WCAG 2.2.1), at most 10 minutes, and at least a minute shorter than SESSION_COOKIE_TTL and SESSION_CACHE_TTL. 2 minutes by default',
      format: wholeNumberBetween(minimumWarningSeconds, maxWarningSeconds),
      default: defaultWarningSeconds,
      env: 'SESSION_WARNING_SECONDS'
    },
    cache: {
      engine: {
        doc: 'backend cache is written to',
        format: ['redis', 'memory'],
        default: isProduction ? 'redis' : 'memory',
        env: 'SESSION_CACHE_ENGINE'
      },
      name: {
        doc: 'server side session cache name',
        format: String,
        default: 'session',
        env: 'SESSION_CACHE_NAME'
      },
      ttl: {
        doc: 'server side session cache ttl',
        format: Number,
        default: fourHoursMs,
        env: 'SESSION_CACHE_TTL'
      }
    },
    cookie: {
      ttl: {
        doc: 'Session cookie ttl',
        format: Number,
        default: fourHoursMs,
        env: 'SESSION_COOKIE_TTL'
      },
      password: {
        doc: 'Password used to encrypt the session, sign-in and sign-in state cookies. At least 32 characters. Required in production',
        format: cookiePasswordFormat,
        nullable: true,
        default: isProduction
          ? null
          : 'the-password-must-be-at-least-32-characters-long',
        env: 'SESSION_COOKIE_PASSWORD',
        sensitive: true
      },
      secure: {
        doc: 'set secure flag on cookie',
        format: Boolean,
        default: isProduction,
        env: 'SESSION_COOKIE_SECURE'
      }
    }
  },
  redis: {
    host: {
      doc: 'Redis cache host',
      format: String,
      default: '127.0.0.1',
      env: 'REDIS_HOST'
    },
    username: {
      doc: 'Redis cache username',
      format: String,
      default: '',
      env: 'REDIS_USERNAME'
    },
    password: {
      doc: 'Redis cache password',
      format: '*',
      default: '',
      sensitive: true,
      env: 'REDIS_PASSWORD'
    },
    keyPrefix: {
      doc: 'Redis cache key prefix name used to isolate the cached results across multiple clients',
      format: String,
      default: `${serviceName}:`,
      env: 'REDIS_KEY_PREFIX'
    },
    useSingleInstanceCache: {
      doc: 'Connect to a single instance of redis instead of a cluster.',
      format: Boolean,
      default: !isProduction,
      env: 'USE_SINGLE_INSTANCE_CACHE'
    },
    useTLS: {
      doc: 'Connect to redis using TLS',
      format: Boolean,
      default: isProduction,
      env: 'REDIS_TLS'
    }
  },
  nunjucks: {
    watch: {
      doc: 'Reload templates when they are changed.',
      format: Boolean,
      default: isDevelopment
    },
    noCache: {
      doc: 'Use a cache and recompile templates each time',
      format: Boolean,
      default: isDevelopment
    }
  },
  tracing: {
    header: {
      doc: 'Which header to track',
      format: String,
      default: 'x-cdp-request-id',
      env: 'TRACING_HEADER'
    }
  },
  auth: {
    tenantId: {
      doc: 'Microsoft Entra ID tenant (directory) ID. Required in production',
      format: guidFormat,
      nullable: true,
      default: isProduction ? null : placeholderEntraId,
      env: 'ENTRA_TENANT_ID'
    },
    clientId: {
      doc: "Application (client) ID of this service's own Entra ID App Registration. The backend checks it as the azp claim. Required in production",
      format: guidFormat,
      nullable: true,
      default: isProduction ? null : placeholderEntraId,
      env: 'ENTRA_CLIENT_ID'
    },
    apiClientId: {
      doc: "Application (client) ID of the backend API's Entra ID App Registration, which exposes the API scope. Required in production",
      format: guidFormat,
      nullable: true,
      default: isProduction ? null : placeholderEntraId,
      env: 'ENTRA_API_CLIENT_ID'
    },
    apiScope: {
      doc: "Name of the API scope the backend API's App Registration exposes, requested as api://<API client ID>/<scope>",
      format: scopeNameFormat,
      default: 'access_as_user',
      env: 'ENTRA_API_SCOPE'
    },
    externalBaseUrl: {
      doc: 'Public address of this service, used to build the sign-in callback and signed-out addresses. Required in production',
      format: 'url',
      nullable: true,
      default: isProduction ? null : 'http://localhost:3000',
      env: 'APP_BASE_URL'
    },
    responseMode: {
      doc: 'How Entra ID returns the sign-in response: form_post (a form POST, used when deployed) or query (in the query string, used locally)',
      format: ['form_post', 'query'],
      default: isProduction ? 'form_post' : 'query',
      env: 'ENTRA_RESPONSE_MODE'
    },
    tokenProvider: {
      doc: 'Where the federated credential token comes from: web-identity (AWS STS web identity) or mock (local development only, refused in production)',
      format: ['web-identity', 'mock'],
      default: isProduction ? 'web-identity' : 'mock',
      env: 'ENTRA_TOKEN_PROVIDER'
    },
    federatedCredentialAudience: {
      doc: 'Audience of the AWS STS web identity token. Must match the audience on the federated credential in the App Registration',
      format: String,
      default: 'api://AzureADTokenExchange',
      env: 'ENTRA_FEDERATED_CREDENTIAL_AUDIENCE'
    },
    stateTtl: {
      doc: 'How long the state kept before sign-in lasts, in milliseconds: the sign-in state cookie and the page the user asked for. Anyone can create it without signing in, so it is short. 10 minutes by default, and at most 1 hour',
      format: wholeSecondsFormat,
      default: tenMinutesMs,
      env: 'SIGN_IN_STATE_TTL'
    },
    stateCookie: {
      isSecure: {
        doc: 'Only send the sign-in state cookie over HTTPS',
        format: Boolean,
        default: isProduction,
        env: 'ENTRA_STATE_COOKIE_SECURE'
      },
      isSameSite: {
        doc: 'SameSite setting of the sign-in state cookie. None lets the browser send it with the form Entra ID posts back from its own site',
        format: ['None', 'Lax'],
        default: isProduction ? 'None' : 'Lax',
        env: 'ENTRA_STATE_COOKIE_SAME_SITE'
      }
    },
    sessionCookieName: {
      doc: 'Name of the cookie that keeps a user signed in',
      format: String,
      default: `${encodeURIComponent(serviceName)}_auth`
    }
  }
})

config.validate({ allowed: 'strict' })

/**
 * Lists what stops the sign-in and session settings being used in production.
 * Names the variables only, never their values.
 * @param {import('convict').Config<*>} appConfig - the validated config
 * @returns {string[]} problems, empty when the settings are safe
 */
function findProductionProblems(appConfig) {
  const authConfig = appConfig.get('auth')
  const problems = []
  const requiredVariables = {
    ENTRA_TENANT_ID: authConfig.tenantId,
    ENTRA_CLIENT_ID: authConfig.clientId,
    ENTRA_API_CLIENT_ID: authConfig.apiClientId,
    APP_BASE_URL: authConfig.externalBaseUrl,
    SESSION_COOKIE_PASSWORD: appConfig.get('session.cookie.password'),
    BACKEND_API_URL: appConfig.get('backendApi.url'),
    FEEDBACK_EMAIL: appConfig.get('feedbackEmail')
  }

  for (const [variable, value] of Object.entries(requiredVariables)) {
    if (!value) {
      problems.push(`${variable} is not set`)
    }
  }

  if (
    authConfig.externalBaseUrl &&
    !authConfig.externalBaseUrl.startsWith('https://')
  ) {
    problems.push('APP_BASE_URL must start with https://')
  }

  if (authConfig.tokenProvider === 'mock') {
    problems.push('ENTRA_TOKEN_PROVIDER must not be mock')
  }

  if (
    appConfig.get('feedbackEmail')?.toLowerCase() === placeholderFeedbackEmail
  ) {
    problems.push('FEEDBACK_EMAIL must not be the placeholder address')
  }

  if (!appConfig.get('session.cookie.secure')) {
    problems.push('SESSION_COOKIE_SECURE must be true')
  }

  if (!authConfig.stateCookie.isSecure) {
    problems.push('ENTRA_STATE_COOKIE_SECURE must be true')
  }

  return problems
}

// A set, because a setting can fail more than one check with the same wording
const startUpProblems = [
  ...new Set([
    ...findEnvironmentProblems(config),
    ...findBackendApiProblems(config),
    ...findTimeLimitProblems(config),
    ...(config.get('isProduction') ? findProductionProblems(config) : [])
  ])
]
if (startUpProblems.length > 0) {
  const scope = config.get('isProduction') ? ' for production' : ''
  throw new Error(
    `Configuration is not valid${scope}: ${startUpProblems.join('; ')}`
  )
}
