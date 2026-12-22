import L from 'leaflet'

let pending
export function loadGoogle(key) {
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps)
  if (!pending)
    pending = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      const fail = () => {
        clearTimeout(timer)
        script.remove()
        pending = null
        reject(new Error('Google Maps unavailable'))
      }
      const timer = setTimeout(fail, 15000)
      window.cascadeMapReady = () => {
        clearTimeout(timer)
        resolve(window.google.maps)
      }
      const params = new URLSearchParams({
        key,
        loading: 'async',
        callback: 'cascadeMapReady',
        v: 'weekly',
      })
      script.src = 'https://maps.googleapis.com/maps/api/js?' + params
      script.async = true
      script.onerror = fail
      document.head.append(script)
    })
  return pending
}

const point = ({ lat, lng }) => ({ lat, lng })

// Both renderers use the same WGS84 geometry and selection handlers.
export function drawGoogle(maps, host, groups, hidden, bounds, cache, traffic) {
  const overlays = []
  if (!cache.current) {
    cache.current = new maps.Map(host, {
      center: { lat: 18.518, lng: 73.854 },
      zoom: 13,
      isFractionalZoomEnabled: true,
      streetViewControl: false,
      gestureHandling: 'cooperative',
      mapTypeControl: true,
      clickableIcons: false,
    })
  }
  if (
    bounds.isValid() &&
    cache.current.cascadeExtent !== bounds.toBBoxString()
  ) {
    cache.current.cascadeExtent = bounds.toBBoxString()
    if (bounds.isValid())
      cache.current.fitBounds(
        {
          north: bounds.getNorth(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          west: bounds.getWest(),
        },
        28,
      )
  }
  const map = cache.current
  class Label extends maps.OverlayView {
    constructor(layer) {
      super()
      this.layer = layer
      this.el = layer.options.icon.options.html.cloneNode(true)
      Object.assign(this.el.style, {
        position: 'absolute',
        transform: 'translate(-50%,-50%)',
        cursor: 'pointer',
      })
      this.el.tabIndex = 0
      this.el.setAttribute('role', 'button')
      this.el.onclick = () => layer.fire('click')
      this.el.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') this.el.click()
      }
      maps.OverlayView.preventMapHitsFrom(this.el)
    }
    onAdd() {
      this.getPanes().overlayMouseTarget.appendChild(this.el)
    }
    draw() {
      const p = this.getProjection().fromLatLngToDivPixel(
        new maps.LatLng(point(this.layer.getLatLng())),
      )
      if (p) {
        this.el.style.left = p.x + 'px'
        this.el.style.top = p.y + 'px'
      }
    }
    onRemove() {
      this.el.remove()
    }
  }
  if (traffic) overlays.push(new maps.TrafficLayer())
  for (const [name, group] of Object.entries(groups)) {
    if (hidden.includes(name)) continue
    group.eachLayer((layer) => {
      if (layer instanceof L.Marker) {
        overlays.push(new Label(layer))
        return
      }
      const { color, weight, fillOpacity, dashArray } = layer.options
      const style = {
        strokeColor: color,
        strokeWeight: weight,
        fillColor: color,
        fillOpacity,
        zIndex:
          name === 'Zones'
            ? 1
            : name === 'Traffic'
              ? 6
              : color === '#fff'
                ? 2
                : 3,
        clickable: layer.options.interactive !== false,
      }
      let shape
      if (layer instanceof L.Circle)
        shape = new maps.Circle({
          ...style,
          center: point(layer.getLatLng()),
          radius: layer.getRadius(),
          clickable: false,
        })
      else if (layer instanceof L.Polygon)
        shape = new maps.Polygon({
          ...style,
          paths: layer.getLatLngs()[0].map(point),
        })
      else
        shape = new maps.Polyline({
          ...style,
          path: layer.getLatLngs().map(point),
          ...(name === 'Pipelines' && color !== '#fff'
            ? {
                icons: [
                  {
                    icon: {
                      path: 'M -2,-2 0,0 2,-2',
                      strokeColor: '#ffffff',
                      strokeOpacity: 1,
                      strokeWeight: 1.6,
                      scale: 1.6,
                    },
                    offset: '30px',
                    repeat: '85px',
                  },
                ],
              }
            : {}),
          ...(dashArray
            ? {
                strokeOpacity: 0,
                icons: [
                  {
                    icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3 },
                    repeat: '12px',
                  },
                ],
              }
            : {}),
        })
      shape.addListener('click', () => layer.fire('click'))
      overlays.push(shape)
    })
  }
  for (const overlay of overlays) overlay.setMap(map)
  return () => overlays.forEach((o) => o.setMap(null))
}
