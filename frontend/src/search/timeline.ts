import type { Snapshot, SupplierRun } from '../api/types'
import { formatSeconds, plural } from '../shared/format'

const MIN_AXIS_MS = 5_000
const TICK_STEPS_S = [1, 2, 5, 10, 15, 30, 60, 120, 300]
const MAX_TICKS = 6

export type Tone = 'waiting' | 'active' | 'good' | 'bad'

export type TimelineRow = {
    key: string
    name: string
    /** Bar position in percent of the axis, or null when there is nothing to draw. */
    bar: { left: number; width: number; firstOffer: number | null } | null
    tone: Tone
    status: string
    detail: string
    duration: string | null
    cached: boolean
    error: string | null
}

/** Length of the shared time axis in milliseconds. */
export function axisLength(snapshot: Snapshot, now: number): number {
    const start = Date.parse(snapshot.started_at)
    const end =
        snapshot.status === 'running'
            ? Math.max(now, Date.parse(snapshot.deadline_at))
            : Math.max(...[snapshot.completed_at, ...snapshot.suppliers.map((s) => s.finished_at)].map(timeOrZero))
    return Math.max(end - start, MIN_AXIS_MS)
}

/** Whole seconds to label, at most six of them. */
export function axisTicks(lengthMs: number): number[] {
    const seconds = lengthMs / 1000
    const step = TICK_STEPS_S.find((candidate) => seconds / candidate <= MAX_TICKS) ?? seconds
    return Array.from({ length: Math.floor(seconds / step) + 1 }, (_, index) => index * step)
}

/** `now` must be server time, so that a wrong browser clock does not move the bars. */
export function timelineRow(run: SupplierRun, snapshot: Snapshot, now: number): TimelineRow {
    const origin = Date.parse(snapshot.started_at)
    const length = axisLength(snapshot, now)
    const position = (time: number) => Math.min(100, Math.max(0, ((time - origin) / length) * 100))

    // Offers from a fresh cache can appear without any call, so without a start.
    const startedAt = run.started_at ?? run.first_offer_at
    const start = startedAt === null ? null : Date.parse(startedAt)
    const end = run.finished_at === null ? now : Date.parse(run.finished_at)
    const drawn = start !== null && run.status !== 'skipped'

    return {
        key: run.key,
        name: run.name,
        bar: drawn
            ? {
                  left: position(start),
                  width: Math.max(0, position(end) - position(start)),
                  firstOffer: run.first_offer_at === null ? null : position(Date.parse(run.first_offer_at)),
              }
            : null,
        duration: drawn ? formatSeconds(end - start) : null,
        cached: run.source === 'cache',
        error: run.error,
        ...describeRun(run),
    }
}

function describeRun(run: SupplierRun): Pick<TimelineRow, 'tone' | 'status' | 'detail'> {
    const cached = run.source === 'cache'
    const offers = run.offers_count === 0 ? 'No offers' : plural(run.offers_count, 'offer')

    // After a failure the visitor still sees what the cache had.
    const kept = cached && run.offers_count > 0 ? `Showing ${plural(run.offers_count, 'cached offer')}` : offers

    switch (run.status) {
        case 'pending':
            return { tone: 'waiting', status: 'Queued', detail: cached ? `${offers}, will refresh` : 'Not asked yet' }
        case 'running':
            if (cached) return { tone: 'active', status: 'Refreshing', detail: `${offers} from the last answer` }
            return run.offers_count === 0
                ? { tone: 'active', status: 'Waiting', detail: 'No answer yet' }
                : { tone: 'active', status: 'Receiving', detail: `${offers} so far` }
        case 'completed':
            return cached
                ? { tone: 'good', status: 'From cache', detail: `${offers}, no call needed` }
                : { tone: 'good', status: 'Answered', detail: offers }
        case 'failed':
            return { tone: 'bad', status: 'Failed', detail: kept }
        case 'timed_out':
            return { tone: 'bad', status: 'Too slow', detail: cached ? kept : `${offers} before the deadline` }
        case 'skipped':
            return { tone: 'bad', status: 'Not called', detail: kept }
    }
}

function timeOrZero(iso: string | null): number {
    return iso === null ? 0 : Date.parse(iso)
}
