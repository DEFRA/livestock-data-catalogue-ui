import { textFieldView } from '#/server/common/helpers/forms/field-view.js'
import {
  formField,
  textRule
} from '#/server/common/helpers/forms/form-checks.js'

/**
 * A question answered in words (UI-PAGES.md section 5.5): a text box, or a
 * character count. The API member is an attribute. Text is trimmed and its line
 * breaks made `\n` (`textRule`), and blank optional text is sent as `null`,
 * which removes the old answer (UI-PAGES.md section 1).
 *
 * Every kind of question has the same functions, so a page doesn't need to
 * know which kind it asks (see field-kinds.js).
 */

const lineBreaks = /\r\n?/g

export const textField = {
  inputs: (field) => [field.id],

  formRule: (field) => ({ [field.id]: formField }),

  values: (field, { data }) => ({
    [field.id]: data.attributes[field.member] ?? ''
  }),

  read: (field, values) => values[field.id] ?? '',

  rule: (field) =>
    textRule({
      isRequired: field.isRequired,
      requiredMessage: field.messages.REQUIRED,
      max: field.maxLength,
      tooLongMessage: field.messages.TOO_LONG
    }),

  document: (field, value) => ({
    attributes: { [field.member]: value === '' ? null : value }
  }),

  view: textFieldView,

  canonical: (field, values) =>
    (values[field.id] ?? '').replaceAll(lineBreaks, '\n').trim(),

  describe: () => ({}),

  pointers: (field) => [`/data/attributes/${field.member}`]
}
