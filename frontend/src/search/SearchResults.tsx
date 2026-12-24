import { useEffect, type ReactNode } from 'react'
import type { SearchCriteria } from '../api/types'
import type { ListView } from '../offers/listView'
import { OfferList } from '../offers/OfferList'
import { formatDate, plural } from '../shared/format'
import { describeSearch } from './headline'
import { SupplierTimeline } from './SupplierTimeline'
import { useLiveSearch } from './useLiveSearch'
import type { CreatedSearch } from './useSearchLocation'

type Props = {
    searchId: string
    created: CreatedSearch | null
    view: ListView
    onViewChange: (view: ListView) => void
    onLoaded: (criteria: SearchCriteria) => void
    onSupplierFinished: () => void
    /** Supplier controls, shown beside the offers. */
    children: ReactNode
}

export function SearchResults(props: Props) {
    const { searchId, created, view, onViewChange, onLoaded, onSupplierFinished, children } = props
    const search = useLiveSearch(searchId, created?.snapshot ?? null)
    const { snapshot, problem, clockOffset, refresh } = search

    const loaded = snapshot !== null
    useEffect(() => {
        // Fill the form once, so that later edits by the visitor are kept.
        if (snapshot !== null) onLoaded(snapshot.criteria)
    }, [loaded, onLoaded])

    const finished = snapshot?.suppliers.filter((supplier) => supplier.finished_at !== null).length ?? 0
    useEffect(() => {
        if (finished > 0) onSupplierFinished()
    }, [finished, onSupplierFinished])

    if (problem === 'not_found') {
        return (
            <Message title="This search is gone">
                <p>Searches are deleted after some time, or the link is not complete. Start a new one above.</p>
            </Message>
        )
    }

    if (snapshot === null) {
        return problem === 'network' ? (
            <Message title="The search did not load">
                <p>SlowFare cannot be reached. Your search is saved and will be here when it is back.</p>
                <button className="button" type="button" onClick={refresh}>
                    Try again
                </button>
            </Message>
        ) : (
            <Message title="Loading the search" />
        )
    }

    const { origin, destination, departure_date, adults } = snapshot.criteria
    const headline = describeSearch(snapshot)

    return (
        <div className="results">
            <section className="headline">
                <p className="headline-route">
                    {origin} → {destination} · {formatDate(departure_date)} · {plural(adults, 'adult')}
                </p>
                <h1>{headline.title}</h1>
                <p>{headline.detail}</p>
                {created?.joined && (
                    <p className="quiet">The same search was already running, so you joined it.</p>
                )}
                <p className="visually-hidden" aria-live="polite">
                    {headline.announcement}
                </p>
            </section>

            {problem === 'network' && (
                <p className="notice notice-bad" role="status">
                    Connection lost. These are the last known results.{' '}
                    <button className="button button-quiet" type="button" onClick={refresh}>
                        Try again
                    </button>
                </p>
            )}

            <SupplierTimeline snapshot={snapshot} clockOffset={clockOffset} connected={search.connected} />

            <div className="columns">
                <OfferList
                    snapshot={snapshot}
                    clockOffset={clockOffset}
                    view={view}
                    onViewChange={onViewChange}
                    onPriceChecked={refresh}
                />
                {children}
            </div>
        </div>
    )
}

function Message({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <section className="headline message" role="status">
            <h1>{title}</h1>
            {children}
        </section>
    )
}
