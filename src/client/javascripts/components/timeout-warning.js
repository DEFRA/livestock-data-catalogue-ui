import { ConfigurableComponent } from 'govuk-frontend'

const millisecondsInSecond = 1000
const secondsInMinute = 60
const maxPageLoadMs = 60000
const requestMarginMs = 2000
const maxTimerDelayMs = 2147483647
const halfMinuteSeconds = 30
const tenSeconds = 10
const announceAtSeconds = [halfMinuteSeconds, tenSeconds]
const httpStatus = { noContent: 204, unauthorized: 401 }
const keepAliveResult = {
  extended: 'extended',
  ended: 'ended',
  failed: 'failed'
}
const channelName = 'app-timeout-warning'
const messageTypes = { activity: 'activity', signedOut: 'signed-out' }
const signOutReasons = { timedOut: 'timed-out', user: 'user' }
const maxMessageAgeMs = 5000
const formContentType = 'application/x-www-form-urlencoded'

function plural(count, unit) {
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

export function describeTimeLeft(secondsLeft) {
  return secondsLeft >= secondsInMinute
    ? plural(Math.floor(secondsLeft / secondsInMinute), 'minute')
    : plural(secondsLeft, 'second')
}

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

export function isFreshMessage(message, now) {
  if (typeof message !== 'object' || message === null) {
    return false
  }

  const { type, at } = message
  if (typeof type !== 'string' || typeof at !== 'number') {
    return false
  }

  const ageMs = now - at
  return ageMs >= 0 && ageMs <= maxMessageAgeMs
}

function isPositiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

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
    timedOutUrl: '/auth/timed-out',
    signedOutUrl: '/auth/signed-out'
  })

  static schema = Object.freeze({
    properties: {
      idleSeconds: { type: 'number' },
      warningSeconds: { type: 'number' },
      timedOutUrl: { type: 'string' },
      signedOutUrl: { type: 'string' }
    }
  })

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
    this.timer = null
    this.endsAt = 0
    this.announcements = []

    this.addListeners()
    this.listenForOtherTabs()
    const requestedAt = requestTime(this.document.defaultView, Date.now())
    this.restart(requestedAt)
    this.tellOtherTabs(messageTypes.activity, requestedAt)
  }

  addListeners() {
    this.$root
      .querySelector('[data-app-timeout-warning-stay]')
      .addEventListener('click', (event) => {
        event.preventDefault()
        this.runStaySignedIn()
      })

    this.$root.querySelector('[formaction]').addEventListener('click', () => {
      this.tellOtherTabs(
        messageTypes.signedOut,
        Date.now(),
        signOutReasons.user
      )
    })

    this.$root.addEventListener('cancel', (event) => {
      event.preventDefault()
      this.runStaySignedIn()
    })

    this.$root.addEventListener('close', () => {
      if (this.isOpen) {
        this.runStaySignedIn()
      }
    })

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
      this.hearOtherTab(event.data)
    })
  }

  tellOtherTabs(type, at, reason) {
    this.channel?.postMessage({ type, at, ...(reason ? { reason } : {}) })
  }

  hearOtherTab(message) {
    if (!isFreshMessage(message, Date.now())) {
      return
    }

    if (message.type === messageTypes.activity) {
      this.otherTabWasUsed(message.at)
      return
    }

    if (message.type === messageTypes.signedOut) {
      this.otherTabSignedOut(message.reason)
    }
  }

  otherTabWasUsed(at) {
    this.closeWarning()
    this.restart(at)
  }

  otherTabSignedOut(reason) {
    this.hasTimedOut = true
    clearTimeout(this.timer)
    this.navigateTo(
      reason === signOutReasons.user
        ? this.config.signedOutUrl
        : this.config.timedOutUrl
    )
  }

  restart(fromMs = Date.now()) {
    this.endsAt = fromMs + this.config.idleSeconds * millisecondsInSecond
    this.refresh()
  }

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

  say(timeLeft) {
    this.$status.textContent = `For your security, we will sign you out in ${timeLeft}.`
  }

  runStaySignedIn() {
    this.staySignedIn().catch(() => {
      this.isSending = false
      this.showError()
    })
  }

  async staySignedIn() {
    if (this.isSending || this.hasTimedOut) {
      return
    }

    this.isSending = true
    const sentAt = Date.now()
    this.$error.hidden = true
    const result = await this.sendKeepAlive()
    this.isSending = false

    if (result === keepAliveResult.extended) {
      this.closeWarning()
      this.restart(sentAt)
      this.tellOtherTabs(messageTypes.activity, sentAt)
    } else if (result === keepAliveResult.ended) {
      this.timeOut()
    } else {
      this.showError()
    }
  }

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

  showError() {
    this.$error.hidden = false
    if (!this.$root.open) {
      this.isOpen = true
      this.$root.showModal()
    }
  }

  closeWarning() {
    if (!this.isOpen) {
      return
    }

    this.isOpen = false
    this.$root.close()
    if (this.returnFocusTo?.isConnected) {
      this.returnFocusTo.focus()
    }
  }

  timeOut() {
    this.hasTimedOut = true
    clearTimeout(this.timer)
    this.tellOtherTabs(
      messageTypes.signedOut,
      Date.now(),
      signOutReasons.timedOut
    )
    this.navigateTo(this.config.timedOutUrl)
  }

  navigateTo(url) {
    this.document.defaultView.location.assign(url)
  }
}
