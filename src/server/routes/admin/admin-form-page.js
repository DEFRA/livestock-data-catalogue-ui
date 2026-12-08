import { statusCodes } from '#/server/common/constants/status-codes.js'

/**
 * Shows a page of an administration form with `form.njk` (UI-PAGES.md section
 * 6): with status 400 when it shows errors, so the answers the user typed are
 * kept and the GOV.UK error pattern is on the page.
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {object} view - what `form.njk` shows: the page title, the heading
 * or caption, the form's address, the back link, the button, the components
 * and the error summary
 * @param {object|null} formErrors - null when the page has no errors
 */
export function renderForm(h, view, formErrors) {
  const response = h.view('admin/form', view)
  return formErrors ? response.code(statusCodes.badRequest) : response
}
