import axe from 'axe-core'
import { JSDOM, VirtualConsole } from 'jsdom'

export const axeTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

export async function findAccessibilityViolations(html) {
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

export function describeViolation({ id, impact, help, nodes }) {
  const targets = nodes.map(({ target }) => target.join(' ')).join(', ')

  return `${id} (${impact}): ${help}. At: ${targets}`
}

export async function expectNoAccessibilityViolations(html) {
  const violations = await findAccessibilityViolations(html)

  expect(violations.map(describeViolation)).toEqual([])
}
