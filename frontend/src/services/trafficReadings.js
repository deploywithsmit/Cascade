import { apiClient } from './api'
import { loadGoogle } from './googleMap'

function delay(route) {
  const actual = route?.durationMillis
  const baseline = route?.staticDurationMillis
  if (!(actual > 0 && baseline > 0)) throw new Error('Missing duration')
  return Math.min(100, Math.max(0, Math.round(100 * (actual / baseline - 1))))
}

export async function trafficReadings(cluster) {
  const { browserKey } = await apiClient.get('/api/maps/config')
  if (!browserKey) throw new Error('Maps key missing')
  const maps = await loadGoogle(browserKey)
  const { Geocoder } = await maps.importLibrary('geocoding')
  const { Route } = await maps.importLibrary('routes')
  const sector = cluster.summary?.match(/\bsec(?:tor)?\s*[-.]?\s*(\d{1,3}[a-z]?)\b/i)?.[1]
  const address = [sector && 'Sector ' + sector, cluster.location, 'Maharashtra, India']
    .filter(Boolean).join(', ')
  const place = cluster.pin
    ? { formatted_address: cluster.location, types: [], geometry: { location: { toJSON: () => cluster.pin } } }
    : (await new Geocoder().geocode({ address })).results[0]
  if (!place || place.partial_match || place.types.some(t => ['country', 'administrative_area_level_1'].includes(t))) {
    throw new Error('Uncertain location')
  }
  const center = place.geometry.location.toJSON()
  const request = {
    origin: { ...center, lng: center.lng - 0.008 },
    destination: { ...center, lng: center.lng + 0.008 },
    intermediates: [{ location: center, via: true }],
    travelMode: 'DRIVING',
    routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
    fields: ['durationMillis', 'staticDurationMillis', 'distanceMeters'],
  }
  // 02:00 IST is 20:30 UTC on the preceding calendar day.
  const offPeak = new Date()
  offPeak.setUTCHours(20, 30, 0, 0)
  if (offPeak.getTime() <= Date.now() + 60000) offPeak.setUTCDate(offPeak.getUTCDate() + 1)
  const now = (await Route.computeRoutes(request)).routes[0]
  if (!now || now.distanceMeters > 5000) throw new Error('No local route')
  const later = (await Route.computeRoutes({ ...request, departureTime: offPeak })).routes[0]
  if (!later || later.distanceMeters > 5000) throw new Error('No local route')
  return { current: delay(now), offpeak: delay(later), area: place.formatted_address }
}
