import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchSuppliers, setSupplierMode } from '../api/client'
import type { Supplier, SupplierMode } from '../api/types'
import { coalesce } from '../search/liveUpdates'

const BREAKER_POLL_MS = 5_000

export type SupplierList = {
    suppliers: Supplier[]
    clockOffset: number
    problem: string | null
    /** Key of the supplier that is being changed right now. */
    changing: string | null
    refresh: () => void
    changeMode: (key: string, mode: SupplierMode) => Promise<void>
}

export function useSuppliers(): SupplierList {
    const [suppliers, setSuppliers] = useState<Supplier[]>([])
    const [clockOffset, setClockOffset] = useState(0)
    const [problem, setProblem] = useState<string | null>(null)
    const [changing, setChanging] = useState<string | null>(null)

    const refresh = useMemo(
        () =>
            coalesce(async () => {
                try {
                    const { suppliers: loaded, serverTime } = await fetchSuppliers()
                    setSuppliers(loaded)
                    if (serverTime !== null) setClockOffset(serverTime - Date.now())
                    setProblem(null)
                } catch {
                    setProblem('The supplier list did not load.')
                }
            }),
        [],
    )

    useEffect(refresh, [refresh])

    // A breaker opens and closes by itself, so look again until all are closed.
    const allClosed = suppliers.every((supplier) => supplier.circuit.state === 'closed')
    useEffect(() => {
        if (allClosed) return
        const timer = setInterval(refresh, BREAKER_POLL_MS)
        return () => clearInterval(timer)
    }, [allClosed, refresh])

    const changeMode = useCallback(
        async (key: string, mode: SupplierMode) => {
            setChanging(key)
            try {
                const changed = await setSupplierMode(key, mode)
                setSuppliers((current) => current.map((supplier) => (supplier.key === key ? changed : supplier)))
                refresh()
            } catch {
                setProblem('The supplier could not be changed. Try again.')
            } finally {
                setChanging(null)
            }
        },
        [refresh],
    )

    return { suppliers, clockOffset, problem, changing, refresh, changeMode }
}
