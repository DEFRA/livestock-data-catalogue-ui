import { readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export const reflowOutDir = process.env.REFLOW_OUT_DIR

const builtAssets = path.resolve('.public/assets')

export function builtStylesheet() {
  return readdirSync(builtAssets).find(
    (file) => file.startsWith('applicationCss-') && file.endsWith('.css')
  )
}

export function asStaticPage(html) {
  return html
    .replace(
      /<link href="[^"]*application\.scss" rel="stylesheet">/,
      `<link href="${path.join(builtAssets, builtStylesheet())}" rel="stylesheet">`
    )
    .replace(/<script[^>]*><\/script>/g, '')
}

export function writeReflowPage(file, response) {
  writeFileSync(path.join(reflowOutDir, file), asStaticPage(response.payload))
}
