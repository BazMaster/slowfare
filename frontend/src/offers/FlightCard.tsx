import { useId } from 'react'
import type { Offer } from '../api/types'
import {
    dayMarker,
    formatFlightDuration,
    formatMoney,
    formatPriceAge,
    formatStops,
    localTime,
} from '../shared/format'
import type { Flight } from './flights'

type Props = {
    flight: Flight
    supplierName: (key: string) => string
    now: number
    freshSeconds: number
    isNew: boolean
    onSeen: (key: string) => void
    expanded: boolean
    onToggle: (key: string) => void
    checkingId: string | null
    onSelect: (offer: Offer) => void
}

/** One flight at its lowest price. If several suppliers sell it, their offers can be opened below. */
export function FlightCard(props: Props) {
    const { flight, supplierName, now, freshSeconds, isNew, onSeen, expanded, onToggle, checkingId, onSelect } = props
    const listId = useId()
    const { segments, stops, duration_minutes } = flight.itinerary
    const first = segments[0]
    const last = segments.at(-1)
    if (!first || !last) return null

    const { offers } = flight
    const cheapest = offers[0]
    const marker = dayMarker(first.departs_at, last.arrives_at)
    const departure = localTime(first.departs_at)
    const priceAge = { now, freshSeconds }

    const selectButton = (offer: Offer, checking: boolean) => (
        <button
            className="button offer-select"
            type="button"
            aria-disabled={checkingId !== null}
            aria-label={
                checking
                    ? undefined
                    : `Select ${departure} flight for ${formatMoney(offer.price)} from ${supplierName(offer.supplier)}`
            }
            onClick={() => {
                if (checkingId === null) onSelect(offer)
            }}
        >
            {checking ? 'Checking price…' : 'Select'}
        </button>
    )

    return (
        <li className={isNew ? 'flight flight-new' : 'flight'} onAnimationEnd={() => onSeen(flight.key)}>
            <div className="offer">
                <div className="offer-times">
                    <p>
                        <time dateTime={first.departs_at}>{departure}</time>
                        <span aria-hidden="true"> → </span>
                        <span className="visually-hidden">to</span>
                        <time dateTime={last.arrives_at}>{localTime(last.arrives_at)}</time>
                        {marker && <sup>{marker}</sup>}
                    </p>
                    <p className="quiet">
                        {first.origin} → {last.destination}
                    </p>
                </div>
                <div className="offer-journey">
                    <p>{formatFlightDuration(duration_minutes)}</p>
                    <p className="quiet">{formatStops(segments, stops)}</p>
                </div>
                <div className="offer-source">
                    <p>{supplierName(cheapest.supplier)}</p>
                    <p className="quiet">{segments.map((segment) => segment.flight_number).join(', ')}</p>
                </div>
                <Price offer={cheapest} {...priceAge} />
                {/* A cheaper offer may arrive during the check, so any offer of this flight counts. */}
                {selectButton(cheapest, offers.some((offer) => offer.id === checkingId))}
            </div>

            {offers.length > 1 && (
                <button
                    className="button button-quiet compare"
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={expanded ? listId : undefined}
                    aria-label={`${expanded ? 'Hide' : 'Compare'} ${offers.length} offers for the ${departure} flight`}
                    onClick={() => onToggle(flight.key)}
                >
                    {expanded ? 'Hide' : 'Compare'} {offers.length} offers
                </button>
            )}
            {offers.length > 1 && expanded && (
                <div id={listId} className="supplier-offers">
                    <ul>
                        {offers.map((offer) => (
                            <li key={offer.id} className="supplier-offer">
                                <p>{supplierName(offer.supplier)}</p>
                                <Price offer={offer} {...priceAge} />
                                {selectButton(offer, offer.id === checkingId)}
                            </li>
                        ))}
                    </ul>
                    <p className="quiet">The suppliers do not tell us about baggage and fare rules. They may differ.</p>
                </div>
            )}
        </li>
    )
}

function Price({ offer, now, freshSeconds }: { offer: Offer; now: number; freshSeconds: number }) {
    // The server's "live" was true when the page loaded. The price grows old while the page stays open.
    const cached = offer.price_state === 'cached' || now - Date.parse(offer.price_checked_at) >= freshSeconds * 1000

    return (
        <div className="offer-price">
            <p>{formatMoney(offer.price)}</p>
            {cached && <p className="cached-price">{formatPriceAge(offer.price_checked_at, now)}</p>}
        </div>
    )
}
