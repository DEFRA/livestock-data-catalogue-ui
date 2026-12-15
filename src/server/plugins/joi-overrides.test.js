import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

describe('#joi overrides', () => {
  test('hapi-pulse checks its options with the same joi as the service', () => {
    const requireFromPulse = createRequire(require.resolve('hapi-pulse'))

    expect(requireFromPulse.resolve('joi')).toBe(require.resolve('joi'))
  })

  test('blankie checks its options with the same version of joi as the service, not the old @hapi/joi', () => {
    const requireFromBlankie = createRequire(require.resolve('blankie'))

    expect(requireFromBlankie('@hapi/joi').version).toBe(require('joi').version)
  })
})
