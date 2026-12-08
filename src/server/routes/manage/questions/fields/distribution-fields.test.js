import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import {
  brokerAddressPattern,
  checkForm
} from '#/server/common/helpers/forms/form-checks.js'
import { openApi } from '#/test-helpers/openapi.js'
import { addressField, addressKinds } from './address-field.js'
import { bytesField, bytesText, maxBytes, readBytes } from './bytes-field.js'
import { choiceField, dataServicesList, noneValue } from './choice-field.js'
import { loadChoicesFor } from './field-kinds.js'

/**
 * The kinds of question that the distribution pages added (UI-PAGES.md section
 * 5.7): an address, a size in bytes, and choices with a divider, such as the
 * data services, whose last choice adds a new one.
 */

function check(kind, field, payload, choices) {
  return checkForm(
    { [field.id]: kind.rule(field, choices) },
    { [field.id]: kind.read(field, payload) },
    [field.id]
  )
}

const accessAddress = {
  type: 'address',
  addressKind: addressKinds.web,
  id: 'accessReference',
  member: 'accessReference',
  isRequired: false,
  hasSpellcheck: false,
  messages: {
    INVALID_URI:
      'Enter the access address in the correct format, like https://api.example.com/movements',
    TOO_LONG: 'Access address must be 2,048 characters or fewer'
  }
}
const brokerAddress = {
  ...accessAddress,
  addressKind: addressKinds.broker,
  id: 'brokerReference',
  member: 'brokerReference',
  messages: {
    INVALID_URI:
      'Enter the broker address in the correct format, like amqps://broker.example.com',
    TOO_LONG: 'Broker address must be 2,048 characters or fewer'
  }
}

describe('The address kind (UI-PAGES.md sections 1 and 5.7, BQ24)', () => {
  test.each([
    ['an https address', 'https://api.example.gov.uk/movements'],
    ['an http address', 'http://api.example.gov.uk:8080/movements?a=b#c'],
    [
      'an address with spaces around it, which are removed',
      '  https://a.example.gov.uk  '
    ],
    ['no address, which is allowed', '']
  ])('Should accept %s for a web address', (_name, answer) => {
    const { values, formErrors } = check(addressField, accessAddress, {
      accessReference: answer
    })

    expect(formErrors).toBeNull()
    expect(values.accessReference).toBe(answer.trim())
  })

  test.each([
    ['another scheme', 'ftp://files.example.gov.uk'],
    [
      'a broker scheme, which a web address does not take',
      'amqps://broker.example.gov.uk'
    ],
    ['no scheme', 'api.example.gov.uk'],
    ['a space inside', 'https://api.example.gov.uk/a b'],
    ['a user name before the host', 'https://user@api.example.gov.uk'],
    ['a host that is not written in ASCII', 'https://münchen.example.gov.uk']
  ])(
    'Should refuse %s for a web address, with the words for the field',
    (_name, answer) => {
      const { formErrors } = check(addressField, accessAddress, {
        accessReference: answer
      })

      expect(formErrors.fieldErrors.accessReference.text).toBe(
        accessAddress.messages.INVALID_URI
      )
    }
  )

  test.each([
    'amqps://broker.example.gov.uk:5671',
    'amqp://broker.example.gov.uk',
    'mqtts://broker.example.gov.uk',
    'mqtt://broker.example.gov.uk',
    'kafka://broker.example.gov.uk:9092',
    'https://broker.example.gov.uk',
    'http://broker.example.gov.uk'
  ])('Should accept %s for a broker address', (answer) => {
    const { formErrors } = check(addressField, brokerAddress, {
      brokerReference: answer
    })

    expect(formErrors).toBeNull()
  })

  test.each(['ws://broker.example.gov.uk', 'javascript:alert(1)', 'amqps//x'])(
    'Should refuse %s for a broker address',
    (answer) => {
      const { formErrors } = check(addressField, brokerAddress, {
        brokerReference: answer
      })

      expect(formErrors.fieldErrors.brokerReference.text).toBe(
        brokerAddress.messages.INVALID_URI
      )
    }
  )

  test('Should refuse an address over 2,048 characters with the field words, and accept one of 2,048', () => {
    const base = 'https://api.example.gov.uk/'
    const exact = `${base}${'a'.repeat(2048 - base.length)}`

    expect(
      check(addressField, accessAddress, { accessReference: exact }).formErrors
    ).toBeNull()
    expect(
      check(addressField, accessAddress, { accessReference: `${exact}a` })
        .formErrors.fieldErrors.accessReference.text
    ).toBe(accessAddress.messages.TOO_LONG)
  })

  test('Should refuse a blank answer when the address is required, and send a blank optional one as null', () => {
    const required = {
      ...accessAddress,
      isRequired: true,
      messages: { ...accessAddress.messages, REQUIRED: 'Enter the address' }
    }

    expect(
      check(addressField, required, { accessReference: ' ' }).formErrors
        .fieldErrors.accessReference.text
    ).toBe('Enter the address')
    expect(addressField.document(accessAddress, '')).toEqual({
      attributes: { accessReference: null }
    })
    expect(
      addressField.document(accessAddress, 'https://api.example.gov.uk')
    ).toEqual({ attributes: { accessReference: 'https://api.example.gov.uk' } })
  })

  test('Should read the saved address, and name it by its pointer', () => {
    expect(
      addressField.values(accessAddress, {
        data: { attributes: { accessReference: 'https://a.example.gov.uk' } }
      })
    ).toEqual({ accessReference: 'https://a.example.gov.uk' })
    expect(addressField.pointers(accessAddress)).toEqual([
      '/data/attributes/accessReference'
    ])
  })

  test("Should use the API's own pattern for a broker reference", () => {
    const contractPattern =
      openApi.components.schemas.DistributionAttributes.properties
        .brokerReference.pattern

    expect(brokerAddressPattern.source).toBe(new RegExp(contractPattern).source)
  })
})

describe('The size kind (UI-PAGES.md sections 1 and 5.7)', () => {
  const field = {
    type: 'bytes',
    id: 'byteSizeQuantity',
    member: 'byteSizeQuantity',
    isRequired: false,
    messages: {
      NOT_A_WHOLE_NUMBER: 'Size must be a whole number of bytes',
      NEGATIVE_BYTE_SIZE: 'Size cannot be negative',
      TOO_BIG: 'Size must be 9,007,199,254,740,991 bytes or fewer'
    }
  }

  test.each([
    ['2500000', 2500000],
    [' 2 500 000 ', 2500000],
    ['2,500,000', 2500000],
    ['10 bytes', 10],
    ['1 byte', 1],
    ['10BYTES', 10],
    ['0', 0],
    ['007', 7],
    [String(maxBytes), maxBytes]
  ])(
    'Should read %j as %d bytes, ignoring spaces, commas and a typed unit',
    (answer, bytes) => {
      expect(readBytes(answer)).toEqual({ status: 'valid', bytes })
    }
  )

  test.each([
    ['', 'blank'],
    [' , ', 'blank'],
    ['bytes', 'blank'],
    ['-5', 'negative'],
    ['- 5 bytes', 'negative'],
    ['1.5', 'invalid'],
    ['ten', 'invalid'],
    ['1e3', 'invalid'],
    ['9007199254740992', 'tooBig'],
    ['1'.repeat(40), 'tooBig']
  ])('Should read %j as %s', (answer, status) => {
    expect(readBytes(answer).status).toBe(status)
  })

  test('Should give the words of each way an answer can be wrong', () => {
    const words = (answer) =>
      check(bytesField, field, { byteSizeQuantity: answer }).formErrors
        ?.fieldErrors.byteSizeQuantity.text

    expect(words('1.5')).toBe('Size must be a whole number of bytes')
    expect(words('-1')).toBe('Size cannot be negative')
    expect(words('9007199254740992')).toBe(
      'Size must be 9,007,199,254,740,991 bytes or fewer'
    )
    expect(words('')).toBeUndefined()
    expect(words('1,024 bytes')).toBeUndefined()
  })

  test('Should give the number as text, and send it as a number, or null for none', () => {
    const { values } = check(bytesField, field, { byteSizeQuantity: '1,024' })

    expect(values.byteSizeQuantity).toBe('1024')
    expect(bytesField.document(field, '1024')).toEqual({
      attributes: { byteSizeQuantity: 1024 }
    })
    expect(
      bytesField.document(
        field,
        check(bytesField, field, { byteSizeQuantity: ' ' }).values
          .byteSizeQuantity
      )
    ).toEqual({ attributes: { byteSizeQuantity: null } })
  })

  test('Should read the saved size, compare answers after reading them and name a saved size', () => {
    expect(
      bytesField.values(field, {
        data: { attributes: { byteSizeQuantity: 0 } }
      })
    ).toEqual({ byteSizeQuantity: '0' })
    expect(bytesField.values(field, { data: { attributes: {} } })).toEqual({
      byteSizeQuantity: ''
    })
    expect(bytesField.read(field, {})).toBe('')
    expect(
      bytesField.canonical(field, { byteSizeQuantity: '1,000 bytes' })
    ).toBe('1000')
    expect(bytesField.canonical(field, { byteSizeQuantity: 'x' })).toBe('')
    expect(bytesField.canonical(field, {})).toBe('')
    expect(
      bytesField.describe(field, { values: { byteSizeQuantity: '2500000' } })
    ).toEqual({ label: '2,500,000 bytes' })
    expect(bytesField.describe(field, { values: {} })).toEqual({
      label: undefined
    })
    expect(bytesText(1)).toBe('1 byte')
    expect(bytesField.pointers(field)).toEqual([
      '/data/attributes/byteSizeQuantity'
    ])
  })

  test('Should be drawn as a box, with the keyboard for numbers when the field says so', () => {
    const view = bytesField.view(
      { ...field, label: 'Size in bytes (optional)', inputmode: 'numeric' },
      {
        values: { byteSizeQuantity: '5' },
        fieldErrors: {},
        isPageHeading: false
      }
    )

    expect(view.macro).toBe('input')
    expect(view.params).toMatchObject({
      name: 'byteSizeQuantity',
      value: '5',
      inputmode: 'numeric'
    })
  })
})

describe('The choice kind for a distribution (UI-PAGES.md section 5.7)', () => {
  beforeEach(() => {
    clearReferenceDataCache()
  })

  function referenceClient(attributesByList) {
    return {
      get: vi.fn(async (path) => ({
        body: {
          data: attributesByList[path].map((attributes) => ({
            type: 'x',
            id: attributes.code,
            attributes
          }))
        },
        cacheControl: 'public, max-age=300'
      }))
    }
  }

  test('Should give each format its media type as the hint', async () => {
    const client = referenceClient({
      '/v1/distribution-formats': [
        { code: 'CSV', name: 'CSV', mediaType: 'text/csv' },
        { code: 'XML', name: 'XML' }
      ]
    })

    const { distributionFormat } = await loadChoicesFor(client, [
      { id: 'distributionFormat', type: 'radios', list: 'distributionFormats' }
    ])

    expect(distributionFormat).toEqual([
      { value: 'CSV', text: 'CSV', hint: 'text/csv' },
      { value: 'XML', text: 'XML' }
    ])
  })

  test('Should give each licence its version, and "Not applicable" the hint for when to use it', async () => {
    const client = referenceClient({
      '/v1/licences': [
        { code: 'OGL', name: 'Open Government Licence', versionNumber: '3.0' },
        { code: 'NOT_APPLICABLE', name: 'Not applicable' },
        { code: 'OTHER', name: 'Another licence', versionNumber: '' }
      ]
    })

    const { licence } = await loadChoicesFor(client, [
      { id: 'licence', type: 'radios', list: 'licences' }
    ])

    expect(licence).toEqual([
      { value: 'OGL', text: 'Open Government Licence 3.0' },
      {
        value: 'NOT_APPLICABLE',
        text: 'Not applicable',
        hint: 'Use this only where normal licensing does not apply'
      },
      { value: 'OTHER', text: 'Another licence' }
    ])
  })

  test('Should offer every data service by title, A to Z, with its endpoint address as the hint', async () => {
    const client = {
      get: vi.fn(async () => ({
        body: {
          data: [
            {
              type: 'dataServices',
              id: 'b',
              attributes: {
                titleName: 'Example Second Service',
                endpointReference: 'https://b.example.gov.uk'
              }
            },
            {
              type: 'dataServices',
              id: 'a',
              attributes: { titleName: 'Example First Service' }
            },
            { type: 'dataServices', id: 'x', attributes: {} }
          ],
          links: { next: null }
        }
      }))
    }

    const { dataService } = await loadChoicesFor(client, [
      { id: 'dataService', type: 'radios', list: dataServicesList }
    ])

    expect(dataService).toEqual([
      { value: 'a', text: 'Example First Service' },
      {
        value: 'b',
        text: 'Example Second Service',
        hint: 'https://b.example.gov.uk'
      }
    ])
    expect(client.get.mock.calls[0][0]).toBe('/v1/data-services')
  })

  describe('After an "or" divider', () => {
    const authentication = {
      id: 'authenticationMethod',
      member: 'authenticationMethod',
      type: 'radios',
      list: 'authenticationMethods',
      question: 'What authentication does it need?',
      dividedCode: 'NONE',
      messages: {
        REQUIRED: 'Select the authentication it needs, or select None'
      }
    }
    const choices = [
      { value: 'NONE', text: 'None' },
      { value: 'OAUTH2', text: 'OAuth 2.0' },
      { value: 'API_KEY', text: 'API key' }
    ]
    const itemsOf = (field, values) =>
      choiceField.view(field, {
        values,
        fieldErrors: {},
        isPageHeading: true,
        choices
      }).params.items

    test('Should put the choice the list has that means no authentication after the divider', () => {
      expect(
        itemsOf(authentication, {}).map((item) => item.divider ?? item.value)
      ).toEqual(['OAUTH2', 'API_KEY', 'or', 'NONE'])
    })

    test('Should show no divider when the list does not have the choice', () => {
      const items = choiceField.view(authentication, {
        values: {},
        fieldErrors: {},
        isPageHeading: true,
        choices: choices.filter(({ value }) => value !== 'NONE')
      }).params.items

      expect(items.map((item) => item.divider ?? item.value)).toEqual([
        'OAUTH2',
        'API_KEY'
      ])
    })

    test('Should check the chosen one is a choice, and tick the saved one', () => {
      expect(
        itemsOf(authentication, { authenticationMethod: 'NONE' }).find(
          (item) => item.value === 'NONE'
        ).checked
      ).toBe(true)
      expect(
        check(
          choiceField,
          authentication,
          { authenticationMethod: 'NONE' },
          choices
        ).formErrors
      ).toBeNull()
      expect(
        check(
          choiceField,
          authentication,
          { authenticationMethod: 'OTHER' },
          choices
        ).formErrors.fieldErrors.authenticationMethod.text
      ).toBe(authentication.messages.REQUIRED)
    })

    const dataService = {
      id: 'dataService',
      member: 'dataService',
      type: 'radios',
      list: dataServicesList,
      question: 'Which data service delivers it?',
      noneText: 'None',
      otherChoices: [{ value: 'new', text: 'Add a new data service' }],
      messages: { REQUIRED: 'Select the data service, or select None' }
    }
    const services = [{ value: 'a', text: 'Example First Service' }]

    test('Should offer "None" and then the other choices after the divider, in that order', () => {
      const items = choiceField.view(dataService, {
        values: { dataService: 'new' },
        fieldErrors: {},
        isPageHeading: true,
        choices: services
      }).params.items

      expect(
        items.map((item) => item.divider ?? `${item.value}:${item.text}`)
      ).toEqual([
        'a:Example First Service',
        'or',
        `${noneValue}:None`,
        'new:Add a new data service'
      ])
      expect(items.at(-1).checked).toBe(true)
      expect(items.at(-2).checked).toBe(false)
    })

    test('Should accept the other choices as answers, and nothing the page did not offer', () => {
      for (const answer of ['a', noneValue, 'new']) {
        expect(
          check(choiceField, dataService, { dataService: answer }, services)
            .formErrors
        ).toBeNull()
      }
      expect(
        check(choiceField, dataService, { dataService: 'z' }, services)
          .formErrors.fieldErrors.dataService.text
      ).toBe(dataService.messages.REQUIRED)
    })

    test('Should send "None" as no data service', () => {
      expect(choiceField.document(dataService, noneValue)).toEqual({
        relationships: { dataService: { data: null } }
      })
      expect(choiceField.document(dataService, 'a')).toEqual({
        relationships: {
          dataService: { data: { type: 'dataServices', id: 'a' } }
        }
      })
    })
  })
})
