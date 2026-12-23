import type { ReactNode } from 'react'

export function Intro({ children }: { children: ReactNode }) {
    return (
        <div className="intro">
            <section>
                <h1>See the first fares while slow suppliers are still answering.</h1>
                <p>
                    Every search asks several suppliers at once. Some are quick, some need half a minute, some fail.
                    Offers appear as soon as each one answers, and a timeline shows who did what.
                </p>
                <p>Break a supplier, search again, and watch the others carry on.</p>
            </section>
            {children}
        </div>
    )
}
