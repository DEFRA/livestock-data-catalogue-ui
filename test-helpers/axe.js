import axe from 'axe-core'
import { JSDOM, VirtualConsole } from 'jsdom'

/**
 * The WCAG rule sets every page is checked against: A and AA of WCAG 2.0, 2.1
 * and the new AA criteria of 2.2.
 */
export const axeTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/**
 * Runs axe on rendered HTML, in jsdom. Scripts and stylesheets are not loaded,
 * so axe checks the markup (names, roles, headings, landmarks, language and
 * so on), not colour contrast or layout. Those need a browser, and the manual
 * checks each pull request records.
 * @param {string} html - a whole page, as the server sends it
 * @returns {Promise<import('axe-core').Result[]>} the rules the page breaks
 */
export async function findAccessibilityViolations(html) {
  // jsdom reports what it can't do (such as drawing on a canvas, which axe
  // tries for colour contrast) to this console. Nothing listens, so the test
  // output stays clean.
  const { window } = new JSDOM(html, {
    runScripts: 'outside-only',
    virtualConsole: new VirtualConsole()
  })

  try {
    window.eval(axe.source)
    const results = await window.axe.run(window.document.documentElement, {
      runOnly: { type: 'tag', values: axeTags }
    })

    return results.violations
  } finally {
    window.close()
  }
}

/**
 * Describes a broken rule in one line, so a failing test says what to fix and
 * where.
 * @param {import('axe-core').Result} violation
 * @returns {string}
 */
export function describeViolation({ id, impact, help, nodes }) {
  const targets = nodes.map(({ target }) => target.join(' ')).join(', ')

  return `${id} (${impact}): ${help}. At: ${targets}`
}

/**
 * Fails the test, listing every broken rule, when the page has an
 * accessibility problem axe can find.
 * @param {string} html - a whole page, as the server sends it
 */
export async function expectNoAccessibilityViolations(html) {
  const violations = await findAccessibilityViolations(html)

  expect(violations.map(describeViolation)).toEqual([])
}
