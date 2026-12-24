/** Heading of a scrolling list that is worked through: the title, how much of it is done, and a bar. */
export default function ListHead({ title, done, total }: { title: string; done: number; total: number }) {
  return (
    <div className="list-head">
      <h2>{title}</h2>
      <strong>
        {done} / {total}
      </strong>
      <div className="progress-bar" role="progressbar" aria-label={title} aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
        <div style={{ width: `${(done / Math.max(1, total)) * 100}%` }} />
      </div>
    </div>
  )
}
