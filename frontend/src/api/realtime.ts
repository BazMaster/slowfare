import Echo from 'laravel-echo'
import Pusher from 'pusher-js'

const APP_KEY = import.meta.env.VITE_REVERB_APP_KEY ?? 'slowfare-local'

let echo: Echo<'reverb'> | null = null

function connection(): Echo<'reverb'> {
    if (echo === null) {
        const { protocol, hostname, port } = window.location
        const secure = protocol === 'https:'
        const socketPort = Number(port) || (secure ? 443 : 80)

        echo = new Echo({
            broadcaster: 'reverb',
            key: APP_KEY,
            Pusher,
            wsHost: hostname,
            wsPort: socketPort,
            wssPort: socketPort,
            forceTLS: secure,
            enabledTransports: ['ws', 'wss'],
        })
    }
    return echo
}

type Listener = {
    /** The search may have changed, or signals may have been missed. */
    onSignal: () => void
    onConnectionChange: (connected: boolean) => void
}

/** Listens to one search. Returns a function that stops listening. */
export function watchSearch(searchId: string, { onSignal, onConnectionChange }: Listener): () => void {
    const { connector } = connection()
    const channel = `searches.${searchId}`

    const report = () => onConnectionChange(connector.connectionStatus() === 'connected')
    const stopReporting = connector.onConnectionChange(report)
    report()

    connection()
        .channel(channel)
        // Runs after every (re)connect too, because the channel subscribes again.
        .subscribed(onSignal)
        // The dot means: use the event name as it is, without a PHP namespace.
        .listen('.search.updated', onSignal)

    return () => {
        stopReporting()
        connection().leave(channel)
    }
}
