import { useNow } from '../shared/useNow'
import { describeBreaker, describeMode } from './describeSupplier'
import type { SupplierList } from './useSuppliers'

export function SupplierControls({ suppliers, clockOffset, problem, changing, refresh, changeMode }: SupplierList) {
    const counting = suppliers.some((supplier) => supplier.circuit.state === 'open')
    const now = useNow(counting ? 1000 : null) + clockOffset

    return (
        <section className="controls" id="controls" aria-labelledby="controls-title">
            <h2 id="controls-title">Break a supplier</h2>
            <p className="quiet">
                Then search with “Skip cache”. After repeated failures a circuit breaker stops the calls for a while.
            </p>

            {problem && (
                <p className="notice notice-bad" role="alert">
                    {problem}{' '}
                    <button className="button button-quiet" type="button" onClick={refresh}>
                        Reload
                    </button>
                </p>
            )}

            <ul>
                {suppliers.map((supplier) => {
                    const breaker = describeBreaker(supplier, now)
                    const working = supplier.mode === 'normal'
                    const action = working ? 'Break supplier' : 'Repair supplier'

                    return (
                        <li key={supplier.key} className="control" data-working={working}>
                            <div className="control-title">
                                <h3>{supplier.name}</h3>
                                <span>{describeMode(supplier.mode)}</span>
                            </div>
                            <p className="control-breaker" data-state={supplier.circuit.state}>
                                <strong>{breaker.state}.</strong> {breaker.meaning}
                            </p>
                            <button
                                className="button"
                                type="button"
                                aria-label={`${action}: ${supplier.name}`}
                                aria-disabled={changing !== null}
                                onClick={() => {
                                    if (changing === null) void changeMode(supplier.key, working ? 'down' : 'normal')
                                }}
                            >
                                {changing === supplier.key ? 'Changing…' : action}
                            </button>
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}
