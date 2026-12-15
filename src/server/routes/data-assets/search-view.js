import { buildPagination } from '#/server/common/helpers/pagination.js'
import { capitalised } from '#/server/common/helpers/format-values.js'
import { readDataAssetSummaries } from '#/server/common/helpers/data-assets/summaries.js'
import { searchAddress } from '#/server/common/helpers/data-assets/search-address.js'
import { searchFilters } from '#/server/common/helpers/data-assets/search-filters.js'

const pageTitle = 'Search data assets'
const breakLongWords = 'govuk-!-text-break-word'
const byName = (first, second) => first.name.localeCompare(second.name, 'en-GB')

export function keepKnownValues(selected, names) {
  return Object.fromEntries(
    searchFilters.map(({ parameter, names: list }) => [
      parameter,
      selected[parameter].filter((value) => names[list].has(value))
    ])
  )
}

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
