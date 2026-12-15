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
