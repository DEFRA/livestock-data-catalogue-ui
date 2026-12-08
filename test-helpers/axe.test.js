import {
  axeTags,
  describeViolation,
  expectNoAccessibilityViolations,
  findAccessibilityViolations
} from './axe.js'

const accessiblePage = `<!DOCTYPE html>
<html lang="en">
  <head><title>An accessible page</title></head>
  <body>
    <main>
      <h1>An accessible page</h1>
      <p>Some text.</p>
      <img src="/logo.png" alt="">
    </main>
  </body>
</html>`

const brokenPage = `<!DOCTYPE html>
<html>
  <head></head>
  <body>
    <main>
      <h1>A broken page</h1>
      <img src="/chart.png">
      <button></button>
    </main>
  </body>
</html>`

describe('#findAccessibilityViolations', () => {
  test('Should check against WCAG 2.0 and 2.1 A and AA, and the new 2.2 AA criteria', () => {
    expect(axeTags).toEqual([
      'wcag2a',
      'wcag2aa',
      'wcag21a',
      'wcag21aa',
      'wcag22aa'
    ])
  })

  test('Should find nothing on an accessible page', async () => {
    expect(await findAccessibilityViolations(accessiblePage)).toEqual([])
  })

  test('Should find a missing language, a missing page title, an image with no text alternative and a button with no name', async () => {
    const violations = await findAccessibilityViolations(brokenPage)

    expect(violations.map(({ id }) => id).sort()).toEqual([
      'button-name',
      'document-title',
      'html-has-lang',
      'image-alt'
    ])
  })

  test('Should not run a script in the page', async () => {
    const page = accessiblePage.replace(
      '</main>',
      '<script>document.title = "changed"; document.body.innerHTML = ""</script></main>'
    )

    expect(await findAccessibilityViolations(page)).toEqual([])
  })
})

describe('#describeViolation', () => {
  test('Should name the rule, how bad it is, what to fix and where', async () => {
    const [violation] = await findAccessibilityViolations(
      brokenPage
        .replace('<html>', '<html lang="en">')
        .replace('<head></head>', '<head><title>Broken</title></head>')
    )

    expect(describeViolation(violation)).toMatch(
      /^(button-name|image-alt) \((critical|serious)\): .+\. At: .+/
    )
  })
})

describe('#expectNoAccessibilityViolations', () => {
  test('Should pass for an accessible page', async () => {
    await expectNoAccessibilityViolations(accessiblePage)
  })

  test('Should fail for a broken page, saying which rules it breaks', async () => {
    const error = await expectNoAccessibilityViolations(brokenPage).catch(
      (failure) => failure
    )

    expect(error).toBeInstanceOf(Error)
    expect(error.actual.join('\n')).toMatch(/image-alt \(critical\)/)
    expect(error.actual.join('\n')).toMatch(/button-name \(critical\)/)
  })
})
