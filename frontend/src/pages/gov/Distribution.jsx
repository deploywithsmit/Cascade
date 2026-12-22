import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  LineChart,
  Line,
  Tooltip,
  XAxis,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { Download } from 'lucide-react'
import { colors } from './zoneColors'
import { apiClient as api } from '@/services/api'

async function pdf(r) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF()
  doc
    .setTextColor('#11796e')
    .setFontSize(20)
    .text('Cascade   /   Water distribution', 14, 21)
  doc
    .setTextColor('#253846')
    .setFontSize(11)
    .text(
      'SYNTHETIC   |   ' + r.start + ' to ' + r.end + '   |   Cubic metres',
      14,
      31,
    )
  doc.text(
    'Efficiency ' +
      r.efficiency +
      '%     Excess ' +
      r.waste +
      '     Estimated leakage ' +
      r.leak +
      '     Reserve left ' +
      r.remaining,
    14,
    43,
  )
  doc.setFont('courier').setFontSize(9)
  const line = (a, y) =>
    doc.text(
      a.map((v, i) => String(v ?? '-').padEnd(i === 0 ? 18 : 10)).join(''),
      14,
      y,
    )
  line(
    ['Zone', 'Supplied', 'Demand', 'Next 15', 'Change', 'Loss', 'Status'],
    58,
  )
  r.rows.forEach((z, i) =>
    line(
      [
        z.name,
        z.supply,
        z.demand,
        z.next,
        z.supply === null ? '-' : z.transfer,
        z.leak,
        z.status,
      ],
      68 + i * 9,
    ),
  )
  doc
    .setFont('helvetica')
    .text(
      [
        'Proposed changes use surplus and a discretionary reserve of ' +
          r.available +
          ' m3.',
        'Prioritize low supply ratios first and respect pipeline capacity. Verify missing readings before allocating.',
        'Forecast repeats the last seven demand days with 2% growth. Leakage assumes 3.5% of metered supply.',
      ],
      14,
      135,
    )
  doc.text('Daily totals and projected demand (m3)', 14, 164)
  doc.setFont('courier')
  line(['Day', 'Supply', 'Demand', 'Forecast'], 175)
  for (let i = 0; i < 15; i++)
    line(
      [
        i + 1,
        ...['daily', 'needs', 'forecast'].map((k) =>
          r.rows.reduce((v, z) => v + z[k][i], 0),
        ),
      ],
      182 + i * 6,
    )
  doc.addPage()
  doc
    .setFont('helvetica', 'bold')
    .setFontSize(15)
    .text('Proposed redistribution / Synthetic', 14, 22)
  doc.setFont('helvetica', 'normal').setFontSize(10)
  r.rows.forEach((z, i) => {
    const y = 40 + i * 37
    doc.text(
      z.name +
        '  |  Residents ' +
        z.population +
        '  |  Capacity ' +
        z.capacity +
        ' m³',
      14,
      y,
    )
    doc.text(r.recommendations?.[i] || 'See transfer table', 14, y + 7, {
      maxWidth: 180,
    })
    doc.text(
      'Daily m³: ' + z.daily.map((v) => v ?? '-').join(' / '),
      14,
      y + 19,
      { maxWidth: 180 },
    )
  })
  doc.save('Cascade-' + r.end + '.pdf')
}
export function Distribution({ state, act, busy }) {
  const [id, set] = useState(''),
    [r, load] = useState(),
    [err, error] = useState('')
  const key = id || state.reports[0]?.id
  useEffect(() => {
    let ok = true
    api
      .get('/api/distribution/' + key)
      .then((v) => {
        if (ok) {
          load(v)
          error('')
        }
      })
      .catch((e) => error(e.message))
    return () => {
      ok = false
    }
  }, [key])
  if (err || !r) return <p>{err || 'Preparing report…'}</p>
  const daily = r.rows[0].daily.map((_, i) => ({
    day: i + 1,
    ...Object.fromEntries(
      ['daily', 'needs', 'forecast'].map((k) => [
        k,
        r.rows.reduce((v, z) => v + z[k][i], 0),
      ]),
    ),
  }))
  return (
    <div className="space-y-4">
      <section className="panel">
        <div className="flex flex-wrap gap-2 items-center">
          <h2 className="mr-auto">15-day distribution · m³</h2>
          <select
            className="border rounded-lg p-2 max-w-full"
            value={key}
            onChange={(e) => set(e.target.value)}
          >
            {state.reports.map((v) => (
              <option key={v.id} value={v.id}>
                {v.created} UTC · {v.automatic ? 'Scheduled' : 'Manual'} #{v.id}
              </option>
            ))}
          </select>
          <button
            className="chip"
            disabled={busy}
            onClick={() => {
              set('')
              act('/distribution')
            }}
          >
            Generate now
          </button>
          <button
            className="solid"
            onClick={() => pdf(r).catch((e) => error(e.message))}
          >
            <Download size={15} />
            PDF
          </button>
        </div>
        <p>
          {r.start} – {r.end} · Synthetic readings · Updated every 15 days
        </p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          {[
            ['Efficiency', r.efficiency + '%'],
            ['Excess supply', r.waste],
            ['Estimated leakage', r.leak],
            ['Free reserve left', r.remaining],
          ].map(([k, v]) => (
            <div className="bg-slate-50 p-3 rounded-xl" key={k}>
              {k}
              <h2>{v}</h2>
            </div>
          ))}
        </div>
      </section>
      <div className="grid xl:grid-cols-2 gap-4">
        <section className="panel">
          <h2>Supply and demand by zone</h2>
          <ResponsiveContainer width="100%" height={265}>
            <BarChart
              data={r.rows.map((z) => ({
                ...z,
                label: z.name.split(' ')[0],
                after: z.supply === null ? null : z.supply + z.transfer,
              }))}
            >
              <XAxis dataKey="label" fontSize={10} />
              <Tooltip />
              <Legend />
              <Bar dataKey="supply" fill="#11796e" />
              <Bar dataKey="demand" fill="#88adf0" />
              <Bar dataKey="after" name="Proposed" fill="#dfac4e" />
            </BarChart>
          </ResponsiveContainer>
        </section>
        <section className="panel">
          <h2>Daily trend and next 15 days</h2>
          <ResponsiveContainer width="100%" height={265}>
            <LineChart data={daily}>
              <XAxis dataKey="day" />
              <Tooltip />
              <Legend />
              {['daily', 'needs', 'forecast'].map((k, i) => (
                <Line
                  key={k}
                  dataKey={k}
                  stroke={['#11796e', '#4478cf', '#ce8417'][i]}
                  name={['Known supply', 'Demand', 'Next period'][i]}
                  strokeWidth={2}
                  strokeDasharray={i === 2 ? '5 3' : null}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </section>
      </div>
      <section className="panel">
        <h2>Redistribution plan</h2>
        <p>
          Use surplus first, then up to {r.available} m³ from available
          reserves. Positive changes increase supply.
        </p>
        <div className="overflow-auto">
          <table className="w-full whitespace-nowrap text-left my-4">
            <thead>
              <tr>
                {[
                  'Area',
                  '15 days · hover for detail',
                  'Efficiency',
                  'Supplied',
                  'Demand',
                  'Next 15',
                  'Change',
                  'After',
                ].map((k) => (
                  <th className="p-2" key={k}>
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.rows.map((z) => (
                <tr key={z.name} className="border-t border-slate-100">
                  <td className="p-2 font-medium">
                    {z.name}
                    <p style={{ color: colors[z.status] }}>{z.status}</p>
                  </td>
                  <td className="pr-4">
                    {z.daily.map((v, i) => (
                      <span
                        key={i}
                        title={
                          'Day ' +
                          (i + 1) +
                          ' · ' +
                          (v ?? 'Unknown') +
                          ' / ' +
                          z.needs[i] +
                          ' m³'
                        }
                        className="inline-block w-2.5 h-6 rounded-sm mr-px"
                        style={{
                          background:
                            colors[
                              v === null
                                ? 'Unknown'
                                : v < 0.5 * z.needs[i]
                                  ? 'Critical'
                                  : v < 0.95 * z.needs[i]
                                    ? 'Low'
                                    : v > 1.1 * z.needs[i]
                                      ? 'Excess'
                                      : 'Adequate'
                            ],
                        }}
                      />
                    ))}
                  </td>
                  <td>
                    {z.supply === null ? (
                      '—'
                    ) : (
                      <meter
                        min="0"
                        max="100"
                        value={Math.min(
                          100,
                          (100 * z.demand) / (z.supply || 1),
                        )}
                      />
                    )}
                  </td>
                  {[
                    z.supply,
                    z.demand,
                    z.next,
                    z.supply === null
                      ? null
                      : (z.transfer > 0 ? '+' : '') + z.transfer,
                    z.supply === null ? null : z.supply + z.transfer,
                  ].map((v, i) => (
                    <td className="p-2" key={i}>
                      {v ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid sm:grid-cols-2 gap-2 mb-4">
          {r.recommendations?.map((t) => (
            <div key={t} className="p-3 rounded-lg bg-slate-50">
              {t}
            </div>
          ))}
        </div>
        <p>
          Demand uses 135 L per resident per day with daily variation. Forecast
          repeats the latest week with 2% growth. Leakage assumes 3.5% of known
          supply. Efficiency measures the share serving estimated demand. Grey
          zones need readings before allocation.
        </p>
      </section>
    </div>
  )
}
