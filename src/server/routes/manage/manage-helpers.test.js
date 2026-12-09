import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { manageAddress, manageDataAssetAddress } from './manage-paths.js'
import {
  rememberDraftAgain,
  rememberManageMessage,
  takeDraftAgain,
  takeManageMessage
} from './manage-message.js'
import { mayHaveSaved, mayNotHaveSavedPage } from './manage-problem.js'
import { refusalPage } from './manage-refusal.js'

describe('#manageDataAssetAddress', () => {
  test('Should build the manage address, and the address of a page after it', () => {
    expect(manageDataAssetAddress('DA11111')).toBe(
      '/manage/data-assets/DA11111'
    )
    expect(manageDataAssetAddress('DA11111', 'review', 'record')).toBe(
      '/manage/data-assets/DA11111/review/record'
    )
    expect(manageAddress).toBe('/manage/data-assets')
  })

  test.each([
    'da11111',
    'DA1111',
    'DA1111I',
    'DA11111/../x',
    '../x',
    '',
    undefined,
    null,
    42
  ])(
    'Should refuse the identifier %j, so nothing else becomes part of an address',
    (identifier) => {
      expect(() => manageDataAssetAddress(identifier)).toThrow(TypeError)
    }
  )
})

describe('The message for the next page', () => {
  function fakeRequest() {
    const store = new Map()
    return {
      yar: {
        set: (key, value) => store.set(key, value),
        get: (key, clear) => {
          const value = store.get(key)
          if (clear) {
            store.delete(key)
          }
          return value
        }
      }
    }
  }

  test('Should give the message once, then forget it', () => {
    const request = fakeRequest()
    rememberManageMessage(
      request,
      'Data asset created. Its identifier is DA11111'
    )

    expect(takeManageMessage(request)).toBe(
      'Data asset created. Its identifier is DA11111'
    )
    expect(takeManageMessage(request)).toBeNull()
  })

  test('Should give nothing when there is no message, or when what is kept is not text', () => {
    const request = fakeRequest()
    expect(takeManageMessage(request)).toBeNull()

    request.yar.set('manageMessage', { text: 'not a string' })
    expect(takeManageMessage(request)).toBeNull()
  })

  test('Should give the "draft again" notice once, with the title, then forget it, and keep it apart from the success message', () => {
    const request = fakeRequest()
    rememberManageMessage(request, 'Data asset created. Its identifier is DA1')
    rememberDraftAgain(request, 'Example Animal Movements')

    expect(takeDraftAgain(request)).toBe(
      'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'
    )
    expect(takeDraftAgain(request)).toBeNull()
    expect(takeManageMessage(request)).toBe(
      'Data asset created. Its identifier is DA1'
    )
  })

  test('Should give no "draft again" notice when there is none, or when what is kept is not text', () => {
    const request = fakeRequest()
    expect(takeDraftAgain(request)).toBeNull()

    request.yar.set('manageDraftAgain', true)
    expect(takeDraftAgain(request)).toBeNull()
  })
})

describe('The pages for a save that may have worked', () => {
  function errorOf(kind, method = 'POST') {
    return new CatalogueApiError({
      kind,
      code: 'CATALOGUE_API_TIMEOUT',
      method
    })
  }

  test.each([
    [errorKinds.unavailable, 'POST', true],
    [errorKinds.invalidResponse, 'POST', true],
    [errorKinds.unavailable, 'GET', false],
    [errorKinds.field, 'POST', false]
  ])(
    'Should say a save of kind %s by %s may have saved: %s',
    (kind, method, expected) => {
      expect(mayHaveSaved(errorOf(kind, method))).toBe(expected)
    }
  )

  test('Should say no for anything that is not an API error', () => {
    expect(mayHaveSaved(new Error('x'))).toBe(false)
    expect(mayHaveSaved(undefined)).toBe(false)
  })

  function show(error) {
    const response = { code: vi.fn(() => response) }
    const request = {
      method: 'post',
      route: { path: '/manage/data-assets/create' },
      logger: { error: vi.fn() }
    }
    const view = vi.fn(() => response)
    mayNotHaveSavedPage(request, { view }, error, 'Check before you try again.')
    return { request, view, response }
  }

  test('Should show the problem page with what to check, and status 503, and log only the code', () => {
    const { request, view, response } = show(errorOf(errorKinds.unavailable))

    expect(view).toHaveBeenCalledWith('error/problem', {
      pageTitle: 'Sorry, there is a problem with the service',
      problemDetail: 'Check before you try again.'
    })
    expect(response.code).toHaveBeenCalledWith(statusCodes.serviceUnavailable)
    const [, message] = request.logger.error.mock.calls[0]
    expect(message).toContain('POST /manage/data-assets/create')
    expect(message).toContain('CATALOGUE_API_TIMEOUT')
  })

  test('Should use status 502 for an answer the UI could not read', () => {
    const { response } = show(errorOf(errorKinds.invalidResponse))

    expect(response.code).toHaveBeenCalledWith(statusCodes.badGateway)
  })
})

describe('#refusalPage', () => {
  test('Should show the explanation and the links to go on, with the status the API gave', () => {
    const response = { code: vi.fn(() => response) }
    const view = vi.fn(() => response)
    const links = [{ text: 'Go on', href: '/manage/data-assets' }]

    refusalPage(
      { view },
      { heading: 'You cannot do it', paragraphs: ['Because.'], links },
      statusCodes.forbidden
    )

    expect(view).toHaveBeenCalledWith('manage/refusal', {
      pageTitle: 'You cannot do it',
      heading: 'You cannot do it',
      paragraphs: ['Because.'],
      list: [],
      closing: [],
      links
    })
    expect(response.code).toHaveBeenCalledWith(statusCodes.forbidden)
  })

  test('Should show a list after the explanation, and more words after the list', () => {
    const response = { code: vi.fn(() => response) }
    const view = vi.fn(() => response)

    refusalPage(
      { view },
      {
        heading: 'x',
        paragraphs: ['Because:'],
        list: ['One', 'Two'],
        closing: ['So.'],
        links: []
      }
    )

    expect(view).toHaveBeenCalledWith(
      'manage/refusal',
      expect.objectContaining({ list: ['One', 'Two'], closing: ['So.'] })
    )
  })

  test('Should use status 409 unless told another', () => {
    const response = { code: vi.fn(() => response) }

    refusalPage(
      { view: () => response },
      { heading: 'x', paragraphs: [], links: [] }
    )

    expect(response.code).toHaveBeenCalledWith(statusCodes.conflict)
  })
})
