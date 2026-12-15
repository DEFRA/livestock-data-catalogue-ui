import { nameNotAvailable } from '../../data-assets/data-asset-people.js'

export const notProvided = 'Not provided'

function hasValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0
  }
  return typeof value === 'string' ? value.trim() !== '' : false
}

export function nameOfCode(names, code) {
  if (code === null || code === undefined) {
    return undefined
  }
  return names.get(code) ?? nameNotAvailable
}

function valueFields(value) {
  return Array.isArray(value)
    ? { kind: 'items', items: value }
    : { kind: 'text', text: value }
}

export function createRowBuilder({ canChange, linkTo }) {
  return function answerRow({
    key,
    value,
    question,
    members = [],
    isRequired = false,
    missingText,
    hiddenText
  }) {
    if (question && !hiddenText) {
      throw new TypeError(`The row "${key}" has a question but no hidden text`)
    }

    const href = canChange && question ? linkTo(question) : null
    const row = { key, hiddenText, members }

    if (hasValue(value)) {
      return { ...row, ...valueFields(value), changeHref: href }
    }
    if (isRequired && href) {
      return { ...row, kind: 'link', href, text: missingText, isAction: true }
    }

    return { ...row, ...valueFields(notProvided), changeHref: href }
  }
}

export function shownRow(key, value) {
  return {
    key,
    members: [],
    changeHref: null,
    ...valueFields(hasValue(value) ? value : notProvided)
  }
}
