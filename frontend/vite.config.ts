import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const apiTarget = process.env.API_TARGET ?? 'http://localhost:8110'

export default defineConfig({
    plugins: [react()],
    base: '/',
    build: {
        outDir: 'dist',
        // Not "app": the server sends /app/* to the WebSocket server.
        assetsDir: 'app-assets',
    },
    server: {
        host: '0.0.0.0',
        port: 8111,
        strictPort: true,
        proxy: {
            '^/api/': apiTarget,
            '^/app/': { target: apiTarget, ws: true },
        },
    },
    test: {
        environment: 'jsdom',
        setupFiles: './tests/setup.ts',
    },
})
