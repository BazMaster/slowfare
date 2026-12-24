import { useEffect, useState } from 'react'

/** The current time, updated every `intervalMs`. Pass null to stop the clock. */
export function useNow(intervalMs: number | null): number {
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        if (intervalMs === null) return
        const timer = setInterval(() => setNow(Date.now()), intervalMs)
        return () => clearInterval(timer)
    }, [intervalMs])

    return now
}
