import inert from '@hapi/inert'

import { home } from '../routes/home/index.js'
import { dataAssets } from '../routes/data-assets/index.js'
import { admin } from '../routes/admin/index.js'
import { manage } from '../routes/manage/index.js'
import { auth } from '../routes/auth/index.js'
import { health } from '../routes/health/index.js'
import { cookies } from '../routes/cookies/controller.js'
import { support } from '../routes/support/index.js'
import { serveStaticFiles } from './serve-static-files.js'
import { config } from '#/config/config.js'

export const router = {
  plugin: {
    name: 'router',
    async register(server) {
      await server.register([inert])
      await server.register([health])
      await server.register([cookies])
      await server.register([support])
      await server.register([auth])

      await server.register([home, dataAssets, manage, admin])

      if (!config.get('isProduction') && !config.get('isTest')) {
        await (async () => {
          const createViteServer = (await import('vite')).createServer
          const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: 'custom'
          })

          await server.register({
            plugin: (await import('@defra/hapi-connect')).default,
            options: {
              path: '/public',
              middleware: [vite.middlewares]
            }
          })
        })()
      } else {
        server.register(serveStaticFiles)
      }
    }
  }
}
