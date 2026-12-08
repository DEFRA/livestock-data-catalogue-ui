import { readFileSync } from 'node:fs'

const organisationColoursPath = new URL(
  import.meta
    .resolve('govuk-frontend/dist/govuk/settings/_colours-organisations.scss')
)
const defra = 'department-for-environment-food-rural-affairs'
const contrastSafeColour = /contrast-safe: (#[0-9a-f]{6})/

/**
 * Reads an organisation's contrast-safe colour from GOV.UK Frontend, rather
 * than copying it. src/client/stylesheets/_govuk-frontend.scss sets the brand
 * colour from the same entry, so the browser's theme colour always matches it.
 * @param {string} organisation - the organisation's name in GOV.UK Frontend's
 *   list, for example `department-for-environment-food-rural-affairs`
 * @param {string} [coloursSass] - the Sass source of the organisation colours
 * @returns {string} the colour, for example `#008531`
 */
export function organisationColour(
  organisation,
  coloursSass = readFileSync(organisationColoursPath, 'utf8')
) {
  const start = coloursSass.indexOf(`"${organisation}": (`)
  const end = coloursSass.indexOf(')', start)
  const entry = start === -1 ? '' : coloursSass.slice(start, end)
  const match = contrastSafeColour.exec(entry)

  if (!match) {
    throw new Error(
      `GOV.UK Frontend has no contrast-safe colour for ${organisation}`
    )
  }

  return match[1]
}

/**
 * The browser's theme colour (the `theme-color` meta tag and the mask icon's
 * colour): Defra's, because the catalogue isn't on GOV.UK.
 */
export const themeColour = organisationColour(defra)
