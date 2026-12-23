export type Config = {
    port: number
    alphaDelayMs: number
    bravoDelayMs: number
    charliePageDelayMs: number
    quoteDelayMs: number
}

export function readConfig(env: NodeJS.ProcessEnv): Config {
    return {
        port: readNumber(env, 'PORT', 8080),
        alphaDelayMs: readNumber(env, 'SIM_ALPHA_DELAY_MS', 2000),
        bravoDelayMs: readNumber(env, 'SIM_BRAVO_DELAY_MS', 8000),
        charliePageDelayMs: readNumber(env, 'SIM_CHARLIE_PAGE_DELAY_MS', 6000),
        quoteDelayMs: readNumber(env, 'SIM_QUOTE_DELAY_MS', 400),
    }
}

function readNumber(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
    const value = env[name]
    if (value === undefined || value === '') return fallback
    if (!/^\d{1,9}$/.test(value)) throw new Error(`${name} must be a whole number, got "${value}"`)

    return Number(value)
}
