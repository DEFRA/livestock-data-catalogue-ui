import { vi } from 'vitest'

const mockCreateAll = vi.hoisted(() => vi.fn())

vi.mock('govuk-frontend', () => ({
  createAll: mockCreateAll,
  Button: 'Button',
  CharacterCount: 'CharacterCount',
  Checkboxes: 'Checkboxes',
  ErrorSummary: 'ErrorSummary',
  NotificationBanner: 'NotificationBanner',
  Radios: 'Radios',
  SkipLink: 'SkipLink'
}))

vi.mock('./components/timeout-warning.js', () => ({
  TimeoutWarning: 'TimeoutWarning'
}))

describe('#application (the browser script)', () => {
  let startedComponents

  beforeAll(async () => {
    await import('./application.js')
    // Read now: the mock's calls are cleared before each test
    startedComponents = mockCreateAll.mock.calls.map(([component]) => component)
  })

  test('Should start the GOV.UK Frontend components the pages use, and the timeout warning, and no others', () => {
    expect(startedComponents).toEqual([
      'Button',
      'CharacterCount',
      'Checkboxes',
      'ErrorSummary',
      'NotificationBanner',
      'Radios',
      'SkipLink',
      'TimeoutWarning'
    ])
  })
})
