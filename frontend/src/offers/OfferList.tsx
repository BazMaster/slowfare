import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Snapshot } from '../api/types'
import { plural } from '../shared/format'
import { useNow } from '../shared/useNow'
import { FlightCard } from './FlightCard'
import { arrangeFlights, groupFlights } from './flights'
import { ListControls } from './ListControls'
import { DEFAULT_VIEW, type ListView } from './listView'
import { PriceCheckDialog } from './PriceCheckDialog'
import { usePriceCheck } from './usePriceCheck'

const PRICE_AGE_REFRESH_MS = 15_000

type Props = {
    snapshot: Snapshot
    clockOffset: number
    view: ListView
    onViewChange: (view: ListView) => void
    onPriceChecked: () => void
}

export function OfferList({ snapshot, clockOffset, view, onViewChange, onPriceChecked }: Props) {
    const { checkingId, result, check, close } = usePriceCheck(onPriceChecked)
    const now = useNow(PRICE_AGE_REFRESH_MS) + clockOffset
    const { offers, suppliers, criteria, status, fresh_seconds } = snapshot

    const all = useMemo(() => groupFlights(offers), [offers])
    const shown = useMemo(() => arrangeFlights(all, view), [all, view])

    // Flights that were here when the page opened are not news. Neither are those that were already highlighted.
    const [seenKeys, setSeenKeys] = useState<ReadonlySet<string>>(() => new Set(all.map((flight) => flight.key)))
    const markSeen = useCallback((key: string) => setSeenKeys((keys) => new Set(keys).add(key)), [])

    // Kept here and not in the card, so that a card hidden by the filter comes back as it was.
    const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set())
    const toggle = useCallback((key: string) => {
        setOpenKeys((keys) => {
            const next = new Set(keys)
            if (!next.delete(key)) next.add(key)
            return next
        })
    }, [])

    const heading = useRef<HTMLHeadingElement>(null)
    const focused = useRef<Element | null>(null)
    useEffect(() => {
        // A sold out offer takes its button away. If the focus was there, it needs another place.
        if (focused.current?.isConnected === false && document.activeElement === document.body) {
            heading.current?.focus({ preventScroll: true })
        }
    })

    // Spoken when the visitor changes the view, not for every new offer.
    const [announcement, setAnnouncement] = useState('')
    const changeView = (next: ListView) => {
        const count = arrangeFlights(all, next).length
        setAnnouncement(count === 0 ? '' : `Showing ${count} of ${plural(all.length, 'flight')}, sorted by ${next.sort}.`)
        onViewChange(next)
    }

    const names = new Map(suppliers.map(({ key, name }) => [key, name]))
    const supplierName = (key: string) => names.get(key) ?? key
    const running = status === 'running'
    const hidesAll = all.length > 0 && shown.length === 0

    return (
        <section
            className="offers"
            aria-labelledby="offers-title"
            onFocus={(event) => {
                focused.current = event.target
            }}
        >
            <header className="offers-header">
                <h2 id="offers-title" ref={heading} tabIndex={-1}>
                    Flights
                </h2>
                <p className="quiet">
                    {shown.length < all.length && `Showing ${shown.length} of ${all.length}. `}
                    Total price for {plural(criteria.adults, 'adult')}, local times.
                </p>
                <ListControls view={view} onChange={changeView} onReset={() => changeView(DEFAULT_VIEW)} />
            </header>

            {all.length === 0 && (
                <p className="offers-empty">
                    {running ? 'The first offers will appear here.' : 'Nothing to show for this search.'}
                </p>
            )}
            {/* Always on the page, or screen readers would miss the message. */}
            <div role="status">
                {hidesAll ? (
                    <p className="offers-empty">
                        {view.maxStops === 0 ? 'No direct flights' : 'No flights with up to 1 stop'}
                        {running ? ' yet. Some suppliers are still answering.' : ' in this search.'}
                    </p>
                ) : (
                    <p className="visually-hidden">{announcement}</p>
                )}
            </div>
            {hidesAll && (
                <button className="button" type="button" onClick={() => changeView({ ...view, maxStops: null })}>
                    Show all flights
                </button>
            )}

            <ul>
                {shown.map((flight) => (
                    <FlightCard
                        key={flight.key}
                        flight={flight}
                        supplierName={supplierName}
                        now={now}
                        freshSeconds={fresh_seconds}
                        isNew={!seenKeys.has(flight.key)}
                        onSeen={markSeen}
                        expanded={openKeys.has(flight.key)}
                        onToggle={toggle}
                        checkingId={checkingId}
                        onSelect={check}
                    />
                ))}
            </ul>

            {result && (
                <PriceCheckDialog
                    result={result}
                    supplierName={supplierName}
                    alternative={all
                        .find((flight) => flight.key === result.offer.flight_key)
                        ?.offers.find((offer) => offer.id !== result.offer.id)}
                    checkingId={checkingId}
                    check={check}
                    close={close}
                />
            )}
        </section>
    )
}
