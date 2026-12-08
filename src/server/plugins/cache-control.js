// Stops browsers keeping pages.
//
// Pages show a user's own information (names, email addresses, drafts) and
// carry CSRF tokens and CSP nonces, so they must be fresh on every visit. With
// `no-store` the browser neither caches a page nor keeps it for the Back
// button (the back/forward cache).
//
// The header goes on every page, including error pages and pages with a 403
// status. Error pages are built by `catchAll`, which runs as a server
// extension, so register this plugin after `server.ext('onPreResponse',
// catchAll)`: extensions run in the order they were added, and this must see
// the page `catchAll` has made.

const noStore = 'no-store'

export const cacheControl = {
  plugin: {
    name: 'cache-control',
    register: (server) => {
      server.ext('onPreResponse', (request, h) => {
        if (request.response.variety === 'view') {
          request.response.header('cache-control', noStore)
        }

        return h.continue
      })
    }
  }
}
