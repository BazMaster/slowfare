import type { Offer } from '../api/types'
import {
    dayMarker,
    formatFlightDuration,
    formatMoney,
    formatPriceAge,
    formatStops,
    localTime,
} from '../shared/format'

type Props = {
    offer: Offer
    supplierName: string
    now: number
    isNew: boolean
    checking: boolean
    disabled: boolean
    onSelect: (offer: Offer) => void
}

export function OfferRow({ offer, supplierName, now, isNew, checking, disabled, onSelect }: Props) {
    const { segments, stops, duration_minutes } = offer.itinerary
    const first = segments[0]
    const last = segments.at(-1)
    if (!first || !last) return null

    const marker = dayMarker(first.departs_at, last.arrives_at)
    const price = formatMoney(offer.price)
    const departure = localTime(first.departs_at)

    return (
        <li className={isNew ? 'offer offer-new' : 'offer'}>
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
                <p>{supplierName}</p>
                <p className="quiet">{segments.map((segment) => segment.flight_number).join(', ')}</p>
            </div>
            <div className="offer-price">
                <p>{price}</p>
                {offer.price_state === 'cached' && (
                    <p className="cached-price">{formatPriceAge(offer.price_checked_at, now)}</p>
                )}
            </div>
            <button
                className="button offer-select"
                type="button"
                aria-disabled={disabled}
                aria-label={checking ? undefined : `Select ${departure} flight for ${price}`}
                onClick={() => {
                    if (!disabled) onSelect(offer)
                }}
            >
                {checking ? 'Checking price…' : 'Select'}
            </button>
        </li>
    )
}
