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

// WGS-84 -> GCJ-02 坐标转换
const PI = Math.PI
const A = 6378245.0
const EE = 0.00669342162296594323

function outOfChina(lat: number, lng: number): boolean {
    return !(lng > 73.66 && lng < 135.05 && lat > 3.86 && lat < 53.55)
}

function transformLat(lng: number, lat: number): number {
    let ret = -100.0 + 2.0 * lng + 3.0 * lat + 0.2 * lat * lat + 0.1 * lng * lat + 0.2 * Math.sqrt(Math.abs(lng))
    ret += ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0) / 3.0
    ret += ((20.0 * Math.sin(lat * PI) + 40.0 * Math.sin((lat / 3.0) * PI)) * 2.0) / 3.0
    ret += ((160.0 * Math.sin((lat / 12.0) * PI) + 320.0 * Math.sin((lat * PI) / 30.0)) * 2.0) / 3.0
    return ret
}

function transformLng(lng: number, lat: number): number {
    let ret = 300.0 + lng + 2.0 * lat + 0.1 * lng * lng + 0.1 * lng * lat + 0.1 * Math.sqrt(Math.abs(lng))
    ret += ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0) / 3.0
    ret += ((20.0 * Math.sin(lng * PI) + 40.0 * Math.sin((lng / 3.0) * PI)) * 2.0) / 3.0
    ret += ((150.0 * Math.sin((lng / 12.0) * PI) + 300.0 * Math.sin((lng / 30.0) * PI)) * 2.0) / 3.0
    return ret
}

function wgs84ToGcj02(wgsLat: number, wgsLng: number): { latitude: number; longitude: number } {
    if (outOfChina(wgsLat, wgsLng)) {
        return { latitude: wgsLat, longitude: wgsLng }
    }
    let dLat = transformLat(wgsLng - 105.0, wgsLat - 35.0)
    let dLng = transformLng(wgsLng - 105.0, wgsLat - 35.0)
    const radLat = (wgsLat / 180.0) * PI
    let magic = Math.sin(radLat)
    magic = 1 - EE * magic * magic
    const sqrtMagic = Math.sqrt(magic)
    dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI)
    dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI)
    return { latitude: wgsLat + dLat, longitude: wgsLng + dLng }
}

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
    const gcj = wgs84ToGcj02(position.latitude, position.longitude)
    const latlng = L.latLng(gcj.latitude, gcj.longitude)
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
    L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
        subdomains: ['1', '2', '3', '4'],
        attribution: '&copy; 高德地图'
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
  background: #eaeef2;
  border: 1px solid #d0d7de;
  padding: 8px 10px;
  min-width: 0;
}

.stat-label {
  font-size: 12px;
  color: #57606a;
}

.stat-value {
  font-size: 15px;
  font-weight: 600;
  color: #1f2328;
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
  border: 1px dashed #d0d7de;
  background: #ffffff;
  text-align: center;
}

.map {
  flex: 1;
  min-height: 240px;
  width: 100%;
  border: 1px solid #d0d7de;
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
