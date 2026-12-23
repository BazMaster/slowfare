export type Answer = { status: number; contentType: string; body: string }

/** What a supplier needs to know about one HTTP request. */
export type SimRequest = {
    method: string
    url: URL
    readBody: () => Promise<string>
    /** Waits, or throws when the client goes away first. */
    wait: (ms: number) => Promise<void>
}

export type Supplier = {
    /** The answer to every request while the supplier is switched to "down". */
    down: Answer
    handle: (request: SimRequest) => Promise<Answer>
}

/** Returns the current time in milliseconds. Tests pass their own to freeze time. */
export type Clock = () => number

export function json(status: number, data: unknown): Answer {
    return { status, contentType: 'application/json', body: JSON.stringify(data) }
}

export function xml(status: number, body: string): Answer {
    return { status, contentType: 'application/xml; charset=utf-8', body }
}

export function notFound(): Answer {
    return json(404, { error: 'Not found' })
}

/** Returns an empty object for anything that is not a JSON object, so callers only check fields. */
export function parseJsonObject(text: string): Record<string, unknown> {
    try {
        const data: unknown = JSON.parse(text)

        return typeof data === 'object' && data !== null ? { ...data } : {}
    } catch {
        return {}
    }
}
