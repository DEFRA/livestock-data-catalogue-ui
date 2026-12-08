import { readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Helpers for the manual 320 px reflow check (WCAG 1.4.10), which writes pages
 * as static HTML files linked to the built stylesheet so a browser can measure
 * them. See "Checking the tables at 320 px" in the README and
 * scripts/check-reflow.mjs.
 */

/** Where to write the pages. The check does nothing unless it is set. */
export const reflowOutDir = process.env.REFLOW_OUT_DIR

const builtAssets = path.resolve('.public/assets')

export function builtStylesheet() {
  return readdirSync(builtAssets).find(
    (file) => file.startsWith('applicationCss-') && file.endsWith('.css')
  )
}

/** The page linked to the built stylesheet, with no script, so it is static */
export function asStaticPage(html) {
  return html
    .replace(
      /<link href="[^"]*application\.scss" rel="stylesheet">/,
      `<link href="${path.join(builtAssets, builtStylesheet())}" rel="stylesheet">`
    )
    .replace(/<script[^>]*><\/script>/g, '')
}

/**
 * Writes a page the server sent as a static file. The caller checks first that
 * the page worked, because a page that failed would be measured too, and fit.
 * @param {string} file - the file's name in the output folder
 * @param {{ payload: string }} response
 */
export function writeReflowPage(file, response) {
  writeFileSync(path.join(reflowOutDir, file), asStaticPage(response.payload))
}
