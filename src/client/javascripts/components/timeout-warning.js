import { ConfigurableComponent } from 'govuk-frontend'

/**
 * The timeout warning (WCAG 2.2.1, ADR 0014): opens a dialog shortly before the
 * session's idle limit ends, counts down, and lets the user stay signed in.
 * The server tells the page the idle time and the warning time in data
 * attributes, so no inline script is needed. Without JavaScript, or in a
 * browser with no <dialog>, there is no warning: the limits still apply on the
 * server and the signed out page says what happened.
 *
 * Loading a page is a request, which starts the idle time again, so the count
 * starts when the page loads, and starts again when the user stays signed in
 * or when the same browser uses the service in another tab.
 */

const millisecondsInSecond = 1000
const secondsInMinute = 60
// A page that took longer than this to load has timing that is no guide, and a
// browser with no timing is counted from this long before now
const maxPageLoadMs = 60000
const requestMarginMs = 2000
// The longest delay setTimeout accepts (2 ** 31 - 1). A longer one fires at once
const maxTimerDelayMs = 2147483647
// The seconds left at which the status says the time again, apart from each
// whole minute, so a screen reader isn't interrupted every second
const announceAtSeconds = [30, 10]
const httpStatus = { noContent: 204, unauthorized: 401 }
const keepAliveResult = {
  extended: 'extended',
  ended: 'ended',
  failed: 'failed'
}
const channelName = 'app-timeout-warning'
const activityMessage = 'activity'
const formContentType = 'application/x-www-form-urlencoded'

function plural(count, unit) {
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

/**
 * The time left in words, shown and said the same way: whole minutes while
 * there is a minute or more, rounded down so it never promises more time than
 * there is, then seconds.
 * @param {number} secondsLeft - a whole number of seconds
 * @returns {string} for example "2 minutes", "1 minute" or "30 seconds"
 */
export function describeTimeLeft(secondsLeft) {
  return secondsLeft >= secondsInMinute
    ? plural(Math.floor(secondsLeft / secondsInMinute), 'minute')
    : plural(secondsLeft, 'second')
}

/**
 * The seconds left, below the time the warning opens at, at which the polite
 * status says the time again: each whole minute, then 30 and 10 seconds.
 * @param {number} secondsAtOpen
 * @returns {number[]} from the most to the least time left
 */
export function announcementPoints(secondsAtOpen) {
  const points = []
  for (
    let minutes = Math.floor((secondsAtOpen - 1) / secondsInMinute);
    minutes >= 1;
    minutes--
  ) {
    points.push(minutes * secondsInMinute)
  }

  return [...points, ...announceAtSeconds].filter(
    (seconds) => seconds < secondsAtOpen
  )
}

function isPositiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

/**
 * When the request that sent this page was made, from the browser's
 * navigation timing: the server started the idle time again when it accepted
 * that request, so the count starts then, not when the page's script runs.
 * A browser with no navigation timing, a page restored from the browser's
 * cache, or a page that took too long to load (so its timing is no guide) is
 * counted from a little before now.
 * @param {Window} win
 * @param {number} now - the time now, in milliseconds since 1970
 * @returns {number} milliseconds since 1970
 */
export function requestTime(win, now) {
  const [entry] = win.performance?.getEntriesByType?.('navigation') ?? []
  const origin = win.performance?.timeOrigin
  const start = entry?.requestStart

  if (typeof origin === 'number' && typeof start === 'number') {
    const requestedAt = origin + start
    const ageMs = now - requestedAt
    if (Number.isFinite(requestedAt) && ageMs >= 0 && ageMs <= maxPageLoadMs) {
      return requestedAt
    }
  }

  return now - requestMarginMs
}

export class TimeoutWarning extends ConfigurableComponent {
  static moduleName = 'app-timeout-warning'

  static defaults = Object.freeze({
    idleSeconds: 0,
    warningSeconds: 0,
    timedOutUrl: '/auth/timed-out'
  })

  static schema = Object.freeze({
    properties: {
      idleSeconds: { type: 'number' },
      warningSeconds: { type: 'number' },
      timedOutUrl: { type: 'string' }
    }
  })

  /**
   * @param {Element | null} $root - the <dialog>
   * @param {{ idleSeconds?: number, warningSeconds?: number, timedOutUrl?: string }} [config]
   */
  constructor($root, config = {}) {
    super($root, config)

    const { idleSeconds, warningSeconds } = this.config
    if (
      !isPositiveNumber(idleSeconds) ||
      !isPositiveNumber(warningSeconds) ||
      warningSeconds >= idleSeconds
    ) {
      throw new TypeError(
        'The timeout warning needs an idle time and a shorter warning time, in seconds'
      )
    }

    // A browser with no <dialog> has no warning
    if (typeof this.$root.showModal !== 'function') {
      return
    }

    this.document = this.$root.ownerDocument
    this.$countdown = this.$root.querySelector(
      '[data-app-timeout-warning-countdown]'
    )
    this.$status = this.$root.querySelector('[data-app-timeout-warning-status]')
    this.$error = this.$root.querySelector('[data-app-timeout-warning-error]')
    this.$form = this.$root.querySelector('[data-app-timeout-warning-form]')
    this.isOpen = false
    this.isSending = false
    this.hasTimedOut = false
    this.timer = undefined
    this.endsAt = 0
    this.announcements = []

    this.addListeners()
    this.listenForOtherTabs()
    this.restart(requestTime(this.document.defaultView, Date.now()))
    this.tellOtherTabs()
  }

  addListeners() {
    this.$root
      .querySelector('[data-app-timeout-warning-stay]')
      .addEventListener('click', (event) => {
        event.preventDefault()
        this.staySignedIn()
      })

    // Escape does what "Stay signed in" does (HMRC's pattern): it is not a way
    // to close the warning and leave the session running out
    this.$root.addEventListener('cancel', (event) => {
      event.preventDefault()
      this.staySignedIn()
    })

    // Some browsers close a dialog on a second Escape whatever the page did
    this.$root.addEventListener('close', () => {
      if (this.isOpen) {
        this.staySignedIn()
      }
    })

    // A hidden tab's timers can run late, so look again when it is shown
    this.document.addEventListener('visibilitychange', () => {
      if (!this.document.hidden) {
        this.refresh()
      }
    })
  }

  listenForOtherTabs() {
    if (typeof BroadcastChannel !== 'function') {
      return
    }

    this.channel = new BroadcastChannel(channelName)
    this.channel.addEventListener('message', (event) => {
      if (event.data === activityMessage) {
        this.otherTabWasUsed()
      }
    })
  }

  tellOtherTabs() {
    this.channel?.postMessage(activityMessage)
  }

  /** The user used the service in another tab, which starts the idle time again */
  otherTabWasUsed() {
    this.closeWarning()
    this.restart()
  }

  /**
   * Starts counting the idle time from when the request that started it was
   * made, which is earlier than now: the server started the idle time again
   * when it accepted the request, before the page came back.
   * @param {number} [fromMs] - the time of that request
   */
  restart(fromMs = Date.now()) {
    this.endsAt = fromMs + this.config.idleSeconds * millisecondsInSecond
    this.refresh()
  }

  /** Works out what to do next: wait for the warning, or go on counting down */
  refresh() {
    clearTimeout(this.timer)
    if (this.hasTimedOut) {
      return
    }

    if (this.endsAt <= Date.now()) {
      this.timeOut()
      return
    }

    if (this.isOpen) {
      this.tick()
      return
    }

    const waitMs =
      this.endsAt -
      this.config.warningSeconds * millisecondsInSecond -
      Date.now()
    if (waitMs <= 0) {
      this.openWarning()
      return
    }

    this.timer = setTimeout(
      () => this.refresh(),
      Math.min(waitMs, maxTimerDelayMs)
    )
  }

  openWarning() {
    this.isOpen = true
    this.returnFocusTo = this.document.activeElement
    this.$error.hidden = true
    this.$root.showModal()

    const secondsLeft = this.secondsLeft()
    this.announcements = announcementPoints(secondsLeft)
    this.say(describeTimeLeft(secondsLeft))
    this.tick()
  }

  secondsLeft() {
    return Math.ceil((this.endsAt - Date.now()) / millisecondsInSecond)
  }

  /** Shows the time left, and goes on to the signed out page when it has run out */
  tick() {
    clearTimeout(this.timer)
    const msLeft = this.endsAt - Date.now()
    if (msLeft <= 0) {
      this.timeOut()
      return
    }

    const secondsLeft = Math.ceil(msLeft / millisecondsInSecond)
    const text = describeTimeLeft(secondsLeft)
    if (this.$countdown.textContent !== text) {
      this.$countdown.textContent = text
    }
    this.announceIfDue(secondsLeft)

    this.timer = setTimeout(
      () => this.tick(),
      msLeft % millisecondsInSecond || millisecondsInSecond
    )
  }

  announceIfDue(secondsLeft) {
    let due
    while (
      this.announcements.length > 0 &&
      secondsLeft <= this.announcements[0]
    ) {
      due = this.announcements.shift()
    }

    if (due !== undefined) {
      this.say(describeTimeLeft(due))
    }
  }

  /** Changes the polite status that a screen reader reads */
  say(timeLeft) {
    this.$status.textContent = `For your security, we will sign you out in ${timeLeft}.`
  }

  async staySignedIn() {
    if (this.isSending || this.hasTimedOut) {
      return
    }

    this.isSending = true
    // Counted from when the request is sent, which is before the server
    // starts the idle time again, so the count is never later than the end
    const sentAt = Date.now()
    // Hidden while the request is sent, so a second failure shows the error
    // again and a screen reader says it again
    this.$error.hidden = true
    const result = await this.sendKeepAlive()
    this.isSending = false

    if (result === keepAliveResult.extended) {
      this.closeWarning()
      this.restart(sentAt)
      this.tellOtherTabs()
    } else if (result === keepAliveResult.ended) {
      this.timeOut()
    } else {
      this.showError()
    }
  }

  /**
   * Sends the page's CSRF token to the server, which starts the idle time again.
   * @returns {Promise<string>} one of keepAliveResult
   */
  async sendKeepAlive() {
    try {
      const response = await fetch(this.$form.action, {
        method: 'POST',
        headers: { 'Content-Type': formContentType },
        body: new URLSearchParams(new FormData(this.$form)),
        credentials: 'same-origin',
        redirect: 'manual'
      })

      if (response.status === httpStatus.noContent) {
        return keepAliveResult.extended
      }

      return response.status === httpStatus.unauthorized
        ? keepAliveResult.ended
        : keepAliveResult.failed
    } catch {
      return keepAliveResult.failed
    }
  }

  /** The request failed, so the user is told, and the countdown goes on */
  showError() {
    this.$error.hidden = false
    if (!this.$root.open) {
      this.$root.showModal()
    }
  }

  closeWarning() {
    if (!this.isOpen) {
      return
    }

    this.isOpen = false
    this.$root.close()
    // Browsers return focus too; this makes sure it goes back to where it was
    if (this.returnFocusTo?.isConnected) {
      this.returnFocusTo.focus()
    }
  }

  /** Nothing is sent: the signed out page tells the user what happened */
  timeOut() {
    this.hasTimedOut = true
    clearTimeout(this.timer)
    this.navigateTo(this.config.timedOutUrl)
  }

  /** Separate, so a test can replace it: jsdom can't navigate */
  navigateTo(url) {
    this.document.defaultView.location.assign(url)
  }
}
