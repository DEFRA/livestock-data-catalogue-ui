import {
  chooseMessages,
  descriptionField,
  singleQuestion
} from './question-helpers.js'

/**
 * Access rights and provenance (UI-PAGES.md section 5.5): who can use the
 * data, where it comes from and who created it. The creator is chosen from the
 * registered people (S03), and an administrator can register a person who is
 * not listed.
 */

const section = 'access-and-provenance'

export const accessQuestions = [
  singleQuestion({
    path: 'access-and-provenance/access-rights',
    section,
    heading: 'Who can access and use the data?',
    field: descriptionField({
      member: 'accessRightsDescription',
      name: 'Access rights',
      required: 'Enter who can access and use the data',
      hint: 'Say whether it is open, restricted or shared under an agreement, and who can use it'
    })
  }),
  singleQuestion({
    path: 'access-and-provenance/provenance',
    section,
    heading: 'Where does the data come from?',
    field: descriptionField({
      member: 'provenanceDescription',
      name: 'Provenance',
      required: 'Enter where the data comes from',
      hint: 'Say where it comes from, who has held it and how it has been changed'
    })
  }),
  singleQuestion({
    path: 'access-and-provenance/creator',
    section,
    heading: 'Who created the data?',
    afterFields: {
      paragraphs: [
        'If the person is not listed, they need to be added to the catalogue first.'
      ],
      hasRegisterPersonLink: true
    },
    field: {
      type: 'radios',
      member: 'creator',
      // The registered people, every one (UD24), whose records are `people`
      list: 'people',
      hint: 'The person who first produced it',
      messages: {
        ...chooseMessages('Select who created the data'),
        CHOOSE_REGISTERED_PERSON: 'Select who created the data'
      }
    }
  })
]
