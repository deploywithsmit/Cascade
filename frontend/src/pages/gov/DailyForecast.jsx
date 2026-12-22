import { useState } from 'react'
import { Droplets, Thermometer } from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts'

const views = [
  [
    'Storage',
    'MCM',
    [
      ['closing', 'Stored water', '#14618e'],
      ['usable', 'Usable water', '#077564'],
    ],
  ],
  [
    'Distribution',
    'MCM/day',
    [
      ['demand', 'Demand', '#92400e'],
      ['delivered', 'Proposed supply', '#14618e'],
    ],
  ],
  ['Temperature', '°C', [['temp', 'Mean temperature', '#a34b12']]],
  ['Evaporation', 'm³/day', [['vapour', 'Expected evaporation', '#077564']]],
]
const names = {
  opening: 'Opening storage',
  inflow: 'Inflow',
  rain: 'Direct rain',
  evaporation: 'Evaporation',
  demand: 'Demand',
  expected_consumption: 'Consumption trend',
  target: 'Target after conservation',
  delivered: 'Proposed supply',
  outflow: 'Total outflow',
  closing: 'Closing storage',
  usable: 'Usable water',
  shortage: 'Shortage',
  overflow: 'Overflow',
}
const date = (day) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
const fmt = (n, digits = 3) =>
  n.toLocaleString('en-IN', { maximumFractionDigits: digits })

export function DailyForecast({ rows, training }) {
  const [view, choose] = useState(0),
    [index, select] = useState(0)
  const [, unit, lines] = views[view]
  const data = rows.map((r) => ({
    ...r,
    temp: r.weather.temperature_c,
    vapour: r.evaporation * 1e6,
    label: date(r.day),
  }))
  const day = data[index]
  const total = data.reduce((sum, r) => sum + r.vapour, 0)
  return (
    <section
      aria-label="15-day forecast"
      className="space-y-3 border-y border-slate-200 py-4"
    >
      <div className="flex flex-wrap justify-between gap-2">
        <h3>
          15-day outlook · {date(data[0].day)} – {date(data.at(-1).day)}
        </h3>
        <span className="text-slate-600 text-xs">
          {training ? 'Simulated dam readings' : 'Estimated conditions'} · Daily
          values
        </span>
      </div>
      <div
        role="group"
        aria-label="Graph metric"
        className="flex flex-wrap gap-1"
      >
        {views.map(([name], n) => (
          <button
            type="button"
            key={name}
            aria-pressed={n === view}
            onClick={() => choose(n)}
            className={
              'px-3 py-2 text-xs font-semibold cursor-pointer ' +
              (n === view
                ? 'bg-[#183958] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200')
            }
          >
            {name}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs items-center">
        {lines.map(([key, name, color], n) => (
          <span key={key} className="flex items-center gap-2">
            <span
              style={{ borderColor: color }}
              className={'w-6 border-t-[3px] ' + (n ? 'border-dashed' : '')}
            />
            {name}
          </span>
        ))}
        <b>{unit}</b>
      </div>
      <div className="h-60 min-w-0" data-forecast-chart>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 12, right: 18, left: 0, bottom: 0 }}
            onClick={(state) => {
              const n = Number(state?.activeTooltipIndex)
              if (state?.activeTooltipIndex != null && data[n]) select(n)
            }}
          >
            <CartesianGrid
              vertical={false}
              stroke="#dce5eb"
              strokeDasharray="3 4"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              minTickGap={14}
              tickMargin={10}
              tick={{ fontSize: 11, fill: '#45596b' }}
            />
            <YAxis
              width={58}
              domain={view === 2 ? ['auto', 'auto'] : [0, 'auto']}
              tickFormatter={(v) => fmt(v)}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: '#45596b' }}
            />
            <Tooltip
              formatter={(v) => fmt(Number(v), view === 3 ? 0 : 3) + ' ' + unit}
              contentStyle={{ fontSize: 12, borderRadius: 5 }}
            />
            <ReferenceLine
              x={day.label}
              stroke="#64748b"
              strokeDasharray="4 4"
            />
            {lines.map(([key, name, color], n) => (
              <Line
                key={key}
                dataKey={key}
                name={name}
                stroke={color}
                strokeWidth={2.5}
                strokeDasharray={n ? '6 4' : undefined}
                dot={{ r: 2.8, fill: 'white' }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {view === 0
          ? 'Usable water excludes dead storage and the emergency reserve.'
          : view === 1
            ? 'Demand is shown before conservation. Supply is the proposed amount for users.'
            : view === 2
              ? 'Forecast temperatures are daily means. Missing days use historical averages.'
              : 'Evaporation is the water expected to leave the reservoir as vapour.'}
      </p>
      <div className="flex flex-wrap justify-between gap-1 pt-2">
        <h3>Daily temperature and evaporation</h3>
        <span className="text-sm">
          15-day loss · <b>{fmt(total, 0)} m³</b>
        </span>
      </div>
      <p className="text-xs text-slate-600">
        Choose a day for the full water balance. One cubic metre (m³) equals
        1,000 litres.
      </p>
      <div
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
        role="group"
        aria-label="Daily weather"
      >
        {data.map((r, n) => (
          <button
            type="button"
            key={r.day}
            aria-pressed={index === n}
            onClick={() => select(n)}
            className={
              'cursor-pointer text-left border p-2.5 text-xs tabular-nums ' +
              (n === index
                ? 'bg-teal-50 border-teal-700 ring-1 ring-teal-700'
                : 'border-slate-200 hover:bg-slate-50')
            }
          >
            <strong className="block mb-1">{r.label}</strong>
            <span className="flex gap-1 items-center">
              <Thermometer size={14} className="text-orange-800" />
              {fmt(r.temp, 1)} °C
            </span>
            <span className="flex gap-1 items-center mt-1 text-teal-900">
              <Droplets size={14} />
              {fmt(r.vapour, 0)} m³
            </span>
            {r.risk !== 'Within limits' && (
              <b className="block text-red-800">{r.risk}</b>
            )}
          </button>
        ))}
      </div>
      <div
        aria-live="polite"
        className="bg-slate-50 rounded-md p-3 space-y-2 text-sm"
      >
        <strong>
          {day.label} · {day.risk}
        </strong>
        <p>
          {training && day.source === 'Historical mean' ? 'Simulated history' : day.source} · {fmt(day.temp, 1)} °C ·{' '}
          {fmt(day.weather.humidity_pct, 1)}% humidity ·{' '}
          {fmt(day.weather.wind_kmh, 1)} km/h wind · {fmt(day.weather.rain_mm)}{' '}
          mm rain
        </p>
        <p>
          Expected evaporation · <b>{fmt(day.vapour, 0)} m³</b> (
          {fmt(day.evaporation, 6)} MCM)
        </p>
        <details>
          <summary>Water balance for {day.label} · MCM</summary>
          <dl className="grid gap-x-6 sm:grid-cols-2">
            {Object.entries(names).map(([key, name]) => (
              <div
                className="flex justify-between gap-2 border-b border-slate-200 py-1"
                key={key}
              >
                <dt>{name}</dt>
                <dd className="tabular-nums">{fmt(day[key], 6)}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </section>
  )
}
