const noStore = 'no-store'
const firstRedirectStatus = 300
const firstNonRedirectStatus = 400

function isRedirect(response) {
  return (
    response.statusCode >= firstRedirectStatus &&
    response.statusCode < firstNonRedirectStatus
  )
}

export const cacheControl = {
  plugin: {
    name: 'cache-control',
    register: (server) => {
      server.ext('onPreResponse', (request, h) => {
        const { response } = request

        if (response.variety === 'view' || isRedirect(response)) {
          response.header('cache-control', noStore)
        }

        return h.continue
      })
    }
  }
}
