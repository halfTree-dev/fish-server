<template>
  <div class="trend-chart">
    <h4>{{ title }}</h4>
    <VChart :option="chartOption" autoresize class="chart" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import VChart from 'vue-echarts'

use([CanvasRenderer, LineChart, GridComponent, LegendComponent, TooltipComponent])

export interface TrendSeries {
    name: string
    points: Array<{ timestamp: number; value: number }>
}

const props = withDefaults(defineProps<{
    title: string
    series: TrendSeries[]
    yAxisName?: string
}>(), {
    yAxisName: '值'
})

const chartOption = computed(() => {
    return {
        tooltip: {
            trigger: 'axis',
            valueFormatter: (value: number) => Number.isFinite(value) ? `${value}` : '-'
        },
        legend: {
            top: 0
        },
        grid: {
            left: 50,
            right: 20,
            top: 40,
            bottom: 35
        },
        xAxis: {
            type: 'time',
            name: '时间'
        },
        yAxis: {
            type: 'value',
            name: props.yAxisName
        },
        series: props.series.map((item) => ({
            name: item.name,
            type: 'line',
            showSymbol: false,
            data: item.points.map((point) => [point.timestamp, point.value])
        }))
    }
})
</script>

<style scoped>
.trend-chart {
  margin-top: 12px;
}

.chart {
  width: 100%;
  height: 280px;
}
</style>
