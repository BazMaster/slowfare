import { useState } from 'react'
import type { Snapshot } from '../api/types'
import { useNow } from '../shared/useNow'
import { OfferRow } from './OfferRow'
import { PriceCheckDialog } from './PriceCheckDialog'
import { usePriceCheck } from './usePriceCheck'

const PRICE_AGE_REFRESH_MS = 15_000

type Props = { snapshot: Snapshot; clockOffset: number; onPriceChecked: () => void }

export function OfferList({ snapshot, clockOffset, onPriceChecked }: Props) {
    const { checkingId, result, check, close } = usePriceCheck(onPriceChecked)
    const now = useNow(PRICE_AGE_REFRESH_MS) + clockOffset
    const { offers, suppliers, criteria, status, fresh_seconds } = snapshot

    // Offers that were here when the page opened are not news.
    const [knownIds] = useState(() => new Set(offers.map((offer) => offer.id)))
    const supplierNames = new Map(suppliers.map(({ key, name }) => [key, name]))

    return (
        <section className="offers" aria-labelledby="offers-title">
            <header className="offers-header">
                <h2 id="offers-title">Offers</h2>
                <p className="quiet">
                    Cheapest first. Total price for {criteria.adults === 1 ? '1 adult' : `${criteria.adults} adults`},
                    local times.
                </p>
            </header>

            {offers.length === 0 && (
                <p className="offers-empty">
                    {status === 'running' ? 'The first offers will appear here.' : 'Nothing to show for this search.'}
                </p>
            )}

            <ul>
                {offers.map((offer) => (
                    <OfferRow
                        key={offer.id}
                        offer={offer}
                        supplierName={supplierNames.get(offer.supplier) ?? offer.supplier}
                        now={now}
                        freshSeconds={fresh_seconds}
                        isNew={!knownIds.has(offer.id)}
                        checking={checkingId === offer.id}
                        disabled={checkingId !== null}
                        onSelect={check}
                    />
                ))}
            </ul>

            {result && <PriceCheckDialog result={result} checkingId={checkingId} check={check} close={close} />}
        </section>
    )
}
