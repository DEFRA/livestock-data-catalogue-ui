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

  /** The declarations of the first rule for a selector, as written in the CSS. */
  function declarationsOf(selectorPattern) {
    const rule = new RegExp(String.raw`${selectorPattern}\s*\{([^}]*)\}`).exec(
      css
    )
    return rule ? rule[1] : ''
  }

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
    expect(declarationsOf('\\.app-skip-to-results')).toMatch(
      /(?:^|;)\s*display:\s*block\s*(?:;|$)/
    )
    // GOV.UK Frontend's own breakpoint for tablet, in ems
    expect(css).toMatch(
      /@media\s*\(min-width:\s*40\.0625em\)\s*\{\s*\.app-skip-to-results:not\(:active\):not\(:focus\)/
    )
  })

  test('Should let a long word with nowhere to break, such as an email address in a radio hint, break anywhere on a narrow screen (WCAG 1.4.10)', () => {
    expect(declarationsOf('\\.app-break-anywhere')).toMatch(
      /(?:^|;)\s*overflow-wrap:\s*anywhere\s*(?:;|$)/
    )
  })

  test('Should style the timeout warning as a bordered dialog in GOV.UK colours that never goes off a narrow screen, with a darkened page behind it (WCAG 1.4.10)', () => {
    const declarations = declarationsOf('\\.app-timeout-warning')

    expect(declarations).toMatch(
      /(?:^|;)\s*border:\s*5px solid var\(--govuk-text-colour, #0b0c0c\)\s*(?:;|$)/
    )
    expect(declarations).toMatch(/(?:^|;)\s*background-color:\s*#ffffff\s*;/)
    expect(declarations).toMatch(/(?:^|;)\s*max-width:\s*calc\(100% - 20px\)/)
    expect(declarations).toMatch(/(?:^|;)\s*overflow:\s*auto\s*(?:;|$)/)
    expect(declarationsOf('\\.app-timeout-warning::backdrop')).toMatch(
      /(?:^|;)\s*background-color:\s*rgba\(11, 12, 12, 0\.8\)\s*;/
    )
    expect(declarationsOf('\\.app-timeout-warning__countdown')).toMatch(
      /(?:^|;)\s*white-space:\s*nowrap\s*;/
    )
  })

  test('Should keep the timeout warning error hidden until it is needed, although GOV.UK Frontend sets the error message to show', () => {
    expect(declarationsOf('\\.app-timeout-warning__error\\[hidden\\]')).toMatch(
      /(?:^|;)\s*display:\s*none\s*;/
    )
  })

  test("Should rule the related items off in Defra's brand colour", () => {
    const declarations = declarationsOf('\\.app-related-items')

    expect(declarations).toMatch(/(?:^|;)\s*padding-top:\s*\d+px\s*(?:;|$)/)
    expect(declarations).toMatch(
      new RegExp(
        String.raw`(?:^|;)\s*border-top:\s*\d+px solid var\(--govuk-brand-colour, ${themeColour}\)\s*(?:;|$)`
      )
    )
  })

  test("Should not keep the template's header and main styles", () => {
    expect(css).not.toMatch(/\.app-header|\.app-main-wrapper|\.app-heading/)
  })
})
