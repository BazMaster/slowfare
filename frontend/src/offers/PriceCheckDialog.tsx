import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Selection } from '../api/types'
import { formatMoney, localTime } from '../shared/format'
import type { PriceCheck } from './usePriceCheck'

type Props = { result: Selection } & Pick<PriceCheck, 'checkingId' | 'check' | 'close'>

export function PriceCheckDialog({ result, checkingId, check, close }: Props) {
    const dialog = useRef<HTMLDialogElement>(null)
    const { status, offer, previous_price } = result
    const busy = checkingId !== null

    // A layout effect, because it closes the dialog while it is still on the page.
    useLayoutEffect(() => {
        const element = dialog.current
        element?.showModal()
        // Closing gives the focus back to the "Select" button.
        return () => element?.close()
    }, [])

    const checkAgain = (label: string) => (
        <button
            className="button button-primary"
            type="button"
            aria-disabled={busy}
            onClick={() => {
                if (!busy) void check(offer)
            }}
        >
            {busy ? 'Checking price…' : label}
        </button>
    )
    const closeWith = (label: string) => (
        <button className="button" type="button" onClick={close}>
            {label}
        </button>
    )

    const views: Record<Selection['status'], { title: string; text: ReactNode; actions: ReactNode }> = {
        confirmed: {
            title: 'Price confirmed',
            text: (
                <>
                    <p className="dialog-price">{formatMoney(offer.price)}</p>
                    <p>The supplier still sells this flight at this price. The demo ends here: no booking, no payment.</p>
                </>
            ),
            actions: closeWith('Back to offers'),
        },
        price_changed: {
            title: 'The price has changed',
            text: (
                <>
                    <p className="dialog-price">
                        {previous_price && (
                            <>
                                <span className="visually-hidden">Old price </span>
                                <s>{formatMoney(previous_price)}</s>
                            </>
                        )}{' '}
                        <span className="visually-hidden">New price </span>
                        {formatMoney(offer.price)}
                    </p>
                    <p>The supplier has a new price for this flight. Nothing is selected until you accept it.</p>
                </>
            ),
            actions: (
                <>
                    {checkAgain('Accept new price')}
                    {closeWith('Keep looking')}
                </>
            ),
        },
        unavailable: {
            title: 'No longer available',
            text: <p>The supplier does not sell this flight any more. Please choose another one.</p>,
            actions: closeWith('Back to offers'),
        },
        check_failed: {
            title: 'The price could not be checked',
            text: <p>The supplier did not answer. Try again, or choose another offer.</p>,
            actions: (
                <>
                    {checkAgain('Try again')}
                    {closeWith('Keep looking')}
                </>
            ),
        },
    }
    const view = views[status]
    const first = offer.itinerary.segments[0]
    const last = offer.itinerary.segments.at(-1)

    return (
        <dialog
            ref={dialog}
            className="dialog"
            aria-labelledby="dialog-title"
            onCancel={(event) => {
                event.preventDefault()
                close()
            }}
        >
            <h2 id="dialog-title">{view.title}</h2>
            {first && last && (
                <p className="dialog-flight">
                    {localTime(first.departs_at)} {first.origin} → {localTime(last.arrives_at)} {last.destination}
                </p>
            )}
            <div aria-live="polite">{view.text}</div>
            <div className="dialog-actions">{view.actions}</div>
        </dialog>
    )
}
