import {
  accessRows,
  aboutRows,
  classificationRows,
  statusRows
} from './describe-rows.js'
import { datesRows, reviewRows } from './dates-review-rows.js'

/**
 * What each section summary needs beyond its title (UI-PAGES.md section 5.4):
 * the records to ask the API to include, the reference lists to name codes
 * from, and the function that builds its rows. A section's summary is built
 * when the manage pages registry says so (manage-pages.js), and a test fails if
 * the two disagree.
 *
 * - `include`: what `GET /v1/data-assets/{identifier}` is asked to include
 * - `listNames`: the reference lists the rows name codes from
 * - `isManagerOnly`: `include` asks for something the API gives only to those
 * who manage the data asset, so it refuses anyone else with
 * `INVALID_QUERY_PARAMETER`, which the page shows as "Page not found"
 * - `hasRecordReview`: the summary has the "Record a review" button
 * @typedef {object} SectionPage
 * @property {string} [include]
 * @property {string[]} listNames
 * @property {boolean} [isManagerOnly]
 * @property {boolean} [hasRecordReview]
 * @property {(context: object) => object[]} rows
 */

/** @type {Map<string, SectionPage>} */
export const sectionPages = new Map([
  [
    'about',
    {
      include: 'organisation',
      listNames: ['dataAssetTypes', 'domains'],
      rows: aboutRows
    }
  ],
  [
    'classification',
    {
      include: 'keywords',
      listNames: ['categories', 'jurisdictions'],
      rows: classificationRows
    }
  ],
  [
    'status',
    {
      listNames: ['dataAssetLifecycleStates', 'updateFrequencies'],
      rows: statusRows
    }
  ],
  [
    'access-and-provenance',
    { include: 'creator', listNames: [], rows: accessRows }
  ],
  ['dates', { listNames: [], rows: datesRows }],
  [
    'review',
    {
      include: 'lastReviewedBy,approvedBy',
      isManagerOnly: true,
      hasRecordReview: true,
      listNames: [],
      rows: reviewRows
    }
  ]
])
