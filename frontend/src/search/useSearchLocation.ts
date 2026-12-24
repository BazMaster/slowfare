import { useCallback, useEffect, useState } from 'react'
import type { Snapshot } from '../api/types'
import { readView, writeView, type ListView } from '../offers/listView'

/** What the POST request already told us, so the page does not load it twice. */
export type CreatedSearch = { snapshot: Snapshot; joined: boolean }

type Location = { searchId: string | null; created: CreatedSearch | null; view: ListView }

const readParams = () => new URLSearchParams(window.location.search)

const readLocation = (): Location => ({
    searchId: readParams().get('search'),
    created: null,
    view: readView(readParams()),
})

/** Keeps the search id, the filter and the order in the URL, so reload, sharing and back/forward work. */
export function useSearchLocation() {
    const [location, setLocation] = useState(readLocation)

    useEffect(() => {
        const onPopState = () => setLocation(readLocation())
        window.addEventListener('popstate', onPopState)
        return () => window.removeEventListener('popstate', onPopState)
    }, [])

    const openSearch = useCallback((created: CreatedSearch) => {
        const { id } = created.snapshot
        const params = readParams()
        if (params.get('search') !== id) {
            // The filter and the order stay in the address: they are wishes about flights, not about one search.
            params.set('search', id)
            window.history.pushState(null, '', `?${params}`)
        }
        setLocation({ searchId: id, created, view: readView(params) })
    }, [])

    // Replaces the history entry: "Back" leads to the previous search, not through every click on a filter.
    const changeView = useCallback((view: ListView) => {
        const params = readParams()
        writeView(params, view)
        window.history.replaceState(null, '', `?${params}`)
        setLocation((current) => ({ ...current, view }))
    }, [])

    return { ...location, openSearch, changeView }
}
