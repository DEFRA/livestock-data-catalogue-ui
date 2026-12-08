import { defineConfig } from 'vite'
import { NodePackageImporter } from 'sass-embedded'

export default defineConfig({
  base: '/public',
  // Defra's favicons, icons, sharing image and manifest. They keep GOV.UK
  // Frontend's file names, as "Using GOV.UK Frontend without GOV.UK branding"
  // asks, and are copied as they are, without a hash in their names, so the
  // manifest's relative icon paths work. The layout links them under /public.
  publicDir: 'src/client/assets',
  build: {
    outDir: '.public',
    manifest: true,
    rolldownOptions: {
      input: {
        application: 'src/client/javascripts/application.js',
        applicationCss: 'src/client/stylesheets/application.scss'
      }
    },
    sourcemap: true
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
        importers: [new NodePackageImporter()],
        loadPaths: [
          'node_modules',
          'src/client/stylesheets',
          'src/server',
          'src/server/common/components',
          'src/server/common/templates/partials'
        ],
        quietDeps: true,
        sourceMapIncludeSources: true,
        style: 'expanded'
      }
    },
    lightningcss: { errorRecovery: true }
  },
  // Dev server
  server: {}
})
