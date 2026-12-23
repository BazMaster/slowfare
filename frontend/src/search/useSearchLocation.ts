import { useCallback, useEffect, useState } from 'react'
import type { Snapshot } from '../api/types'

/** What the POST request already told us, so the page does not load it twice. */
export type CreatedSearch = { snapshot: Snapshot; joined: boolean }

type Location = { searchId: string | null; created: CreatedSearch | null }

const readSearchId = () => new URLSearchParams(window.location.search).get('search')

/** Keeps the search id in the URL, so reload, sharing and back/forward work. */
export function useSearchLocation() {
    const [location, setLocation] = useState<Location>(() => ({ searchId: readSearchId(), created: null }))

    useEffect(() => {
        const onPopState = () => setLocation({ searchId: readSearchId(), created: null })
        window.addEventListener('popstate', onPopState)
        return () => window.removeEventListener('popstate', onPopState)
    }, [])

    const openSearch = useCallback((created: CreatedSearch) => {
        const { id } = created.snapshot
        if (readSearchId() !== id) window.history.pushState(null, '', `?search=${encodeURIComponent(id)}`)
        setLocation({ searchId: id, created })
    }, [])

    return { ...location, openSearch }
}
