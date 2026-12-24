import { useId } from 'react'
import { isDefaultView, type ListView, type SortKey } from './listView'

const STOPS: Choice<ListView['maxStops']>[] = [
    { value: null, label: 'Any' },
    { value: 0, label: 'Direct' },
    { value: 1, label: 'Up to 1 stop' },
]

const ORDERS: Choice<SortKey>[] = [
    { value: 'price', label: 'Price' },
    { value: 'duration', label: 'Duration' },
    { value: 'departure', label: 'Departure' },
]

type Props = { view: ListView; onChange: (view: ListView) => void; onReset: () => void }

export function ListControls({ view, onChange, onReset }: Props) {
    return (
        <div className="list-controls">
            <Choices
                legend="Stops"
                choices={STOPS}
                value={view.maxStops}
                onChange={(maxStops) => onChange({ ...view, maxStops })}
            />
            <Choices legend="Sort by" choices={ORDERS} value={view.sort} onChange={(sort) => onChange({ ...view, sort })} />
            {!isDefaultView(view) && (
                <button className="button button-quiet" type="button" onClick={onReset}>
                    Reset
                </button>
            )}
        </div>
    )
}

type Choice<T> = { value: T; label: string }

type ChoicesProps<T> = { legend: string; choices: Choice<T>[]; value: T; onChange: (value: T) => void }

/** Real radio buttons, so the arrow keys and screen readers work without any code. */
function Choices<T>({ legend, choices, value, onChange }: ChoicesProps<T>) {
    const name = useId()

    return (
        <fieldset className="choices">
            <legend>{legend}</legend>
            {choices.map((choice) => (
                <label key={choice.label}>
                    <input
                        type="radio"
                        name={name}
                        checked={choice.value === value}
                        onChange={() => onChange(choice.value)}
                    />
                    <span>{choice.label}</span>
                </label>
            ))}
        </fieldset>
    )
}
