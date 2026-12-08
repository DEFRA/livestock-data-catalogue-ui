import { sections } from '../manage-sections.js'
import { sectionController } from './section-controller.js'

describe('#sectionController', () => {
  test("Should make a route at the manage address and the section's own address, for a section that is built", () => {
    const about = sections.find(({ path }) => path === 'about')

    const route = sectionController(about)

    expect(route.method).toBe('GET')
    expect(route.path).toBe('/manage/data-assets/{identifier}/about')
  })

  test('Should refuse a section that has no summary, because it has nothing to show', () => {
    const about = sections.find(({ path }) => path === 'about')
    const unbuilt = { ...about, path: 'no-summary', summary: undefined }

    expect(() => sectionController(unbuilt)).toThrow(
      'The section no-summary has no summary to show'
    )
  })
})
