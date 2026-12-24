export default function SavingsBasis({ data }) {
  const p = data.pricing
  if (!p) return <small>Historical simulation</small>
  const count = p.supplied.length
  return (
    <details className="mt-2 text-xs font-normal leading-5 break-words">
      <summary className="cursor-pointer">
        {count ? count + ' online inputs / ' + Object.keys(p.rates).length : 'Simulation defaults'}
      </summary>
      {count > 0 && <div>{p.source} · Rates dated {p.asOf.slice(0,10)} · Retrieved {new Date(p.checked).toLocaleString()}</div>}
      <div>Inputs at incident creation. Estimated loss avoided after repair costs.</div>
      {Object.entries(p.rates).map(([key,value]) =>
        <div key={key}>{key.replaceAll('_',' ')}: {value} ({p.supplied.includes(key) ? 'feed' : 'default'})</div>
      )}
    </details>
  )
}
