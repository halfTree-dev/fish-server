<template>
  <div>
    <h3>趋势图</h3>
    <div class="chart-grid">
      <LineTrendChart title="电机1 转速-时间" y-axis-name="转速" :series="motor1Series" />
      <LineTrendChart title="电机2 转速-时间" y-axis-name="转速" :series="motor2Series" />
    </div>

    <div class="actions-row">
      <button type="button" @click="exportAll">导出所有数据 CSV</button>
      <button type="button" @click="store.clearTimeSeriesCache(shipId)">清空本地缓存</button>
    </div>
    <p class="muted hint">
      注：仅会导出当前浏览器会话内的滚动趋势缓存，若刷新页面，本页面的数据不会保留。
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import LineTrendChart from '../../components/LineTrendChart.vue'
import { useAppStore } from '../../stores/app'
import type { ClientFunction, ShipTimeSeriesCache, TrendPoint } from '../../stores/app'

defineProps<{ fn: ClientFunction }>()

const store = useAppStore()
const route = useRoute()
const shipId = computed(() => route.params.id as string)

const motor1Series = computed(() => {
    const cache = store.timeSeriesByShip[shipId.value]
    return [
        { name: '设定转速', points: cache?.motor.motor1Set ?? [] },
    ]
})

const motor2Series = computed(() => {
    const cache = store.timeSeriesByShip[shipId.value]
    return [
        { name: '设定转速', points: cache?.motor.motor2Set ?? [] },
    ]
})

function toCsvValue(value: string | number) {
    const stringValue = String(value)
    if (/[",\n]/.test(stringValue)) {
        return `"${stringValue.replace(/"/g, '""')}"`
    }
    return stringValue
}

interface FlatRow {
    metric: string
    timestamp: number
    value: number
}

function buildCsvRows(cache: ShipTimeSeriesCache): FlatRow[] {
    const rows: FlatRow[] = []
    const appendRows = (metric: string, points: TrendPoint[]) => {
        for (const point of points) {
            rows.push({ metric, timestamp: point.timestamp, value: point.value })
        }
    }
    appendRows('motor.motor1Set', cache.motor.motor1Set)
    appendRows('motor.motor2Set', cache.motor.motor2Set)
    rows.sort((a, b) => a.timestamp - b.timestamp)
    return rows
}

function exportAll() {
    const currentUsvId = shipId.value
    const cache = store.timeSeriesByShip[currentUsvId]
    if (!cache) {
        alert('当前无人船暂无可导出的趋势数据')
        return
    }
    const rows = buildCsvRows(cache)
    if (rows.length === 0) {
        alert('当前无人船暂无可导出的趋势数据')
        return
    }

    const header = ['usv_id', 'metric', 'timestamp', 'iso_time', 'value']
    const lines = [header.join(',')]

    for (const row of rows) {
        lines.push(
            [
                toCsvValue(currentUsvId),
                toCsvValue(row.metric),
                toCsvValue(row.timestamp),
                toCsvValue(new Date(row.timestamp).toLocaleTimeString()),
                toCsvValue(row.value)
            ].join(',')
        )
    }

    const csvContent = `\uFEFF${lines.join('\n')}`
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const now = new Date().toISOString().replace(/[.:]/g, '-')
    link.href = url
    link.download = `usv_${currentUsvId}_timeseries_${now}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
}
</script>

<style scoped>
.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.actions-row {
  display: flex;
  gap: 10px;
  margin-top: 12px;
}

.hint {
  margin-top: 8px;
  font-size: 12px;
}

@media (max-width: 1100px) {
  .chart-grid {
    grid-template-columns: 1fr;
  }
}
</style>
