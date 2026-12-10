import { useRef, useState, type PointerEvent } from 'react'

const TILE = 256
const MIN_ZOOM = 5
const MAX_ZOOM = 19
// Trung tâm Hà Nội: điểm bắt đầu khi cụm sân chưa có tọa độ.
const DEFAULT_CENTER = { latitude: 21.0285, longitude: 105.8542 }

type Point = { latitude: number; longitude: number }

function project(point: Point, zoom: number) {
  const scale = TILE * 2 ** zoom
  const sin = Math.sin((point.latitude * Math.PI) / 180)
  return {
    x: ((point.longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  }
}

function unproject(x: number, y: number, zoom: number): Point {
  const scale = TILE * 2 ** zoom
  const longitude = (x / scale) * 360 - 180
  const n = Math.PI - (2 * Math.PI * y) / scale
  const latitude = (180 / Math.PI) * Math.atan(Math.sinh(n))
  return { latitude: Number(latitude.toFixed(7)), longitude: Number(longitude.toFixed(7)) }
}

/**
 * Bản đồ OpenStreetMap nhỏ để chủ sân tự đặt ghim đúng cổng sân:
 * kéo để di chuyển, bấm để đặt ghim. Không cần thư viện bản đồ.
 */
export function MapPicker({
  value,
  onChange,
  disabled,
}: {
  value?: Point
  onChange: (point: Point) => void
  disabled?: boolean
}) {
  const [zoom, setZoom] = useState(value ? 17 : 12)
  const [center, setCenter] = useState<Point>(value ?? DEFAULT_CENTER)
  const [followed, setFollowed] = useState(value)
  const drag = useRef<{ x: number; y: number; moved: boolean; start: { x: number; y: number } } | null>(null)

  // Khi tọa độ đổi từ bên ngoài (GPS, tìm địa chỉ, link Google Maps) thì đưa bản đồ về ghim mới.
  if (value && (value.latitude !== followed?.latitude || value.longitude !== followed?.longitude)) {
    setFollowed(value)
    setCenter(value)
    setZoom((current) => Math.max(current, 17))
  }

  const c = project(center, zoom)
  const max = 2 ** zoom
  const tiles: { key: string; src: string; left: number; top: number }[] = []
  for (let tx = Math.floor((c.x - 640) / TILE); tx <= Math.floor((c.x + 640) / TILE); tx += 1) {
    for (let ty = Math.floor((c.y - 256) / TILE); ty <= Math.floor((c.y + 256) / TILE); ty += 1) {
      if (ty < 0 || ty >= max) continue
      const wrapped = ((tx % max) + max) % max
      tiles.push({
        key: `${zoom}/${tx}/${ty}`,
        src: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png`,
        left: tx * TILE - c.x,
        top: ty * TILE - c.y,
      })
    }
  }
  const marker = value ? project(value, zoom) : null

  const offsetFromCenter = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 }
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, moved: false, start: c }
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current
    if (!state) return
    const dx = event.clientX - state.x
    const dy = event.clientY - state.y
    if (!state.moved && Math.hypot(dx, dy) < 5) return
    state.moved = true
    setCenter(unproject(state.start.x - dx, state.start.y - dy, zoom))
  }
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current
    drag.current = null
    if (!state || state.moved || disabled) return
    const offset = offsetFromCenter(event)
    onChange(unproject(c.x + offset.x, c.y + offset.y, zoom))
  }

  const changeZoom = (delta: number) => setZoom((current) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current + delta)))

  return (
    <div className="owner-map-picker">
      <div
        className={`owner-map-picker__canvas${disabled ? ' is-disabled' : ''}`}
        role="application"
        aria-label="Bản đồ chọn vị trí cụm sân. Kéo để di chuyển, bấm để đặt ghim."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null }}
      >
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={tile.src}
            alt=""
            draggable={false}
            className="owner-map-picker__tile"
            style={{ left: `calc(50% + ${tile.left}px)`, top: `calc(50% + ${tile.top}px)` }}
          />
        ))}
        {marker && (
          <span
            className="owner-map-picker__pin"
            style={{ left: `calc(50% + ${marker.x - c.x}px)`, top: `calc(50% + ${marker.y - c.y}px)` }}
            aria-hidden="true"
          />
        )}
        <div className="owner-map-picker__zoom" onPointerDown={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()}>
          <button type="button" aria-label="Phóng to" onClick={() => changeZoom(1)} disabled={zoom >= MAX_ZOOM}>+</button>
          <button type="button" aria-label="Thu nhỏ" onClick={() => changeZoom(-1)} disabled={zoom <= MIN_ZOOM}>−</button>
        </div>
        <a
          className="owner-map-picker__credit"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          onPointerDown={(event) => event.stopPropagation()}
          onPointerUp={(event) => event.stopPropagation()}
        >
          © OpenStreetMap
        </a>
      </div>
      <small className="owner-muted">
        {value ? 'Kéo bản đồ để di chuyển, bấm đúng cổng sân để chỉnh ghim.' : 'Chưa có vị trí: kéo bản đồ tới khu vực sân rồi bấm để đặt ghim.'}
      </small>
    </div>
  )
}
