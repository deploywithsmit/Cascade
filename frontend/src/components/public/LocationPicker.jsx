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
      controller.current = { geocoder: new Geocoder(), go: pos => {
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
    setup().catch(alternative)
    return () => {
      active = false
      clearTimeout(timer)
      if (fallback) map.remove()
      controller.current = null
      window.gm_authFailure = oldFailure
    }
  }, [initial])

  async function search() {
    const id = ++searchId.current
    setMessage('Searching…')
    try {
      const {results} = await controller.current.geocoder.geocode({
        address: query.trim(), componentRestrictions: {country:'IN'}
      })
      if (id !== searchId.current) return
      setMatches(results.slice(0,4))
      setMessage(results.length ? '' : 'No matches. Try a nearby landmark.')
    } catch {
      if (id === searchId.current) setMessage('Address search unavailable. Move the map or use GPS.')
    }
  }
  function locate() {
    const fail = () => setMessage('Location unavailable. Allow location access or move the map.')
    if (!navigator.geolocation) return fail()
    setMessage('Finding your location…')
    navigator.geolocation.getCurrentPosition(({coords}) => {
      controller.current?.go({lat:coords.latitude,lng:coords.longitude})
    }, fail, {enableHighAccuracy:true, timeout:10000})
  }
  return <Modal open onOpenChange={v => !v && close()} title="Choose issue location"
    description="Tap a road or drag the map under the pin. Only confirm the incident site."
    className="p-4 gap-3">
    {mode === 'Google Maps' && <div>
      <div className="flex gap-2">
        <Input aria-label="Search places" placeholder="Search street, area or landmark" value={query}
          onChange={e => {searchId.current++;setQuery(e.target.value);setMatches([])}}
          onKeyDown={e => {if(e.key==='Enter'){e.preventDefault();if(query.trim())search()}}}/>
        <button type="button" aria-label="Search map" className="px-3 bg-teal-800 text-white rounded-lg" disabled={!query.trim()} onClick={search}><Search size={18}/></button>
      </div>
      {matches.map(r => <button key={r.place_id} type="button" className="block text-left text-sm p-2 hover:bg-teal-50"
        onClick={() => {setMatches([]);setQuery(r.formatted_address);controller.current.go(r.geometry.location.toJSON());revision.current++;setLabel(r.formatted_address.slice(0,120))}}>{r.formatted_address}</button>)}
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
