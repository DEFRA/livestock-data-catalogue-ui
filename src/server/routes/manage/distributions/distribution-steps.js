import { newDataServiceValue, pageOf } from './distribution-words.js'

const nameSlug = 'name'
const dataServiceSlug = 'data-service'
const addDataServiceSlug = 'add-data-service'
export const questionOrder = Object.freeze([
  'type',
  'access-method',
  'format',
  'authentication',
  'licence',
  'addresses',
  dataServiceSlug,
  'version-and-size'
])
const firstQuestion = questionOrder[0]

function stepTo(slug, { distributionId }) {
  return { path: pageOf(slug), params: { distributionId } }
}

function slugAfter(slug) {
  if (slug === nameSlug) {
    return firstQuestion
  }

  const asked = slug === addDataServiceSlug ? dataServiceSlug : slug
  return questionOrder[questionOrder.indexOf(asked) + 1]
}

function slugBefore(slug) {
  return slug === firstQuestion
    ? nameSlug
    : questionOrder[questionOrder.indexOf(slug) - 1]
}

export function stepsFor(slug) {
  return {
    previous({ isAdding, params }) {
      if (slug === addDataServiceSlug) {
        return stepTo(dataServiceSlug, params)
      }

      const before = isAdding ? slugBefore(slug) : undefined
      return before ? stepTo(before, params) : null
    },

    next({ isAdding, params, answers }) {
      if (
        slug === dataServiceSlug &&
        answers.dataService === newDataServiceValue
      ) {
        return stepTo(addDataServiceSlug, params)
      }

      const after = isAdding ? slugAfter(slug) : undefined
      return after ? stepTo(after, params) : null
    }
  }
}

export const addSteps = {
  previous: () => null,
  next: ({ saved }) => ({
    ...stepTo(firstQuestion, { distributionId: saved.data.id }),
    isAdding: true
  })
}
