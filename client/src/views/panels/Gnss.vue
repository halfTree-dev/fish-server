<template>
  <div class="gnss-panel">
    <div v-if="gnssData" class="data-strip">
      <div class="stat">
        <span class="stat-label">定位状态</span>
        <span class="stat-value">{{ gnssData.gps_status }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">纬度</span>
        <span class="stat-value">{{ gnssData.latitude }} {{ gnssData.latitude_dir }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">经度</span>
        <span class="stat-value">{{ gnssData.longitude }} {{ gnssData.longitude_dir }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">海拔高度</span>
        <span class="stat-value">{{ gnssData.altitude }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">卫星数量</span>
        <span class="stat-value">{{ gnssData.satellites }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">HDOP</span>
        <span class="stat-value">{{ gnssData.hdop }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">UTC 时间</span>
        <span class="stat-value mono">{{ gnssData.utc_time || '--' }}</span>
      </div>
    </div>
    <div v-else class="empty muted">暂无 GNSS 数据</div>

    <div ref="mapContainer" class="map"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAppStore } from '../../stores/app'
import type { ClientFunction } from '../../stores/app'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

defineProps<{ fn: ClientFunction }>()

const store = useAppStore()

const gnssData = computed(() => store.currentData?.gnss_data)

const mapContainer = ref<HTMLElement | null>(null)
let map: L.Map | null = null
let marker: L.Marker | null = null
let resizeObserver: ResizeObserver | null = null

const markerIcon = L.divIcon({
    html: '<div class="usv-marker"></div>',
    className: 'usv-marker-wrapper',
    iconSize: [16, 16],
    iconAnchor: [8, 8]
})

function parseCoordinate(raw: any, direction: string, isLatitude: boolean): number | null {
    const numeric = Number(raw)
    if (!Number.isFinite(numeric)) return null

    let decimal = numeric
    if (Math.abs(numeric) > 180) {
        const degreeDigits = isLatitude ? 2 : 3
        const rawString = String(numeric)
        const integerPartLength = rawString.includes('.')
            ? rawString.split('.')[0].length
            : rawString.length
        const degLen = Math.min(degreeDigits, integerPartLength - 2)
        const degrees = Number(rawString.slice(0, degLen))
        const minutes = Number(rawString.slice(degLen))
        if (!Number.isFinite(degrees) || !Number.isFinite(minutes)) return null
        decimal = degrees + minutes / 60
    }
    if (direction === 'S' || direction === 'W') {
        decimal = -Math.abs(decimal)
    }
    return decimal
}

const parsedPosition = computed(() => {
    const data = gnssData.value
    if (!data) return null
    const latitude = parseCoordinate(data.latitude, data.latitude_dir, true)
    const longitude = parseCoordinate(data.longitude, data.longitude_dir, false)
    if (latitude === null || longitude === null) return null
    return { latitude, longitude }
})

function updateMarker(position: { latitude: number; longitude: number }) {
    if (!map) return
    const latlng = L.latLng(position.latitude, position.longitude)
    if (!marker) {
        marker = L.marker(latlng, { icon: markerIcon }).addTo(map)
    } else {
        marker.setLatLng(latlng)
    }
    map.setView(latlng, Math.max(map.getZoom(), 14))
}

onMounted(() => {
    if (!mapContainer.value) return
    map = L.map(mapContainer.value).setView([31.2304, 121.4737], 12)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map)
    if (parsedPosition.value) {
        updateMarker(parsedPosition.value)
    }
    resizeObserver = new ResizeObserver(() => {
        map?.invalidateSize()
    })
    resizeObserver.observe(mapContainer.value)
})

watch(parsedPosition, (position) => {
    if (!position) return
    updateMarker(position)
})

onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    resizeObserver = null
    if (map) {
        map.remove()
        map = null
    }
    marker = null
})
</script>

<style scoped>
.gnss-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  min-height: 0;
}

.data-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: #21262d;
  border: 1px solid #30363d;
  padding: 8px 10px;
  min-width: 0;
}

.stat-label {
  font-size: 12px;
  color: #8b949e;
}

.stat-value {
  font-size: 15px;
  font-weight: 600;
  color: #f0f6fc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stat-value.mono {
  font-family: ui-monospace, Consolas, monospace;
  font-size: 13px;
}

.empty {
  padding: 16px;
  border: 1px dashed #30363d;
  background: #0d1117;
  text-align: center;
}

.map {
  flex: 1;
  min-height: 240px;
  width: 100%;
  border: 1px solid #30363d;
}

:deep(.usv-marker) {
  width: 12px;
  height: 12px;
  background: #2563eb;
  border: 2px solid #fff;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.35);
}

@media (max-width: 900px) {
  .data-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
