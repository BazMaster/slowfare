import type { Snapshot } from '../api/types'
import { countFlights } from '../offers/flights'
import { formatSeconds, plural } from '../shared/format'

export type Headline = {
    title: string
    detail: string
    /** Spoken by screen readers. Changes only when the search enters a new phase. */
    announcement: string
}

const NO_MORE = 'No more offers will arrive'

const NO_ANSWER = ['failed', 'timed_out', 'skipped']

/** Time from the start of the search to the first offer of any supplier. */
export function timeToFirstOffers(snapshot: Snapshot): number | null {
    const times = snapshot.suppliers.flatMap((s) => (s.first_offer_at === null ? [] : [Date.parse(s.first_offer_at)]))
    return times.length === 0 ? null : Math.min(...times) - Date.parse(snapshot.started_at)
}

export function describeSearch(snapshot: Snapshot): Headline {
    const offers = snapshot.offers.length
    const found = `${plural(countFlights(snapshot.offers), 'flight')}, ${plural(offers, 'offer')}`
    const suppliers = snapshot.suppliers.length
    const first = timeToFirstOffers(snapshot)
    const firstOffers = first === null ? null : `First offers after ${formatSeconds(first)}`

    if (snapshot.status === 'running') {
        if (offers === 0) {
            const title = 'Searching'
            const asked = snapshot.suppliers.filter((s) => s.status !== 'skipped').length
            return { title, detail: `Asking ${plural(asked, 'supplier')}. No offers yet.`, announcement: title }
        }
        return {
            title: `${found} so far`,
            detail: firstOffers ?? 'More suppliers are still answering.',
            announcement: 'First offers are here. The search continues.',
        }
    }

    const silent = snapshot.suppliers.filter((s) => NO_ANSWER.includes(s.status)).length
    const total = formatSeconds(Date.parse(snapshot.completed_at ?? snapshot.server_time) - Date.parse(snapshot.started_at))

    if (silent === suppliers && suppliers > 0) {
        return offers === 0
            ? finished('No supplier answered', 'Every supplier failed this time. Try the search again.')
            : finished(found, 'No supplier answered in full. These are the offers we have.', NO_MORE)
    }

    const gaps = silent === 0 ? null : `${silent} of ${plural(suppliers, 'supplier')} did not answer in full`
    if (offers === 0) {
        return finished('No flights found', gaps ? `${gaps}, so there may be more.` : 'Try another date or route.')
    }
    return finished(found, [`Completed in ${total}`, firstOffers, gaps].filter(Boolean).join(' · '), NO_MORE)
}

/** "spoken" has no numbers when offers were found: a sold out offer changes them after the end. */
function finished(title: string, detail: string, spoken = title): Headline {
    return { title, detail, announcement: `Search finished. ${spoken}.` }
}
