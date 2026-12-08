import { newDataServiceValue, pageOf } from './distribution-words.js'

/**
 * The steps of adding a distribution (UI-PAGES.md section 5.7): its name, which
 * saves it, then each question in turn, then back to the distributions. While
 * adding, the back link goes to the page before and a save goes on to the page
 * after, and the user sees them through to the last. A user who changes one
 * answer from the summary goes back to the summary instead.
 *
 * The question that asks which data service delivers the distribution can
 * lead to a page that adds one first, whether or not the user is adding, and
 * that page leads back to the question for adding, and on from the question
 * when it is done.
 */

const nameSlug = 'name'
const dataServiceSlug = 'data-service'
const addDataServiceSlug = 'add-data-service'
// The questions, in the order they are asked when a distribution is added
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

/**
 * The page after this one, for the user who is adding.
 * @param {string} slug - this page
 * @returns {string|undefined} nothing after the last question
 */
function slugAfter(slug) {
  if (slug === nameSlug) {
    return firstQuestion
  }

  // Adding a data service stands in for the question that asked for it
  const asked = slug === addDataServiceSlug ? dataServiceSlug : slug
  return questionOrder[questionOrder.indexOf(asked) + 1]
}

/**
 * The page before this one, for the user who is adding.
 * @param {string} slug - this page
 * @returns {string|undefined} nothing before the name
 */
function slugBefore(slug) {
  return slug === firstQuestion
    ? nameSlug
    : questionOrder[questionOrder.indexOf(slug) - 1]
}

/**
 * Where a page of a distribution leads. The pages are made once, from the slug
 * of the page, and the steps are asked for what the user is doing.
 * @param {string} slug - the page's last part, such as `type`
 * @returns {{ previous: Function, next: Function }} as question-address.js
 * asks for them
 */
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

/**
 * The steps of the page that adds the distribution: the first question, which
 * starts going through the rest, for the distribution it has just made.
 */
export const addSteps = {
  previous: () => null,
  next: ({ saved }) => ({
    ...stepTo(firstQuestion, { distributionId: saved.data.id }),
    isAdding: true
  })
}
