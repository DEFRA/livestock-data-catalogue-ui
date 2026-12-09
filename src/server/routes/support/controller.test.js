import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'

const feedbackEmail = 'feedback@example.gov.uk'
const otherFeedbackEmail = 'another-mailbox@example.gov.uk'
const emailPattern = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
const minute = 60 * 1000
const hour = 60 * minute
const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: 'fake-access-token'
  }
}
const pages = [
  {
    name: 'Report a problem',
    url: '/report-a-problem',
    title: 'Report a problem'
  },
  {
    name: 'Accessibility statement',
    url: '/accessibility-statement',
    title: 'Accessibility statement'
  },
  {
    name: 'Privacy notice',
    url: '/privacy',
    title: 'Privacy notice'
  }
]

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

/** What follows a level 2 heading, up to the next one. */
function sectionAfter($, heading) {
  return $('main h2')
    .filter((_index, element) => normalise($(element).text()) === heading)
    .nextUntil('h2')
}

function headingsOf($, level) {
  return $(`main h${level}`)
    .map((_index, heading) => normalise($(heading).text()))
    .get()
}

describe('Support pages', () => {
  beforeEach(() => {
    stubBackend()
  })

  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function load(url, auth) {
    const response = await server.inject({ method: 'GET', url, auth })
    return { response, $: cheerio.load(response.payload) }
  }

  function stubConfig(overrides) {
    const realGet = config.get.bind(config)
    vi.spyOn(config, 'get').mockImplementation((key) =>
      key in overrides ? overrides[key] : realGet(key)
    )
  }

  describe.each(pages)('$name', ({ url, title }) => {
    test('Should open without signing in', async () => {
      const { response } = await load(url)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.headers.location).toBeUndefined()
    })

    test('Should open for someone who is signed in, with the Sign out link', async () => {
      const { response, $ } = await load(url, signedIn)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('.govuk-service-navigation').text()).toContain('Sign out')
    })

    test('Should have its own page title, and the same words as its only heading 1', async () => {
      const { $ } = await load(url)

      expect(normalise($('head > title').text())).toBe(
        `${title} – Livestock Data Catalogue`
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1').text())).toBe(title)
      expect($('h1').hasClass('govuk-heading-xl')).toBe(true)
    })

    test('Should keep its page out of the browser cache, and set no cookie but the CSRF one', async () => {
      const { response } = await load(url)
      const cookieNames = [response.headers['set-cookie']]
        .flat()
        .filter(Boolean)
        .map((cookie) => cookie.split('=')[0])

      expect(response.headers['cache-control']).toBe('no-store')
      expect(cookieNames).toEqual(['crumb'])
    })

    test('Should be in the content grid, with no form and no script of its own', async () => {
      const { $ } = await load(url)

      expect($('main .govuk-grid-column-two-thirds')).toHaveLength(1)
      expect($('main form')).toHaveLength(0)
      expect($('main script')).toHaveLength(0)
    })

    test('Should not mention the prototype or made-up data', async () => {
      const { $ } = await load(url)

      expect($('header, main, footer').text()).not.toMatch(
        /prototype|made[- ]up|lorem|todo|\btbc\b/i
      )
    })

    test('Should show no email address but the feedback address from the settings', async () => {
      const { response } = await load(url)
      const addresses = new Set(response.payload.match(emailPattern) ?? [])

      expect([...addresses].every((address) => address === feedbackEmail)).toBe(
        true
      )
    })
  })

  describe('Report a problem', () => {
    test('Should tell people how to report a problem or give feedback, by email', async () => {
      const { $ } = await load('/report-a-problem')
      const content = normalise($('main').text())

      expect(content).toContain(
        'Use this page to report a problem with the Livestock Data Catalogue or to give feedback.'
      )
      expect(content).toContain(
        'Do not include personal data or anything above OFFICIAL in your message.'
      )
    })

    test('Should link to the feedback address from the settings, with a subject', async () => {
      const { $ } = await load('/report-a-problem')
      const mailtoLinks = $('main a[href^="mailto:"]')

      expect(mailtoLinks).toHaveLength(1)
      expect(mailtoLinks.attr('href')).toBe(
        `mailto:${feedbackEmail}?subject=Livestock%20Data%20Catalogue%3A%20report%20a%20problem`
      )
      expect(normalise(mailtoLinks.text())).toBe(feedbackEmail)
    })

    test('Should use whichever feedback address is set, not a fixed one', async () => {
      stubConfig({ feedbackEmail: otherFeedbackEmail })

      const { $ } = await load('/report-a-problem')

      expect($('main a[href^="mailto:"]').attr('href')).toContain(
        `mailto:${otherFeedbackEmail}?`
      )
      expect($('main').text()).toContain(otherFeedbackEmail)
      expect($('main').text()).not.toContain(feedbackEmail)
    })

    test('Should link the accessibility statement, for accessibility problems', async () => {
      const { $ } = await load('/report-a-problem')

      expect($('main a[href="/accessibility-statement"]').text().trim()).toBe(
        'accessibility statement'
      )
    })

    test('Should link back to the home page', async () => {
      const { $ } = await load('/report-a-problem')
      const returnLink = $('main a').filter(
        (_index, link) =>
          normalise($(link).text()) === 'Return to the Livestock Data Catalogue'
      )

      expect(returnLink).toHaveLength(1)
      expect(returnLink.attr('href')).toBe('/')
    })

    test('Should be where the phase banner’s feedback link goes', async () => {
      const { $ } = await load('/report-a-problem')

      expect($('.govuk-phase-banner a').attr('href')).toBe('/report-a-problem')
    })
  })

  describe('Accessibility statement', () => {
    test('Should follow the GOV.UK model statement’s structure', async () => {
      const { $ } = await load('/accessibility-statement')

      expect(headingsOf($, 2)).toEqual([
        'How accessible this service is',
        'Feedback and contact information',
        'Reporting accessibility problems with this service',
        'Enforcement procedure',
        'Technical information about this service’s accessibility',
        'Compliance status',
        'Non-accessible content',
        'What we are doing to improve accessibility',
        'Preparation of this accessibility statement'
      ])
    })

    test('Should not claim anything about the service that has not been checked', async () => {
      const { $ } = await load('/accessibility-statement')

      expect(normalise($('main').text())).not.toMatch(
        /as simple as possible|easy to understand|plain English/i
      )
    })

    test('Should say who runs the service and what people should be able to do', async () => {
      const { $ } = await load('/accessibility-statement')
      const content = normalise($('main').text())

      expect(content).toContain(
        'run by the Department for Environment, Food and Rural Affairs (Defra)'
      )
      expect(content).toContain(
        'zoom in up to 300% without the text spilling off the screen'
      )
      expect(content).toContain('navigate the service using just a keyboard')
      expect($('main a[href="https://mcmw.abilitynet.org.uk/"]')).toHaveLength(
        1
      )
    })

    test('Should not claim the service meets the standard before it has been audited', async () => {
      const { $ } = await load('/accessibility-statement')
      const content = normalise($('main').text())

      expect(content).toContain(
        'has not yet been tested against the Web Content Accessibility Guidelines (WCAG) version 2.2 AA standard'
      )
      expect(content).not.toMatch(/fully compliant|meets the (WCAG|standard)/i)
    })

    test('Should list what we know does not work, from the configured idle and warning times', async () => {
      const { $ } = await load('/accessibility-statement')
      const content = normalise($('main').text())

      expect(content).toContain(
        'You are signed out after 4 hours without using the service. The service warns you 2 minutes before this happens, and you can choose to stay signed in, but the warning needs JavaScript and a browser that supports the HTML dialog element. If yours does not, you are signed out without a warning and you cannot ask for more time.'
      )
      expect(content).toContain(
        'WCAG 2.2 success criterion 2.2.1 (Timing Adjustable)'
      )
      expect(content).not.toContain(
        'does not warn you before this happens, and'
      )
    })

    test('Should say the warning has not been tested with assistive technology, and that it will be', async () => {
      const { $ } = await load('/accessibility-statement')
      const content = normalise($('main').text())

      expect(content).toContain(
        'We have not yet tested the warning with screen readers or other assistive technology'
      )
      expect(content).toContain(
        'We will test the warning before you are signed out with a keyboard and with screen readers.'
      )
      expect(content).not.toContain('We plan to add a warning')
    })

    test('Should follow the idle time and the warning time when they are changed', async () => {
      stubConfig({
        'session.cookie.ttl': 2 * hour,
        'session.warningSeconds': 90
      })

      const { $ } = await load('/accessibility-statement')

      expect(normalise($('main').text())).toContain(
        'You are signed out after 2 hours without using the service. The service warns you 90 seconds before this happens'
      )
    })

    test('Should say you are also signed out a fixed time after you sign in, from the configured limit', async () => {
      const { $ } = await load('/accessibility-statement')

      expect(normalise($('main').text())).toContain(
        'You are also signed out 21 hours after you sign in, however much you use the service. The service does not warn you before this happens.'
      )
    })

    test('Should follow the absolute session limit when it is changed', async () => {
      stubConfig({ 'session.absoluteTtl': 8 * hour })

      const { $ } = await load('/accessibility-statement')

      expect(normalise($('main').text())).toContain(
        'You are also signed out 8 hours after you sign in'
      )
    })

    test('Should give the feedback address, and the enforcement procedure', async () => {
      const { $ } = await load('/accessibility-statement')

      expect($('main a[href^="mailto:"]').attr('href')).toContain(
        `mailto:${feedbackEmail}?subject=`
      )
      expect(
        $('main a[href="https://www.equalityadvisoryservice.com/"]')
      ).toHaveLength(1)
      expect(normalise($('main').text())).toContain(
        'Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018'
      )
    })

    test('Should say how it was tested and when it was prepared', async () => {
      const { $ } = await load('/accessibility-statement')
      const content = normalise($('main').text())

      expect(content).toContain(
        'built with components and patterns from the GOV.UK Design System'
      )
      expect(content).toContain(
        'This statement was prepared on 8 December 2026.'
      )
    })
  })

  describe('Privacy notice', () => {
    test('Should say it is a draft, in warning text, on this page only', async () => {
      const { $ } = await load('/privacy')
      const warning = $('main .govuk-warning-text')

      expect(warning).toHaveLength(1)
      expect(normalise(warning.find('.govuk-warning-text__text').text())).toBe(
        'Warning This privacy notice is a draft. It will be agreed with Defra’s data protection team before the service holds real data.'
      )
      expect(
        warning.find('.govuk-warning-text__text .govuk-visually-hidden').text()
      ).toBe('Warning')
      for (const url of [
        '/report-a-problem',
        '/accessibility-statement',
        '/cookies',
        '/auth/signed-out'
      ]) {
        const other = await load(url)

        expect(other.$('.govuk-warning-text'), url).toHaveLength(0)
      }
    })

    test('Should answer who, what, why, who sees it, how long, rights and contacts', async () => {
      const { $ } = await load('/privacy')

      expect(headingsOf($, 2)).toEqual([
        'Who is responsible for your information',
        'What information we collect and why',
        'Information about the people responsible for data assets',
        'Information about the people an administrator registers',
        'Information about the people who change a data asset',
        'Why we can use your information',
        'Who can see your information',
        'How long we keep your information',
        'Your rights and how to complain',
        'Contact us'
      ])
    })

    test('Should name the controller', async () => {
      const { $ } = await load('/privacy')

      expect(normalise($('main').text())).toContain(
        'The Department for Environment, Food and Rural Affairs (Defra) is the controller'
      )
    })

    test('Should say what the service holds about the people who sign in, and nothing it does not hold', async () => {
      const { $ } = await load('/privacy')
      const content = normalise(
        sectionAfter($, 'What information we collect and why').text()
      )

      expect(content).toContain('your name')
      expect(content).toContain('your email address')
      expect(content).toContain('Microsoft Entra ID')
      expect(content).toContain('object ID')
      expect(content).toContain('access token')
      expect(content).not.toMatch(
        /data owner|data steward|organisation[s]? and email|catalogue managers|approved/i
      )
    })

    test('Should say that the words you search for reach the platform’s logs, and not to search for a person', async () => {
      const { $ } = await load('/privacy')
      const content = normalise(
        sectionAfter($, 'What information we collect and why').text()
      )

      expect(content).toContain(
        'When you search for data assets, the words you search for are sent to the catalogue system, which finds the data assets that match. They are part of the address of the search page, so the platform’s logs keep them. Do not search for the name of a person.'
      )
      expect(content).toContain(
        'Our own logs do not hold your name, email address, object ID, tokens or the words you search for.'
      )
    })

    test('Should cover the staff who sign in and the staff named as responsible for a data asset, in its introduction', async () => {
      const { $ } = await load('/privacy')

      expect(
        normalise($('main > .govuk-grid-row p.govuk-body').first().text())
      ).toBe(
        'This notice explains how the Livestock Data Catalogue website uses information about the Defra staff who sign in to it, about Defra staff who are named in the catalogue as responsible for a data asset, and about Defra staff who change a data asset. It does not cover other Defra services.'
      )
    })

    test('Should say what the data asset page shows about the people responsible for a data asset, where it comes from and who sees it', async () => {
      const { $ } = await load('/privacy')
      const section = sectionAfter(
        $,
        'Information about the people responsible for data assets'
      )
      const content = normalise(section.text())

      expect(content).toContain(
        'What is shown: when someone opens a data asset, this service shows'
      )
      expect(
        section
          .find('li')
          .map((_index, item) => normalise($(item).text()))
          .get()
      ).toEqual([
        'the name, organisation and email address of its current data owner and data stewards',
        'the name of the person who created it and the name of the person who last reviewed it'
      ])
      expect(content).toContain(
        'Where it comes from: the catalogue system gives this service the people named for each data asset. It reads each person’s name and email address from Microsoft Entra ID when the page is opened.'
      )
      expect(content).toContain(
        'Who can see it: anyone who is signed in to the catalogue.'
      )
      expect(content).toContain(
        'the page says that the name is not available, or that the person is no longer in Microsoft Entra ID'
      )
    })

    test('Should say that it keeps no copy of the names and email addresses of the people responsible for data assets', async () => {
      const { $ } = await load('/privacy')
      const content = normalise(
        sectionAfter(
          $,
          'Information about the people responsible for data assets'
        ).text()
      )

      expect(content).toContain(
        'This service does not keep a copy of these names or email addresses.'
      )
    })

    test('Should say how to ask for a correction, with the feedback address', async () => {
      const { $ } = await load('/privacy')
      const section = sectionAfter(
        $,
        'Information about the people responsible for data assets'
      )
      const link = section.find('a')

      expect(normalise(section.text())).toContain(
        'To ask for a correction, email'
      )
      expect(link.text()).toBe(feedbackEmail)
      expect(link.attr('href')).toBe(
        'mailto:feedback@example.gov.uk?subject=Livestock%20Data%20Catalogue%3A%20privacy'
      )
    })

    test('Should not say the approver is shown, because catalogue users never see one', async () => {
      const { $ } = await load('/privacy')
      const content = normalise(
        sectionAfter(
          $,
          'Information about the people responsible for data assets'
        ).text()
      )

      expect(content).not.toMatch(/approv/i)
    })

    test('Should say what registering a person types, shows, keeps and stores, and that the name is in no address or log', async () => {
      const { $ } = await load('/privacy')
      const content = normalise(
        sectionAfter(
          $,
          'Information about the people an administrator registers'
        ).text()
      )

      expect(content).toContain(
        'It is sent in the body of a request, never in a web address, so the platform’s logs of addresses do not hold it.'
      )
      expect(content).toContain(
        'The administrator then sees the name and email address of each person found, and chooses one.'
      )
      expect(content).toContain(
        'The list of registered people shows each person’s name, email address and organisation to catalogue administrators.'
      )
      expect(content).toContain(
        'the name typed, and the name, email address and object ID of each person found, are kept on our servers in the administrator’s session until the administrator chooses one of them. Then only the chosen person’s name and object ID are kept, and the rest are deleted. They are kept until the person is registered, the administrator starts a new search, or the session ends, which is at most 4 hours after the administrator last uses the service. They are deleted when the administrator signs out.'
      )
      expect(content).toContain(
        'The name of the person who has just been registered is kept until the confirmation page has been shown once. Our own logs do not hold them.'
      )
      expect(content).toContain(
        'What the catalogue system stores: only the person’s object ID and their organisation.'
      )
    })

    test('Should follow the session cache time in the section about registering people', async () => {
      stubConfig({ 'session.cache.ttl': 2 * hour })

      const { $ } = await load('/privacy')

      expect(
        normalise(
          sectionAfter(
            $,
            'Information about the people an administrator registers'
          ).text()
        )
      ).toContain('at most 2 hours after the administrator last uses')
    })

    test('Should give the feedback address to ask about being registered', async () => {
      const { $ } = await load('/privacy')
      const link = sectionAfter(
        $,
        'Information about the people an administrator registers'
      ).find('a')

      expect(link.text()).toBe(feedbackEmail)
    })

    test('Should say what the change history shows about the people who change a data asset, where it comes from and who sees it', async () => {
      const { $ } = await load('/privacy')
      const section = sectionAfter(
        $,
        'Information about the people who change a data asset'
      )
      const content = normalise(section.text())

      expect(content).toContain(
        'What is shown: the change history of a data asset lists each change, with'
      )
      expect(
        section
          .find('li')
          .map((_index, item) => normalise($(item).text()))
          .get()
      ).toEqual([
        'the date and time of the change',
        'what changed, with the old and new values',
        'the name of the person who made it, and the role they acted in'
      ])
      expect(content).toContain(
        'Where it comes from: the catalogue system records who made each change by their object ID and role. It reads each person’s name from Microsoft Entra ID when the history is opened, for the person who made the change and for anyone a value names.'
      )
      expect(content).toContain(
        'the page says that the name is not available, or that the person is no longer in Microsoft Entra ID'
      )
      expect(content).toContain(
        'Who can see it: the people who manage the data asset. Catalogue users cannot see a change history.'
      )
      expect(content).not.toContain('data stewards of the data asset')
    })

    test('Should say the old and new values can name other staff: data owners, data stewards, data custodians and contact points', async () => {
      const { $ } = await load('/privacy')
      const content = normalise(
        sectionAfter(
          $,
          'Information about the people who change a data asset'
        ).text()
      )

      expect(content).toContain(
        'The old and new values can name other Defra staff, such as the data owners, data stewards, data custodians and contact points of a data asset, when a change adds, ends or changes who is responsible for it.'
      )
    })

    test('Should say it keeps no copy of the names in the change history, and that its logs do not hold them', async () => {
      const { $ } = await load('/privacy')
      const content = normalise(
        sectionAfter(
          $,
          'Information about the people who change a data asset'
        ).text()
      )

      expect(content).toContain(
        'This service does not keep a copy of these names. It shows what the catalogue system sends, and keeps nothing once the page has been sent. Our own logs do not hold them.'
      )
    })

    test('Should say how long the change history is kept: as long as the data asset, and deleted with a draft', async () => {
      const { $ } = await load('/privacy')
      const content = normalise(
        sectionAfter(
          $,
          'Information about the people who change a data asset'
        ).text()
      )

      expect(content).toContain(
        'The change history is kept for as long as the data asset is kept. Deleting a draft that has never been published deletes its change history with it.'
      )
    })

    test('Should give the feedback address to ask about the change history', async () => {
      const { $ } = await load('/privacy')
      const link = sectionAfter(
        $,
        'Information about the people who change a data asset'
      ).find('a')

      expect(link.text()).toBe(feedbackEmail)
    })

    test('Should give the lawful basis: public task, UK GDPR Article 6(1)(e)', async () => {
      const { $ } = await load('/privacy')
      const section = $('main h2')
        .filter(
          (_index, heading) =>
            normalise($(heading).text()) === 'Why we can use your information'
        )
        .nextUntil('h2')

      expect(normalise(section.text())).toContain(
        'public task, which is Article 6(1)(e) of the UK GDPR'
      )
    })

    test('Should say who can see it, that there are no analytics, and that it is not shared', async () => {
      const { $ } = await load('/privacy')
      const content = normalise($('main').text())

      expect(content).toContain(
        'No page of this service shows your sign-in details to anyone else. If you are registered in the catalogue as responsible for a data asset, the page of that data asset shows your name, organisation and email address to anyone who is signed in, as described above. If you change a data asset, its change history shows your name and role to the people who manage that data asset, as described above.'
      )
      expect(content).toContain('We do not use analytics')
      expect(content).toContain(
        'We do not share your information with other organisations'
      )
    })

    test('Should give how long the session is kept from the configured time', async () => {
      const { $ } = await load('/privacy')

      expect(normalise($('main').text())).toContain(
        'for up to 4 hours after you last use the service'
      )
    })

    test('Should follow the session cache time when it is changed', async () => {
      stubConfig({ 'session.cache.ttl': 3 * hour })

      const { $ } = await load('/privacy')

      expect(normalise($('main').text())).toContain(
        'for up to 3 hours after you last use the service'
      )
    })

    test('Should say sign-in details are kept for 21 hours at most after you sign in, from the configured limit', async () => {
      const { $ } = await load('/privacy')

      expect(normalise($('main').text())).toContain(
        'We keep your sign-in details for up to 4 hours after you last use the service, and for 21 hours at most after you sign in, however much you use it. We delete them when you sign out.'
      )
    })

    test('Should follow the absolute session limit when it is changed', async () => {
      stubConfig({ 'session.absoluteTtl': 8 * hour })

      const { $ } = await load('/privacy')

      expect(normalise($('main').text())).toContain(
        'and for 8 hours at most after you sign in'
      )
    })

    test('Should say that the address you asked for, with any search words, is kept for the sign-in state time if you have to sign in', async () => {
      const { $ } = await load('/privacy')

      expect(normalise($('main').text())).toContain(
        'If you have to sign in, or your session ends, we keep the address of the page you asked for, including any words you were searching for, for 10 minutes, so we can return you to it after you sign in.'
      )
    })

    test('Should follow the sign-in state time when it is changed', async () => {
      stubConfig({ 'auth.stateTtl': 30 * minute })

      const { $ } = await load('/privacy')

      expect(normalise($('main').text())).toContain(
        'including any words you were searching for, for 30 minutes, so we can return you'
      )
    })

    test('Should say what the catalogue system tells the service about your role, and how long it is kept, from the configured time', async () => {
      const { $ } = await load('/privacy')
      const text = normalise($('main').text())

      expect(text).toContain(
        'this service asks the catalogue system what your role is, so that it shows you only the links you can use'
      )
      expect(text).toContain(
        'We keep your role, and whether you are registered as a person in the catalogue, for up to 5 minutes after we read them. We delete them when you sign in again or sign out.'
      )

      const realGet = config.get.bind(config)
      vi.spyOn(config, 'get').mockImplementation((key) =>
        key === 'userPermissions.cacheSeconds' ? 600 : realGet(key)
      )
      const { $: changed } = await load('/privacy')

      expect(normalise(changed('main').text())).toContain(
        'for up to 10 minutes after we read them'
      )
    })

    test('Should send people to Defra’s charter for the data protection officer and their rights, including complaining to the Information Commissioner', async () => {
      const { $ } = await load('/privacy')
      const charter =
        'https://www.gov.uk/government/organisations/department-for-environment-food-rural-affairs/about/personal-information-charter'
      const rights = $('main h2')
        .filter(
          (_index, heading) =>
            normalise($(heading).text()) === 'Your rights and how to complain'
        )
        .nextUntil('h2')
      const hrefs = $('main a')
        .map((_index, link) => $(link).attr('href'))
        .get()

      expect(hrefs).toContain('/cookies')
      expect(rights.find(`a[href="${charter}"]`)).toHaveLength(1)
      expect(normalise(rights.text())).toContain(
        'contact details of Defra’s data protection officer'
      )
      expect(normalise(rights.text())).toContain(
        'the right to complain to the Information Commissioner’s Office'
      )
      expect(hrefs).toContain('https://ico.org.uk/make-a-complaint/')
    })

    test('Should use the feedback address for contact', async () => {
      const { $ } = await load('/privacy')

      expect($('main a[href^="mailto:"]').attr('href')).toContain(
        `mailto:${feedbackEmail}?subject=`
      )
    })
  })

  describe('Footer links', () => {
    test.each([
      '/report-a-problem',
      '/accessibility-statement',
      '/cookies',
      '/privacy'
    ])('Should work without signing in: %s', async (url) => {
      const { response } = await load(url)

      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test('Should be the links the footer shows, in the same order on every page', async () => {
      for (const { url } of pages) {
        const { $ } = await load(url)
        const footerLinks = $('footer .app-footer__list a')
          .map((_index, link) => $(link).attr('href'))
          .get()

        expect(footerLinks).toEqual([
          '/report-a-problem',
          '/accessibility-statement',
          '/cookies',
          '/privacy'
        ])
      }
    })

    test('Should not send anyone to GOV.UK’s own privacy notice or accessibility statement', async () => {
      const { response } = await load('/privacy')

      expect(response.payload).not.toContain('gov.uk/help/privacy-notice')
      expect(response.payload).not.toContain(
        'gov.uk/help/accessibility-statement'
      )
    })
  })
})
