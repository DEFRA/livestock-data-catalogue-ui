import { buildPagination } from '#/server/common/helpers/pagination.js'
import { capitalised } from '#/server/common/helpers/format-values.js'
import { readDataAssetSummaries } from '#/server/common/helpers/data-assets/summaries.js'
import { searchAddress } from '#/server/common/helpers/data-assets/search-address.js'
import { searchFilters } from '#/server/common/helpers/data-assets/search-filters.js'

/**
 * Turns what the search page read into what its template shows (UI-PAGES.md
 * section 4.2). Plain functions, tested through the page.
 */

const pageTitle = 'Search data assets'
const breakLongWords = 'govuk-!-text-break-word'
const byName = (first, second) => first.name.localeCompare(second.name, 'en-GB')

/**
 * Drops the values that no list can name, so an unknown value is never ticked
 * or listed. The API ignores unknown values too.
 * @param {Record<string, string[]>} selected - by parameter
 * @param {Record<string, Map<string, string>>} names - by list
 * @returns {Record<string, string[]>}
 */
export function keepKnownValues(selected, names) {
  return Object.fromEntries(
    searchFilters.map(({ parameter, names: list }) => [
      parameter,
      selected[parameter].filter((value) => names[list].has(value))
    ])
  )
}

/**
 * The options of a filter. With results, they are the API's facets, which
 * have only values that would find something and their counts, and any chosen
 * value they leave out, which would find nothing. When the search words are
 * refused there are no results to count, so every value in the list is an
 * option, with no count.
 */
function optionsFor(filter, facets, names, chosen) {
  if (facets === null) {
    return [...names[filter.names]]
      .map(([value, name]) => ({ value, name }))
      .sort(byName)
  }

  const options = [...(facets[filter.facet] ?? [])]
  const listed = new Set(options.map(({ value }) => value))
  for (const value of chosen) {
    if (!listed.has(value)) {
      options.push({ value, name: names[filter.names].get(value), count: 0 })
    }
  }
  return options
}

function buildFilterGroups(facets, names, selected) {
  return searchFilters
    .map((filter) => ({
      parameter: filter.parameter,
      legend: filter.legend,
      items: optionsFor(filter, facets, names, selected[filter.parameter]).map(
        ({ value, name, count }) => ({
          value,
          text: count === undefined ? name : `${name} (${count})`,
          // A name can be one long word, which the GOV.UK utility breaks at
          // the edge of a narrow screen (WCAG 1.4.10)
          label: { classes: breakLongWords },
          checked: selected[filter.parameter].includes(value)
        })
      )
    }))
    .filter(({ items }) => items.length > 0)
}

function withoutValue(selected, parameter, value) {
  return {
    ...selected,
    [parameter]: selected[parameter].filter((entry) => entry !== value)
  }
}

function buildSelectedFilters(searchWords, selected, names) {
  return searchFilters.flatMap(({ parameter, names: list }) =>
    selected[parameter].map((value) => ({
      text: names[list].get(value),
      removeHref: searchAddress({
        searchWords,
        selected: withoutValue(selected, parameter, value)
      })
    }))
  )
}

/**
 * "[Type] owned by [organisation], in the [domain] domain. Last updated
 * [date]." Anything the lists can't name is left out.
 */
function describeResult({
  typeName,
  organisationName,
  domainName,
  lastUpdated
}) {
  const owner = [typeName, organisationName && `owned by ${organisationName}`]
    .filter(Boolean)
    .join(' ')
  const about = [owner, domainName && `in the ${domainName} domain`]
    .filter(Boolean)
    .join(', ')

  return [
    about && `${capitalised(about)}.`,
    lastUpdated && `Last updated ${lastUpdated}.`
  ]
    .filter(Boolean)
    .join(' ')
}

function countText(total) {
  return `${total.toLocaleString('en-GB')} data asset${total === 1 ? '' : 's'}`
}

function titleFor(totalPages, page, hasError) {
  if (hasError || totalPages <= 1) {
    return pageTitle
  }
  return `${pageTitle} (page ${page} of ${totalPages})`
}

/**
 * @param {object} search
 * @param {ReturnType<import('./search-query.js').readSearchQuery>} search.query
 * @param {Record<string, string[]>} search.selected - the known values
 * @param {object|null} search.body - the API's results, or null when the
 * search words are refused
 * @param {Record<string, Map<string, string>>} search.names
 * @param {string|null} search.searchWordsError
 */
export function buildSearchView({
  query,
  selected,
  body,
  names,
  searchWordsError
}) {
  const { searchWords, page } = query
  const totalPages = body?.meta.page.totalPages ?? 0
  const filterGroups = buildFilterGroups(
    body?.meta.facets ?? null,
    names,
    selected
  )
  const selectedFilters = buildSelectedFilters(searchWords, selected, names)

  return {
    pageTitle: titleFor(totalPages, page, searchWordsError !== null),
    hasErrors: searchWordsError !== null,
    searchWords,
    searchWordsError,
    filterGroups,
    selectedFilters,
    clearFiltersHref:
      selectedFilters.length > 0 ? searchAddress({ searchWords }) : null,
    hasResults: body !== null,
    resultCount: body ? countText(body.meta.total) : null,
    results: body
      ? readDataAssetSummaries(body, {
          dataAssetTypes: names.dataAssetTypes,
          domains: names.domains,
          organisations: names.organisations
        }).map((summary) => ({
          ...summary,
          details: describeResult(summary)
        }))
      : [],
    pagination: buildPagination({
      page,
      totalPages,
      hrefFor: (target) =>
        searchAddress({ searchWords, selected, page: target })
    })
  }
}
