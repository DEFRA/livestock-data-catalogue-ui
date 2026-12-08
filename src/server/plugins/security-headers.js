// Security headers that hapi's own route security options don't cover.
//
// Referrer-Policy and the removal of X-XSS-Protection are set in server.js
// (`routes.security`). This adds the Permissions-Policy, which turns off the
// browser features the service doesn't use, and X-Robots-Tag, which keeps the
// pages out of search engines (a staff service behind sign-in, with nothing to
// index).
//
// The headers go on every response: pages, error pages, redirects, files and
// the health check. Register this plugin after the error pages plugin, so
// errors that become pages get them as pages, but it also handles an error
// that is still an error, so no response goes without.

const permissionsPolicy = [
  'accelerometer',
  'autoplay',
  'camera',
  'display-capture',
  'encrypted-media',
  'fullscreen',
  'geolocation',
  'gyroscope',
  'hid',
  'idle-detection',
  'magnetometer',
  'microphone',
  'midi',
  'payment',
  'picture-in-picture',
  'publickey-credentials-get',
  'screen-wake-lock',
  'serial',
  'usb',
  'web-share',
  'xr-spatial-tracking'
]
  .map((feature) => `${feature}=()`)
  .join(', ')

const headers = {
  'permissions-policy': permissionsPolicy,
  'x-robots-tag': 'noindex, nofollow'
}

export const securityHeaders = {
  plugin: {
    name: 'security-headers',
    register(server) {
      server.ext('onPreResponse', (request, h) => {
        const { response } = request

        if (response.isBoom) {
          Object.assign(response.output.headers, headers)
          return h.continue
        }

        for (const [name, value] of Object.entries(headers)) {
          response.header(name, value)
        }

        return h.continue
      })
    }
  }
}
