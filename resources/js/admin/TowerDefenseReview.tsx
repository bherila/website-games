import type { ReactElement } from 'react'

export interface Review {
  minimum: number
  rounds: number
  groups: {
    level: number
    hard: boolean
    waves: number
    rounds: number
    wins: number
    peak: number | null
    losses: number
  }[]
}

export function TowerDefenseReview({ review }: { review: Review }): ReactElement {
  const groups = [...review.groups].sort((a, b) => a.wins / a.rounds - b.wins / b.rounds)
  return (
    <section aria-labelledby="tower-review-heading" className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <h2 className="mb-2 text-xl font-bold" id="tower-review-heading">Tower Defense balance</h2>
      <p className="text-sm text-muted-foreground">
        {review.rounds} finished rounds from signed-in players this month and the two preceding months.
        Retries count separately. Only groups with at least {review.minimum} rounds appear here.
      </p>
      {groups.length === 0
        ? <p className="mt-3 font-medium">Waiting for more rounds on the same map and difficulty.</p>
        : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
                <caption className="pb-2 text-left">Lowest win rates first. Tied loss counts show the earliest wave.</caption>
                <thead>
                  <tr>{['Map', 'Mode', 'Waves', 'Wins', 'Win rate', 'Most losses'].map((column) => <th key={column} scope="col" className="py-2 pr-4">{column}</th>)}</tr>
                </thead>
                <tbody>
                  {groups.map((row) => (
                    <tr className="border-t border-border" key={`${row.level}-${String(row.hard)}-${row.waves}`}>
                      <th className="py-2 pr-4" scope="row">{row.level}</th>
                      <td className="pr-4">{row.hard ? 'Hard' : 'Normal'}</td>
                      <td className="pr-4">{row.waves}</td>
                      <td className="pr-4">{row.wins} / {row.rounds}</td>
                      <td className="pr-4">{(100 * row.wins / row.rounds).toFixed(1)}%</td>
                      <td>{row.peak === null ? 'None' : `Wave ${row.peak} (${row.losses})`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
    </section>
  )
}
