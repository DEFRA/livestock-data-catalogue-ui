import {
  chooseMessages,
  descriptionField,
  shortTextField,
  singleQuestion
} from './question-helpers.js'

/**
 * About the data asset (UI-PAGES.md section 5.5): the title, the description,
 * the type, the domain and the version. The owning organisation and the
 * identifier are never asked for again (Q37).
 */

const section = 'about'

export const aboutQuestions = [
  singleQuestion({
    path: 'about/title',
    section,
    heading: 'What is the data asset called?',
    field: shortTextField({
      id: 'titleName',
      name: 'Title',
      required: 'Enter a title',
      classes: 'govuk-!-width-full',
      hint: 'Use a name people will recognise, for example Animal Movement',
      messages: {
        TITLE_NAME_IN_USE: 'A data asset with this title already exists'
      }
    })
  }),
  singleQuestion({
    path: 'about/description',
    section,
    heading: 'Describe the data asset',
    field: descriptionField({
      id: 'description',
      name: 'Description',
      required: 'Enter a description',
      hint: 'Say what data it contains, why it exists and how it can be used'
    })
  }),
  singleQuestion({
    path: 'about/type',
    section,
    heading: 'What type of data is it?',
    field: {
      type: 'radios',
      id: 'dataAssetType',
      member: 'dataAssetType',
      list: 'dataAssetTypes',
      resourceType: 'dataAssetTypes',
      messages: chooseMessages('Select the type of data')
    }
  }),
  singleQuestion({
    path: 'about/domain',
    section,
    heading: 'Which livestock domain is it in?',
    field: {
      type: 'radios',
      id: 'domain',
      member: 'domain',
      list: 'domains',
      resourceType: 'domains',
      messages: chooseMessages('Select the domain')
    }
  }),
  singleQuestion({
    path: 'about/version',
    section,
    heading: 'What version is it? (optional)',
    field: shortTextField({
      id: 'versionNumber',
      name: 'Version',
      classes: 'govuk-input--width-10',
      hint: 'For example, 2.3'
    })
  })
]
