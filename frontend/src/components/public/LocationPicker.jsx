import { useEffect, useRef, useState } from 'react'
import { LocateFixed, MapPin, Search } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Modal } from '@/components/common/Modal'
import { Input } from '@/components/ui/FormControls'
import { apiClient } from '@/services/api'
import { loadGoogle } from '@/services/googleMap'

const pune = { lat: 18.5204, lng: 73.8567 }
export function LocationPicker({ initial, address, close, confirm }) {
  const host = useRef(null)
  const controller = useRef(null)
  const [mode, setMode] = useState('Loading map…')
  const [query, setQuery] = useState(address)
  const [matches, setMatches] = useState([])
  const [message, setMessage] = useState('')
  const [point, setPoint] = useState(initial)
  const [label, setLabel] = useState(address)
  const searchId = useRef(0)
  const timerRef = useRef()
  const [highlight, setHighlight] = useState(-1)
  const revision = useRef(0)

  useEffect(() => {
    let active = true, map, timer, fallback = false
    const oldFailure = window.gm_authFailure
    const start = initial || pune
    function moved(pos) {
      if (!active) return
      const id = ++revision.current
      clearTimeout(timer)
      setPoint(pos)
      setLabel('')
      setMessage('')
      if (!controller.current?.geocoder) return
      timer = setTimeout(async () => {
        if (id !== revision.current) return
        try {
          const { results } = await controller.current.geocoder.geocode({ location: pos })
          if (active && id === revision.current) setLabel(results[0].formatted_address.slice(0, 120))
        } catch {
          if (active && id === revision.current) setMessage('Enter the street or landmark below.')
        }
      }, 600)
    }
    function alternative() {
      if (!active || fallback) return
      fallback = true
      host.current.replaceChildren()
      map = L.map(host.current).setView(start, initial ? 17 : 13)
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map)
      controller.current = { go: pos => map.setView(pos, 17, { animate: false }) }
      map.on('click', e => controller.current.go(e.latlng))
      map.on('moveend', () => {
        const {lat,lng} = map.getCenter().wrap()
        moved({lat,lng})
      })
      setMode('Google Maps unavailable. Use the fallback map or GPS.')
    }
    window.gm_authFailure = alternative
    async function setup() {
      const { browserKey } = await apiClient.get('/api/maps/config')
      if (!browserKey) return alternative()
      const sdk = await loadGoogle(browserKey)
      const { Geocoder } = await sdk.importLibrary('geocoding')
      if (!active || fallback) return
      const canvas = document.createElement('div')
      canvas.style.height = '100%'
      host.current.append(canvas)
      const googleMap = new sdk.Map(canvas, { center: start, zoom: initial ? 17 : 13,
        gestureHandling: 'greedy', disableDefaultUI: true, zoomControl: true, clickableIcons: false })
      controller.current = { sdk, geocoder: new Geocoder(), go: pos => {
        googleMap.setCenter(pos)
        googleMap.setZoom(17)
        moved(pos)
      }}
      googleMap.addListener('click', e => controller.current.go(e.latLng.toJSON()))
      googleMap.addListener('center_changed', () => {
        if (active && !fallback) moved(googleMap.getCenter().toJSON())
      })
      setMode('Google Maps')
    }
    function cancelSearchOnUnmount() {
      clearTimeout(timerRef.current)
      searchId.current++
    }
    setup().catch(alternative)
    return () => {
      cancelSearchOnUnmount()
      active = false
      clearTimeout(timer)
      if (fallback) map.remove()
      controller.current = null
      window.gm_authFailure = oldFailure
    }
  }, [initial])

  function cancelSearch() {
    clearTimeout(timerRef.current)
    searchId.current++
    setMatches([])
    setHighlight(-1)
    setMessage('')
  }
  function edit(value) {
    cancelSearch()
    revision.current++
    setPoint(null)
    setLabel('')
    setQuery(value)
    if (value.trim().length >= 3)
      timerRef.current = setTimeout(() => search(value.trim()), 400)
  }
  async function search(input) {
    cancelSearch()
    const id = searchId.current
    const map = controller.current
    if (!map?.geocoder || !input) return
    setMessage('Searching…')
    try {
      let rows = []
      if (!map.noPlaces) {
        try {
          const { AutocompleteSuggestion } = await map.sdk.importLibrary('places')
          if (id !== searchId.current) return
          const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input, includedRegionCodes: ['in'],
          })
          rows = suggestions.map(s => s.placePrediction).filter(Boolean).map(p => ({
            prediction: p, place_id: p.placeId, formatted_address: p.text.toString(),
          }))
        } catch {
          map.noPlaces = true
        }
      }
      if (id !== searchId.current) return
      if (!rows.length) {
        const { results } = await map.geocoder.geocode({
          address: input, componentRestrictions: {country:'IN'}
        })
        rows = results
      }
      if (id !== searchId.current) return
      setMatches(rows.slice(0,5))
      setMessage(rows.length ? 'Select a place to move the pin.' : 'No matches. Try a nearby landmark.')
    } catch (err) {
      if (id === searchId.current) setMessage(String(err).includes('ZERO_RESULTS')
        ? 'No matches. Try a nearby landmark.' : 'Address search unavailable. Move the map or use GPS.')
    }
  }
  async function choose(row) {
    cancelSearch()
    const id = searchId.current
    const map = controller.current
    setMessage('Finding place…')
    try {
      let location = row.geometry?.location
      if (row.prediction) {
        const place = row.prediction.toPlace()
        try {
          await place.fetchFields({fields: ['location']})
          location = place.location
        } catch {
          if (id !== searchId.current) return
          location = (await map.geocoder.geocode({placeId:row.place_id})).results[0].geometry.location
        }
      }
      if (id !== searchId.current) return
      map.go(location.toJSON())
      revision.current++
      setQuery(row.formatted_address)
      setLabel(row.formatted_address.slice(0,120))
    } catch {
      if (id === searchId.current) setMessage('Could not locate this place. Try another result.')
    }
  }
  function navigate(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      if (matches[highlight]) choose(matches[highlight])
      else search(query.trim())
    } else if (matches.length && ['ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault()
      const next = e.key === 'ArrowDown' ? (highlight+1)%matches.length :
        highlight <= 0 ? matches.length-1 : highlight-1
      setHighlight(next)
      document.getElementById('location-'+next)?.scrollIntoView({block:'nearest'})
    }
  }
  function locate() {
    cancelSearch()
    const fail = () => setMessage('Location unavailable. Allow location access or move the map.')
    if (!navigator.geolocation) return fail()
    cancelSearch()
    const id = searchId.current
    setMessage('Finding your location…')
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (id !== searchId.current) return
      controller.current?.go({lat:coords.latitude,lng:coords.longitude})
    }, () => { if (id === searchId.current) fail() }, {enableHighAccuracy:true, timeout:10000})
  }
  return <Modal open onOpenChange={v => !v && close()} title="Choose issue location"
    description="Tap a road or drag the map under the pin. Only confirm the incident site."
    className="p-4 gap-3">
    {mode === 'Google Maps' && <div className="relative z-10" onBlur={e => {if (!e.currentTarget.contains(e.relatedTarget)) cancelSearch()}}>
      <div className="flex gap-2">
        <Input aria-label="Search places" placeholder="Search street, area or landmark" value={query}
          role="combobox" autoComplete="off" aria-autocomplete="list"
          aria-controls="location-results" aria-expanded={!!matches.length}
          aria-activedescendant={highlight >= 0 ? 'location-'+highlight : undefined}
          onChange={e => edit(e.target.value)} onKeyDown={navigate}/>
        <button type="button" aria-label="Search map" className="px-3 bg-teal-800 text-white rounded-lg" disabled={!query.trim()} onClick={() => search(query.trim())}><Search size={18}/></button>
      </div>
      <div id="location-results" role="listbox" aria-label="Suggested locations" hidden={!matches.length}
        className="absolute left-0 right-0 top-full mt-1 max-h-[32vh] overflow-auto rounded-xl border border-slate-200 bg-white shadow-lg">
        {matches.map((r,i) => {
          const [name,...rest] = r.formatted_address.split(', ')
          return <button key={r.place_id} id={'location-'+i} type="button" role="option"
            aria-selected={highlight===i} tabIndex={-1}
            className="flex w-full items-center gap-3 border-b border-slate-100 p-3 text-left text-sm hover:bg-teal-50 aria-selected:bg-teal-50"
            onMouseDown={e=>e.preventDefault()} onClick={()=>choose(r)}>
            <MapPin size={17} className="shrink-0 text-teal-700"/>
            <span><b>{name}</b><span className="block text-xs text-slate-600">{rest.join(', ')}</span></span>
          </button>
        })}
      </div>
    </div>}
    <button type="button" disabled={mode === 'Loading map…'} onClick={locate} className="flex gap-2 items-center text-sm text-teal-800 font-semibold"><LocateFixed size={18}/>Use my current location</button>
    <div className="relative isolate overflow-hidden rounded-xl">
      <div ref={host} className="h-[33vh] min-h-48 max-h-80 bg-slate-100"/>
      <MapPin className="absolute bottom-1/2 left-1/2 -translate-x-1/2 z-[1000] pointer-events-none drop-shadow-md text-white fill-teal-800" size={39}/>
    </div>
    <p role="status" className="text-xs text-slate-600">{message || mode} {point && point.lat.toFixed(5)+', '+point.lng.toFixed(5)}</p>
    <Input aria-label="Issue address" placeholder="Enter street or landmark and locality" maxLength={120} value={label}
      onChange={e => {revision.current++;setLabel(e.target.value)}}/>
    <button type="button" disabled={!point || label.trim().length<5} className="bg-teal-800 text-white font-semibold py-3 rounded-xl disabled:opacity-50" onClick={() => confirm(point,label.trim())}>Confirm location</button>
  </Modal>
}
