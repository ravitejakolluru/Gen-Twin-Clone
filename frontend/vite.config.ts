import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import authHandler from './api/auth/session.js'

export default defineConfig(({ mode }) => ({
  esbuild: {
    jsxInject: `import React from 'react'`,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // The Three.js vendor chunk is 683 kB uncompressed (176 kB gzip) and only loads in the factory view.
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/')
          if (normalizedId.includes('/node_modules/three/')) return 'three-vendor'
          if (normalizedId.includes('/node_modules/@react-three/')) return 'react-three-vendor'
        },
      },
    },
  },
  plugins: [{
    name: 'local-admin-session-api',
    configureServer(server) {
      const authEnv = loadEnv(mode, process.cwd(), 'GEN_TWIN_')
      Object.assign(process.env, authEnv)
      server.middlewares.use('/api/auth/session', (request, response, next) => {
        Promise.resolve(authHandler(request, response)).catch(next)
      })
    },
  }],
}))
