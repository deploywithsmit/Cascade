import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { apiClient } from '@/services/api'
import { loadGoogle, drawGoogle } from '@/services/googleMap'
import 'leaflet/dist/leaflet.css'

import { colors } from './zoneColors'
const layers = [
  'Pipelines',
  'Zones',
  'Facilities',
  'Reservoir',
  'Traffic',
  'Complaints',
  'Response',
]
import roads from './puneRoads.json'
const dams = [
  ['Khadakwasla', 18.44167, 73.76806],
  ['Panshet', 18.37806, 73.61346],
  ['Temghar', 18.45, 73.53333],
  ['Varasgaon', 18.38694, 73.6125],
]
const routes = roads.map((r) => ({
  ...r,
  path: r.path.map(([lng, lat]) => [lat, lng]),
}))
const links = [5, 6, 4, 8, 1, 9]
// Follow the street network around the incident segment.
function alternate(segment) {
  const queue = [[segment.start, []]],
    seen = new Set()
  for (const [node, path] of queue) {
    if (node === segment.end) return path
    if (seen.has(node)) continue
    seen.add(node)
    for (const edge of routes) {
      if (edge === segment) continue
      if (edge.start === node) queue.push([edge.end, path.concat(edge.path)])
      if (edge.end === node)
        queue.push([edge.start, path.concat([...edge.path].reverse())])
    }
  }
  return []
}
function badge(point, text, bg, group, onClick, w = 30) {
  const el = document.createElement('div')
  el.textContent = text
  el.style.cssText =
    'background:' +
    bg +
    ';border:2px solid white;border-radius:10px;padding:4px;color:white;box-shadow:0 2px 6px #24444b44;font:bold 12px system-ui;text-align:center;white-space:nowrap'
  return L.marker(point, {
    icon: L.divIcon({ html: el, className: '', iconSize: [w, 27] }),
    title: text,
  })
    .on('click', onClick)
    .addTo(group)
}
export function DistrictMap({ state, live }) {
  const host = useRef(null)
  const googleHost = useRef(null)
  const cache = useRef(null)
  const [view, focus] = useState('City')
  const [maps, ready] = useState(null)
  const [offline, chooseOffline] = useState(false)
  const [traffic, showTraffic] = useState(false)
  const [notice, message] = useState('Checking Google Maps…')
  const useGoogle = maps && !offline
  useEffect(() => {
    let active = true
    const fail = () => {
      if (active) {
        ready(null)
        message('Google Maps unavailable · using offline map')
      }
    }
    window.gm_authFailure = fail
    apiClient
      .get('/api/maps/config')
      .then(async (config) => {
        if (!active) return
        if (!config.browserKey) {
          message('Offline map · Google Maps key not configured')
          return
        }
        const sdk = await loadGoogle(config.browserKey)
        if (active) {
          ready(sdk)
          message('')
        }
      })
      .catch(fail)
    return () => {
      active = false
      delete window.gm_authFailure
    }
  }, [])
  const [info, select] = useState('')
  const [hidden, set] = useState([])
  const key = JSON.stringify([
    state.population,
    state.areas,
    live ? null : state.incident,
    live ? state.observed : [],
    live,
  ])
  useEffect(() => {
    const [population, areas, incident, observed, isLive] = JSON.parse(key)
    const map = L.map(
      useGoogle ? document.createElement('div') : host.current,
      {
        zoomSnap: 0.25,
        scrollWheelZoom: false,
        attributionControl: false,
        maxZoom: 18,
        minZoom: 8,
      },
    )
    map.setView([18.518, 73.854], 13)
    const groups = Object.fromEntries(
      layers.map((k) => [k, L.layerGroup().addTo(map)]),
    )
    let bounds = L.latLngBounds([
      [18.438, 73.748],
      [18.557, 73.945],
    ])
    const d = incident?.details,
      active = incident?.phase !== 'Resolved' && d,
      metrics = d?.current || d?.before,
      completed = d?.plan?.slice(0, d.history.length) || [],
      restored = completed.some((s) => s.kind === 'restore')
    if (isLive) {
      bounds = L.latLngBounds([])
      for (const o of observed) {
        if (!o.segment.geometry) continue
        const line = L.polyline(
          o.segment.geometry.map(([x, y]) => [y, x]),
          {
            weight: 7,
            color: !o.usable
              ? colors.Unknown
              : o.analysis.loss_lps
                ? colors.Critical
                : colors.Adequate,
          },
        ).addTo(groups.Pipelines)
        line.on('click', () =>
          select(
            o.project +
              ' · ' +
              o.segment.sensor +
              ' · ' +
              o.analysis.status +
              ' · ' +
              o.observed_at,
          ),
        )
        bounds.extend(line.getBounds())
      }
    } else {
      if (view === 'Dams')
        bounds = L.latLngBounds([
          [18.352, 73.5],
          [18.47, 73.81],
        ])
      if (view === 'Panshet Valley')
        bounds = L.latLngBounds([
          [18.373, 73.6],
          [18.392, 73.626],
        ])
      const compact = view !== 'City'
      for (const [name, y, x] of dams) {
        if (!compact && name !== 'Khadakwasla') continue
        const label = name + ' Dam'
        const detail = () =>
          select(
            name +
              ' Dam · ' +
              y +
              '° N, ' +
              x +
              '° E · Reference location only',
          )
        const pin = badge(
          [y, x],
          label,
          '#12528a',
          groups.Reservoir,
          detail,
          132,
        )
        if (view === 'Dams' && ['Panshet', 'Varasgaon'].includes(name))
          pin.options.icon.options.html.style.translate =
            name === 'Panshet' ? '0 12px' : '0 -12px'
      }
      routes.forEach(({ path, roads }, j) => {
        const idx = links.indexOf(j)
        const hit = active && idx === d.zone
        const lineColor = hit
          ? d.severity >= 70
            ? colors.Critical
            : colors.Low
          : j === 0
            ? '#12528a'
            : colors.Adequate
        const pressure = hit ? metrics['Pressure (bar)'] : 4
        const info = () =>
          select(
            'P' +
              String(j + 1).padStart(2, '0') +
              ' · ' +
              roads.join(' / ') +
              ' · ' +
              pressure +
              ' bar · ' +
              (hit ? d.name : 'Simulated main'),
          )
        L.polyline(path, {
          weight: 7,
          color: '#fff',
          interactive: false,
        }).addTo(groups.Pipelines)
        L.polyline(path, { weight: hit ? 6 : 4, color: lineColor })
          .addTo(groups.Pipelines)
          .on('click', info)
        if (idx < 0 || compact) return
        const point = path.at(-1)
        const status = hit ? d.supply : 'Adequate'
        const detail = () =>
          select(
            areas[idx] +
              ' · ' +
              status +
              ' · ' +
              population[idx].toLocaleString() +
              ' residents · ' +
              pressure +
              ' bar',
          )
        L.circle(point, {
          radius: 1150,
          color: colors[status],
          fillOpacity: hit ? 0.32 : 0.1,
          weight: 1,
          interactive: false,
        }).addTo(groups.Zones)
        badge(
          point,
          areas[idx],
          hit ? lineColor : '#213f50',
          groups.Zones,
          detail,
          100,
        )
        const at = (f) => path[Math.floor((path.length - 1) * f)]
        const station = idx % 2 === 0
        badge(
          at([0.26, 0.24, 0.48, 0.48, 0.35, 0.54][idx]),
          station ? 'P' : 'T',
          hit && !restored && incident.kind === 4 ? colors.Critical : '#386bb0',
          groups.Facilities,
          () =>
            select(
              areas[idx] +
                (station
                  ? ' · Pump station · ' +
                    (hit && !restored && incident.kind === 4
                      ? 'Failure'
                      : 'Running')
                  : ' · Storage tank · 600 m³ capacity'),
            ),
        )
        const road = hit ? metrics['Traffic (%)'] : 30
        const closed = hit && !restored && [0, 6, 9].includes(incident.kind)
        L.polyline(
          path.slice(
            Math.floor(path.length * 0.56),
            Math.floor(path.length * 0.75),
          ),
          {
            weight: 6,
            color: closed
              ? '#344054'
              : road > 75
                ? colors.Critical
                : road > 45
                  ? colors.Low
                  : '#75bba3',
            dashArray: closed ? '6 5' : null,
          },
        )
          .addTo(groups.Traffic)
          .on('click', () =>
            select(
              roads[0] +
                ' · ' +
                (closed ? 'Road closed · ' : '') +
                road +
                '% simulated congestion',
            ),
          )
        if (idx === d?.zone && completed.length) {
          const layer = groups.Response
          for (const [n, step] of completed.entries()) {
            const latest = n === completed.length - 1
            if (!latest && (restored || step.kind === 'notify')) continue
            const color = {
              access: '#8a4ec0',
              supply: '#0369a1',
              notify: '#9f5318',
              isolate: '#b32841',
              restore: '#087e68',
              verify: '#087e68',
            }[step.kind]
            const inspect = () =>
              select(areas[idx] + ' · ' + step.label + ' · ' + step.reason)
            const route =
              step.kind === 'access' && step.option === 0
                ? alternate(routes[j])
                : path
            if (step.kind !== 'notify') {
              L.polyline(route, {
                color,
                weight: latest ? 7 : 4,
                opacity: latest ? 0.92 : 0.55,
                dashArray: ['access', 'supply'].includes(step.kind)
                  ? '10 8'
                  : null,
              })
                .addTo(layer)
                .on('click', inspect)
            }
            if (step.kind === 'isolate') {
              for (const f of [0.38, 0.68])
                badge(at(f), '×', color, layer, inspect)
            }
            if (latest) {
              const point =
                step.kind === 'notify'
                  ? at(0.15)
                  : route[Math.floor(route.length * 0.5)]
              badge(
                point,
                n + 1 + ' · ' + step.label,
                color,
                layer,
                inspect,
                Math.min(290, step.label.length * 7 + 42),
              )
            }
          }
        }
        if (hit) {
          badge(
            at(0.76),
            pressure + ' bar · ' + d.name,
            '#ac3649',
            groups.Pipelines,
            info,
            188,
          )
          badge(
            at(0.25),
            metrics['Open reports'] + ' reports',
            '#a93c50',
            groups.Complaints,
            () =>
              select(
                areas[idx] +
                  ' · ' +
                  metrics['Open reports'] +
                  ' synthetic reports',
              ),
            88,
          )
        }
      })
    }
    if (useGoogle) {
      const clear = drawGoogle(
        maps,
        googleHost.current,
        groups,
        hidden,
        bounds,
        cache,
        traffic,
      )
      return () => {
        clear()
        map.remove()
      }
    }
    for (const group of Object.values(groups))
      group.eachLayer((layer) => layer.bringToFront?.())
    for (const k of hidden) map.removeLayer(groups[k])
    function fit() {
      map.invalidateSize()
      if (bounds.isValid())
        map.fitBounds(bounds, {
          padding: [10, 10],
          maxZoom: 16,
          animate: false,
        })
      else map.setView([18.52, 73.85], 13)
    }
    fit()
    const resize = new ResizeObserver(fit)
    resize.observe(host.current)
    return () => {
      resize.disconnect()
      map.remove()
    }
  }, [key, hidden, maps, useGoogle, traffic, view])
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3 text-xs">
        {maps && (
          <>
            <button
              className="chip"
              aria-pressed={!offline}
              onClick={() => chooseOffline(false)}
            >
              Google Maps
            </button>
            <button
              className="chip"
              aria-pressed={offline}
              onClick={() => chooseOffline(true)}
            >
              Offline map
            </button>
            {useGoogle && (
              <label>
                <input
                  type="checkbox"
                  checked={traffic}
                  onChange={(e) => showTraffic(e.target.checked)}
                />{' '}
                Google traffic
              </label>
            )}
          </>
        )}
        {notice}{' '}
        {!live && <span>Pune · Simulated pipelines and facilities</span>}
      </div>
      {!live && (
        <div className="flex gap-2 mb-2 flex-wrap">
          {['City', 'Dams', 'Panshet Valley'].map((v) => (
            <button
              key={v}
              className="chip"
              aria-pressed={view === v}
              onClick={() => {
                focus(v)
                select('')
                if (v !== 'City') set(hidden.filter((h) => h !== 'Reservoir'))
              }}
            >
              {v}
            </button>
          ))}
        </div>
      )}
      {!live && view !== 'City' && (
        <div className="my-2 text-sm">
          Reference locations only. Live water levels and discharge are
          unavailable.{' '}
          <Link
            className="font-semibold underline text-teal-800"
            to="/gov/water?cycle="
          >
            View all dam reports
          </Link>
        </div>
      )}
      <div
        ref={googleHost}
        hidden={!useGoogle}
        className="relative z-0 h-[390px] md:h-[510px] rounded-xl"
        aria-label="Google infrastructure map"
      />
      <div
        hidden={!!useGoogle}
        ref={host}
        className="relative z-0 h-[350px] md:h-[420px] bg-[#fafbf9] rounded-xl"
        aria-label="Infrastructure map"
      />
      <div className="flex flex-wrap gap-1 my-3">
        {(live ? ['Pipelines'] : layers).map((k) => (
          <button
            className="chip"
            aria-pressed={!hidden.includes(k)}
            key={k}
            onClick={() =>
              set(
                hidden.includes(k)
                  ? hidden.filter((t) => t !== k)
                  : [...hidden, k],
              )
            }
          >
            {k}
          </button>
        ))}
      </div>
      {!live && (
        <p className="text-xs mb-1">
          Road geometry ©{' '}
          <a
            className="underline"
            href="https://www.openstreetmap.org/copyright"
          >
            OpenStreetMap contributors
          </a>{' '}
          · OSRM · Select a main for pressure and street names
        </p>
      )}
      <p className="text-xs text-slate-600">
        {info ||
          (live
            ? 'Select a measured segment'
            : 'P · Pump   /   T · Tank   /   Dashed road · Closed   /   Select any feature for details')}
      </p>
    </div>
  )
}
