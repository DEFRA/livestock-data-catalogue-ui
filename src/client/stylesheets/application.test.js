import path from 'node:path'
import { compileAsync, NodePackageImporter } from 'sass-embedded'

import { config } from '#/config/config.js'
import { themeColour } from '#/config/nunjucks/context/theme-colour.js'

const root = config.get('root')
const compileTimeoutMs = 60000

// The same load paths as vite.config.js
function compileApplicationStyles() {
  return compileAsync(
    path.join(root, 'src/client/stylesheets/application.scss'),
    {
      importers: [new NodePackageImporter()],
      loadPaths: [
        path.join(root, 'node_modules'),
        path.join(root, 'src/client/stylesheets'),
        path.join(root, 'src/server'),
        path.join(root, 'src/server/common/templates/partials')
      ],
      quietDeps: true
    }
  )
}

describe('The compiled stylesheet', () => {
  let css

  beforeAll(async () => {
    css = (await compileApplicationStyles()).css
  }, compileTimeoutMs)

  test('Should not use GDS Transport, which only GOV.UK may use, or load its font files', () => {
    expect(css).not.toMatch(/GDS Transport/i)
    expect(css).not.toContain('@font-face')
    expect(css).not.toMatch(/\.woff2?/)
  })

  test("Should use Defra's Helvetica or Arial font stack", () => {
    const fontFamilies = new Set(css.match(/font-family: [^;]+;/g))

    expect(fontFamilies).toContain('font-family: helvetica, arial, sans-serif;')
    expect(
      [...fontFamilies].filter((family) => /helvetica/.test(family))
    ).toHaveLength(1)
  })

  test("Should use Defra's brand colour from GOV.UK Frontend's organisation colours, not GOV.UK blue", () => {
    expect(css).toContain(`--govuk-brand-colour: ${themeColour};`)
    expect(css).not.toContain('--govuk-brand-colour: #1d70b8')
    expect(css).toContain(
      `border-top: 10px solid var(--govuk-brand-colour, ${themeColour});`
    )
    expect(css).toContain(`color: var(--govuk-brand-colour, ${themeColour});`)
  })

  test('Should show Skip to results on small screens, and from tablet width only when it has focus', () => {
    expect(css).toContain('.app-skip-to-results {\n  display: block;')
    expect(css).toContain(
      '@media (min-width: 40.0625em) {\n  .app-skip-to-results:not(:active):not(:focus)'
    )
  })

  test("Should rule the related items off in Defra's brand colour", () => {
    expect(css).toContain(
      `.app-related-items {\n  padding-top: 10px;\n  border-top: 4px solid var(--govuk-brand-colour, ${themeColour});`
    )
  })

  test("Should not keep the template's header and main styles", () => {
    expect(css).not.toMatch(/\.app-header|\.app-main-wrapper|\.app-heading/)
  })
})
