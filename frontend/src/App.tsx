import { useCallback, useState } from 'react'
import { createSearch } from './api/client'
import type { SearchCriteria } from './api/types'
import { defaultCriteria } from './search/criteria'
import { Intro } from './search/Intro'
import { SearchForm } from './search/SearchForm'
import { SearchResults } from './search/SearchResults'
import { useSearchLocation } from './search/useSearchLocation'
import { SupplierControls } from './suppliers/SupplierControls'
import { useSuppliers } from './suppliers/useSuppliers'

export function App() {
    const { searchId, created, view, openSearch, changeView } = useSearchLocation()
    const [criteria, setCriteria] = useState(defaultCriteria)
    const suppliers = useSuppliers()

    const startSearch = useCallback(
        async (next: SearchCriteria) => openSearch(await createSearch(next)),
        [openSearch],
    )

    const controls = <SupplierControls {...suppliers} />

    return (
        <>
            <header className="masthead">
                <a className="wordmark" href="/">
                    SlowFare
                </a>
                <p>Fast flight search on slow suppliers. A demo with invented flights.</p>
            </header>
            <main>
                <SearchForm
                    criteria={criteria}
                    onChange={setCriteria}
                    onSearch={startSearch}
                    showExamples={searchId === null}
                />
                {searchId === null ? (
                    <Intro>{controls}</Intro>
                ) : (
                    <SearchResults
                        key={searchId}
                        searchId={searchId}
                        created={created}
                        view={view}
                        onViewChange={changeView}
                        onLoaded={setCriteria}
                        onSupplierFinished={suppliers.refresh}
                    >
                        {controls}
                    </SearchResults>
                )}
            </main>
        </>
    )
}
