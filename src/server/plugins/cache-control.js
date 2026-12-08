// Stops browsers keeping pages.
//
// Pages show a user's own information (names, email addresses, drafts) and
// carry CSRF tokens and CSP nonces, so they must be fresh on every visit. With
// `no-store` the browser neither caches a page nor keeps it for the Back
// button (the back/forward cache).
//
// The header goes on every page, including error pages and pages with a 403
// status, and on redirects (3xx), which carry no page but can be kept and
// replayed by a browser. Error pages are built by `catchAll`, which runs as a
// server extension, so register this plugin after `server.ext('onPreResponse',
// catchAll)`: extensions run in the order they were added, and this must see
// the page `catchAll` has made.
//
// Not covered: files (`/public/...` assets and the favicon), which have their
// own caching, and the JSON health check.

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
