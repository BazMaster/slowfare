import type { Snapshot } from '../api/types'
import { useNow } from '../shared/useNow'
import { axisLength, axisTicks, timelineRow, type TimelineRow, type Tone } from './timeline'

const FRAME_MS = 100

const TONE_SYMBOL: Record<Tone, string> = { waiting: '·', active: '▸', good: '✓', bad: '✕' }

type Props = { snapshot: Snapshot; clockOffset: number; connected: boolean }

/** Who answered, who failed and what came from the cache, on one time axis. */
export function SupplierTimeline({ snapshot, clockOffset, connected }: Props) {
    const running = snapshot.status === 'running'
    const now = useNow(running ? FRAME_MS : null) + clockOffset
    const length = axisLength(snapshot, now)
    const ticks = axisTicks(length).map((seconds) => ({ seconds, left: `${(seconds * 100_000) / length}%` }))

    return (
        <section className="board" aria-labelledby="board-title">
            <header className="board-header">
                <h2 id="board-title">Suppliers</h2>
                <div className="board-axis" aria-hidden="true">
                    {ticks.map(({ seconds, left }) => (
                        <span key={seconds} style={{ left }}>
                            {seconds} s
                        </span>
                    ))}
                </div>
            </header>

            <ul className="board-rows">
                {snapshot.suppliers.map((run) => (
                    <Row key={run.key} row={timelineRow(run, snapshot, now)} ticks={ticks.map((tick) => tick.left)} />
                ))}
            </ul>

            <footer className="board-footer">
                <ul className="legend" aria-label="Legend">
                    <li><i className="swatch swatch-waiting" /> waiting</li>
                    <li><i className="swatch swatch-arriving" /> offers arriving</li>
                    <li><i className="swatch swatch-first" /> first offers</li>
                    <li><i className="swatch swatch-cached" /> from cache</li>
                    <li><i className="swatch swatch-bad" /> failed</li>
                </ul>
                {running && <p>{connected ? 'Live connection' : 'No live connection, checking every 2 s'}</p>}
                <a className="board-link" href="#controls">
                    Break a supplier
                </a>
            </footer>
        </section>
    )
}

function Row({ row, ticks }: { row: TimelineRow; ticks: string[] }) {
    return (
        <li className="board-row" data-tone={row.tone} data-cached={row.cached}>
            <div className="board-name">
                <h3>{row.name}</h3>
                {row.cached && <span className="badge">Cached</span>}
            </div>

            <div className="track" aria-hidden="true">
                {ticks.map((left) => (
                    <i key={left} className="track-line" style={{ left }} />
                ))}
                {row.bar && <Bar bar={row.bar} />}
            </div>

            <div className="board-status">
                <strong>
                    <span className="tone" aria-hidden="true">
                        {TONE_SYMBOL[row.tone]}
                    </span>
                    {row.status}
                </strong>
                <span>{row.detail}</span>
            </div>
            <div className="board-duration">{row.duration ?? '–'}</div>
            {row.error && <p className="board-error">{row.error}</p>}
        </li>
    )
}

function Bar({ bar: { left, width, firstOffer } }: { bar: NonNullable<TimelineRow['bar']> }) {
    const end = left + width
    const waitingUntil = firstOffer ?? end

    return (
        <>
            <i className="bar bar-waiting" style={{ left: `${left}%`, width: `${waitingUntil - left}%` }} />
            {firstOffer !== null && (
                <>
                    <i className="bar bar-arriving" style={{ left: `${firstOffer}%`, width: `${end - firstOffer}%` }} />
                    <i className="bar-first" style={{ left: `${firstOffer}%` }} />
                </>
            )}
        </>
    )
}
