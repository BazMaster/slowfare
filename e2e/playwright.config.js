import { defineConfig } from '@playwright/test'

export default defineConfig({
    testDir: './tests',
    // The scenario runs with the full supplier delays too, about 35 seconds for each full search.
    timeout: 240_000,
    expect: { timeout: 60_000 },
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: process.env.BASE_URL ?? 'http://localhost:8110',
        trace: 'retain-on-failure',
    },
})
