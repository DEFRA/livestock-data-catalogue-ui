import { organisationColour, themeColour } from './theme-colour.js'

const defra = 'department-for-environment-food-rural-affairs'
const sampleColours = `
$govuk-colours-organisations: (
  "department-for-education": (
    colour: #003a69,
    contrast-safe: #003a69
  ),
  "${defra}": (
    colour: #00a33b,
    contrast-safe: #008531
  ),
  "ministry-of-defence": (
    colour: #4d2942,
    contrast-safe: #4d2942,
    deprecation-message: "Ceased to exist"
  )
);
`

describe('#organisationColour', () => {
  test('Should read the contrast-safe colour of an organisation', () => {
    expect(organisationColour(defra, sampleColours)).toBe('#008531')
  })

  test('Should not read the colour of the organisation before or after', () => {
    expect(organisationColour('department-for-education', sampleColours)).toBe(
      '#003a69'
    )
    expect(organisationColour('ministry-of-defence', sampleColours)).toBe(
      '#4d2942'
    )
  })

  test('Should refuse an organisation that GOV.UK Frontend does not list', () => {
    expect(() =>
      organisationColour('not-an-organisation', sampleColours)
    ).toThrow(
      'GOV.UK Frontend has no contrast-safe colour for not-an-organisation'
    )
  })
})

describe('#themeColour', () => {
  test("Should be Defra's contrast-safe organisation colour from the installed GOV.UK Frontend", () => {
    expect(themeColour).toBe('#008531')
  })
})
