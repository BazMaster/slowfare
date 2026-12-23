import { useEffect, useRef, useState } from 'react'
import { ApiError, ValidationError } from '../api/client'
import type { SearchCriteria } from '../api/types'
import { daysFromToday, EXAMPLES } from './criteria'
import { Field } from './Field'
import { useAirports } from './useAirports'

type Props = {
    criteria: SearchCriteria
    onChange: (criteria: SearchCriteria) => void
    onSearch: (criteria: SearchCriteria) => Promise<void>
    showExamples: boolean
}

const ADULTS = [1, 2, 3, 4, 5, 6, 7, 8, 9]

export function SearchForm({ criteria, onChange, onSearch, showExamples }: Props) {
    const { airports, failed: airportsFailed, retry } = useAirports()
    const [busy, setBusy] = useState(false)
    const [problem, setProblem] = useState<string | null>(null)
    const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
    const form = useRef<HTMLFormElement>(null)

    useEffect(() => {
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }, [fieldErrors])

    const change = (part: Partial<SearchCriteria>) => onChange({ ...criteria, ...part })

    async function search(wanted: SearchCriteria) {
        if (busy) return
        setBusy(true)
        setProblem(null)
        setFieldErrors({})
        try {
            await onSearch(wanted)
        } catch (error) {
            if (error instanceof ValidationError) setFieldErrors(error.fields)
            else setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Try again.')
        } finally {
            setBusy(false)
        }
    }

    const airportOptions = airports.map(({ code, city }) => (
        <option key={code} value={code}>
            {city} ({code})
        </option>
    ))

    return (
        <form
            ref={form}
            className="search-form"
            aria-label="Flight search"
            noValidate
            onSubmit={(event) => {
                event.preventDefault()
                void search(criteria)
            }}
        >
            <div className="search-fields">
                <Field label="From" errors={fieldErrors.origin}>
                    {(control) => (
                        <select
                            {...control}
                            value={criteria.origin}
                            disabled={airports.length === 0}
                            onChange={(event) => change({ origin: event.target.value })}
                        >
                            {airportOptions}
                        </select>
                    )}
                </Field>
                <Field label="To" errors={fieldErrors.destination}>
                    {(control) => (
                        <select
                            {...control}
                            value={criteria.destination}
                            disabled={airports.length === 0}
                            onChange={(event) => change({ destination: event.target.value })}
                        >
                            {airportOptions}
                        </select>
                    )}
                </Field>
                <Field label="Date" errors={fieldErrors.departure_date}>
                    {(control) => (
                        <input
                            {...control}
                            type="date"
                            min={daysFromToday(0)}
                            value={criteria.departure_date}
                            onChange={(event) => change({ departure_date: event.target.value })}
                        />
                    )}
                </Field>
                <Field label="Adults" errors={fieldErrors.adults}>
                    {(control) => (
                        <select
                            {...control}
                            value={criteria.adults}
                            onChange={(event) => change({ adults: Number(event.target.value) })}
                        >
                            {ADULTS.map((count) => (
                                <option key={count}>{count}</option>
                            ))}
                        </select>
                    )}
                </Field>
                <button className="button button-primary" type="submit" aria-disabled={busy}>
                    {busy ? 'Starting…' : 'Search'}
                </button>
            </div>

            <div className="search-options">
                <label className="checkbox">
                    <input
                        type="checkbox"
                        checked={criteria.skip_cache}
                        onChange={(event) => change({ skip_cache: event.target.checked })}
                    />
                    Skip cache
                </label>
                {showExamples && (
                    <div className="examples">
                        <span>Try:</span>
                        {EXAMPLES.map(({ label, origin, destination }) => (
                            <button
                                key={label}
                                className="button button-quiet"
                                type="button"
                                onClick={() => {
                                    const example = { ...criteria, origin, destination }
                                    onChange(example)
                                    void search(example)
                                }}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {problem && (
                <p className="notice notice-bad" role="alert">
                    {problem}
                </p>
            )}
            {airportsFailed && (
                <p className="notice notice-bad" role="alert">
                    The list of airports did not load.{' '}
                    <button className="button button-quiet" type="button" onClick={retry}>
                        Try again
                    </button>
                </p>
            )}
        </form>
    )
}
