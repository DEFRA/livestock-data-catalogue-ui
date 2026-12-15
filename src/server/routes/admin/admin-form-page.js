import { statusCodes } from '#/server/common/constants/status-codes.js'

export function renderForm(h, view, formErrors) {
  const response = h.view('admin/form', view)
  return formErrors ? response.code(statusCodes.badRequest) : response
}
