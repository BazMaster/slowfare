import { useCallback, useEffect, useState } from 'react'
import { fetchAirports } from '../api/client'
import type { Airport } from '../api/types'

export function useAirports() {
    const [airports, setAirports] = useState<Airport[]>([])
    const [failed, setFailed] = useState(false)

    const load = useCallback(() => {
        fetchAirports().then(
            (loaded) => {
                setAirports(loaded)
                setFailed(false)
            },
            () => setFailed(true),
        )
    }, [])

    useEffect(load, [load])

    return { airports, failed, retry: load }
}
