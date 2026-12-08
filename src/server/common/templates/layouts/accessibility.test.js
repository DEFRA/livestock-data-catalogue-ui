import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { catalogueHandlers } from '#/test-helpers/catalogue-stubs.js'

const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: 'fake-access-token'
  }
}

// Every page the layout, branding and support page work touches. Pages that
// later pull requests add join this list, or use the helper in their own tests.
const pages = [
  { name: 'the home page', url: '/', needsSignIn: true },
  { name: 'the cookies page', url: '/cookies' },
  { name: 'the privacy notice', url: '/privacy' },
  { name: 'the accessibility statement', url: '/accessibility-statement' },
  { name: 'the report a problem page', url: '/report-a-problem' },
  { name: 'the signed out page', url: '/auth/signed-out' },
  { name: 'the timed out page', url: '/auth/timed-out' },
  { name: 'the sign out page', url: '/auth/sign-out' },
  { name: 'the page not found page', url: '/no-such-page', expected: 404 }
]

describe('Accessibility checks with axe (WCAG 2.2 AA)', () => {
  beforeEach(() => {
    stubBackend(catalogueHandlers())
  })

  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  describe.each([
    ['someone who is not signed in', undefined],
    ['someone who is signed in', signedIn]
  ])('For %s', (_who, auth) => {
    test.each(pages.filter(({ needsSignIn }) => auth || !needsSignIn))(
      'Should have no problems axe can find on $name',
      async ({ url, expected = statusCodes.ok }) => {
        const response = await server.inject({ method: 'GET', url, auth })

        expect(response.statusCode).toBe(expected)
        await expectNoAccessibilityViolations(response.payload)
      }
    )
  })
})
