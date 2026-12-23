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
                const status = error instanceof NotFoundError ? 'unavailable' : 'check_failed'
                setResult({ status, offer, previous_price: null })
            } finally {
                setCheckingId(null)
            }
        },
        [onChecked],
    )

    const close = useCallback(() => setResult(null), [])

    return { checkingId, result, check, close }
}
