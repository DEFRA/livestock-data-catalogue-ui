/**
 * A manual check, not part of `npm test` (jsdom has no layout): renders the
 * administration lists, the manage pages, the home and search pages and the
 * cookies page with the built stylesheet and measures them in a
 * headless Chromium browser at a 320 px wide viewport, as WCAG 1.4.10 (reflow)
 * asks. A page fails if it is wider than the viewport, which would make it
 * scroll sideways.
 *
 *   npm run build:frontend
 *   node scripts/check-reflow.mjs
 *
 * Set BROWSER to the browser's path if it isn't Microsoft Edge or Chrome in
 * the usual place on macOS. See "Checking the tables at 320 px" in the README.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const viewportWidth = 320
const viewportHeight = 900
const pages = [
  'organisations.html',
  'delivery-groups.html',
  'delivery-group.html',
  'delivery-group-form.html',
  'people.html',
  'reference-lists.html',
  'reference-list.html',
  'reference-code-list.html',
  'reference-value-form.html',
  'your-data-assets.html',
  'create-a-data-asset.html',
  'overview.html',
  'preview.html',
  'section-summary.html',
  'review-summary.html',
  'question-text.html',
  'question-character-count.html',
  'question-radios.html',
  'question-people.html',
  'question-checkboxes.html',
  'question-keywords.html',
  'question-date.html',
  'question-two-dates.html',
  'question-number.html',
  'question-date-error.html',
  'question-two-dates-error.html',
  'question-keywords-error.html',
  'question-conflict.html',
  'responsibility-summary.html',
  'responsibility-delivery-group.html',
  'responsibility-add-owner.html',
  'responsibility-add-steward.html',
  'responsibility-add-custodian.html',
  'responsibility-change-owner.html',
  'responsibility-end-assignment.html',
  'responsibility-end-custodian.html',
  'responsibility-withdraw-assignment.html',
  'responsibility-withdraw-custodian.html',
  'responsibility-add-owner-error.html',
  'responsibility-change-owner-error.html',
  'responsibility-withdraw-error.html',
  'distributions-summary.html',
  'distributions-add.html',
  'distributions-name.html',
  'distributions-type.html',
  'distributions-access-method.html',
  'distributions-format.html',
  'distributions-authentication.html',
  'distributions-licence.html',
  'distributions-addresses.html',
  'distributions-data-service.html',
  'distributions-add-data-service.html',
  'distributions-version-and-size.html',
  'distributions-remove.html',
  'distributions-addresses-error.html',
  'distributions-add-data-service-error.html',
  'distributions-version-and-size-error.html',
  'distributions-remove-error.html',
  'information-asset-summary.html',
  'information-asset-choose.html',
  'information-asset-add.html',
  'information-asset-add-error.html',
  'related-summary.html',
  'related-remove.html',
  'related-add.html',
  'related-search.html',
  'related-search-results.html',
  'related-search-none.html',
  'related-search-error.html',
  'related-web-address.html',
  'related-web-address-error.html',
  'related-add-error.html',
  'related-remove-error.html',
  'publish-outstanding.html',
  'publish-ready.html',
  'publish-conflict.html',
  'publish-refused.html',
  'published.html',
  'review-record.html',
  'review-record-error.html',
  'deprecate.html',
  'deprecate-results.html',
  'deprecate-none.html',
  'deprecate-error.html',
  'deprecate-choose-error.html',
  'retire.html',
  'retire-draft.html',
  'retire-error.html',
  'delete.html',
  'delete-error.html',
  'delete-linked.html',
  'deprecated.html',
  'retired.html',
  'deleted.html',
  'change-history.html',
  'change-history-empty.html',
  'home.html',
  'home-unbroken.html',
  'search.html',
  'search-filtered.html',
  'search-unbroken.html',
  'search-unbroken-filtered.html',
  'cookies.html',
  'timeout-warning.html',
  'timed-out.html',
  'timed-out-not-saved.html'
]
const browsers = [
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
]
// Headless browsers won't open a window narrower than about 500 px, so each
// page is shown in a frame that is exactly 320 px wide and measured from the
// wrapper page, which reads the frame's own layout
const wrapperFor = (file) => `<!DOCTYPE html>
<html lang="en"><body>
<iframe id="page" src="file://${file}" width="${viewportWidth}" height="${viewportHeight}"></iframe>
<script>
  document.getElementById('page').addEventListener('load', (event) => {
    const frame = event.target.contentDocument.documentElement
    document.body.setAttribute('data-viewport', event.target.contentWindow.innerWidth)
    document.body.setAttribute('data-available', frame.clientWidth)
    document.body.setAttribute('data-page', frame.scrollWidth)
  })
</script>
</body></html>`

const browser =
  process.env.BROWSER ?? browsers.find((candidate) => existsSync(candidate))
if (!browser) {
  console.error('No browser found: set BROWSER to a Chromium browser')
  process.exit(1)
}

const outDir = mkdtempSync(path.join(tmpdir(), 'reflow-'))
execFileSync(
  'npx',
  [
    'vitest',
    'run',
    'src/server/routes/admin/reflow-pages.test.js',
    'src/server/routes/manage/reflow-pages.test.js',
    'src/server/routes/manage/publish/reflow-pages.test.js',
    'src/server/routes/manage/actions/reflow-pages.test.js',
    'src/server/routes/manage/history/reflow-pages.test.js',
    'src/server/routes/home/reflow-pages.test.js',
    'src/server/routes/data-assets/reflow-pages.test.js',
    'src/server/routes/cookies/reflow-pages.test.js',
    'src/server/routes/auth/reflow-pages.test.js'
  ],
  {
    env: {
      ...process.env,
      REFLOW_OUT_DIR: outDir,
      AWS_EMF_ENVIRONMENT: 'Local',
      TZ: 'UTC'
    },
    stdio: 'inherit'
  }
)

// A headless browser sometimes exits with an error before it has drawn the
// page, which says nothing about the page's width, so it is asked again
const browserAttempts = 3

function dumpDom(wrapper) {
  for (let attempt = 1; ; attempt++) {
    try {
      return execFileSync(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          '--allow-file-access-from-files',
          '--window-size=800,1000',
          '--virtual-time-budget=3000',
          '--dump-dom',
          `file://${wrapper}`
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
      )
    } catch (error) {
      if (attempt >= browserAttempts) {
        throw error
      }
    }
  }
}

let isWiderThanViewport = false
for (const page of pages) {
  const file = path.join(outDir, page)
  const wrapper = path.join(outDir, `frame-${page}`)
  writeFileSync(wrapper, wrapperFor(file))
  const dom = dumpDom(wrapper)
  const viewport = Number(/data-viewport="(\d+)"/.exec(dom)[1])
  const available = Number(/data-available="(\d+)"/.exec(dom)[1])
  const width = Number(/data-page="(\d+)"/.exec(dom)[1])
  const fits = viewport === viewportWidth && width <= available
  isWiderThanViewport ||= !fits
  console.log(
    `${page}: frame ${viewport} px, room ${available} px, content ${width} px: ${fits ? 'fits' : 'TOO WIDE'}`
  )
}

process.exit(isWiderThanViewport ? 1 : 0)
