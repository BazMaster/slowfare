import { useCallback, useState } from 'react'
import { NotFoundError, selectOffer } from '../api/client'
import type { Offer, Selection } from '../api/types'

export type PriceCheck = {
    /** The offer whose price is being checked right now. */
    checkingId: string | null
    /** The last answer. The dialog is open while it is set. */
    result: Selection | null
    check: (offer: Offer) => Promise<void>
    close: () => void
}

/** Asks the supplier for the price again before an offer counts as selected. */
export function usePriceCheck(onChecked: () => void): PriceCheck {
    const [checkingId, setCheckingId] = useState<string | null>(null)
    const [result, setResult] = useState<Selection | null>(null)

    const check = useCallback(
        async (offer: Offer) => {
            setCheckingId(offer.id)
            try {
                setResult(await selectOffer(offer.id, offer.price.amount_minor))
                onChecked()
            } catch (error) {
                const gone = error instanceof NotFoundError
                setResult({ status: gone ? 'unavailable' : 'check_failed', offer, previous_price: null })
                // Somebody else has already found out that it is sold out, so our list is old.
                if (gone) onChecked()
            } finally {
                setCheckingId(null)
            }
        },
        [onChecked],
    )

    const close = useCallback(() => setResult(null), [])

    return { checkingId, result, check, close }
}
