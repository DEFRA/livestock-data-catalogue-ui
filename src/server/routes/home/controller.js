/**
 * The home page: a placeholder until the catalogue's own home page is built.
 */
export const homeController = {
  handler(_request, h) {
    return h.view('home/index')
  }
}
