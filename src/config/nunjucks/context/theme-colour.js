import { readFileSync } from 'node:fs'

const organisationColoursPath = new URL(
  import.meta
    .resolve('govuk-frontend/dist/govuk/settings/_colours-organisations.scss')
)
const defra = 'department-for-environment-food-rural-affairs'
const contrastSafeColour = /contrast-safe: (#[0-9a-f]{6})/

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

export const themeColour = organisationColour(defra)
