<template>
  <div>
    <section>
      <h3>未识别功能组：<code>{{ fn.function_name }}</code></h3>
      <p class="muted">
        该功能未在前端面板注册表中登记，下方展示该工控机上报的原始状态 JSON。
      </p>
      <div class="meta-grid">
        <div class="data-item">附加字段：<code>{{ metaKeys }}</code></div>
        <div class="data-item">最后状态时间：{{ timeText }}</div>
      </div>
    </section>

    <section>
      <h4>原始状态</h4>
      <pre class="raw-pre">{{ rawText }}</pre>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '../../stores/app'
import type { ClientFunction } from '../../stores/app'

const props = defineProps<{ fn: ClientFunction }>()

const store = useAppStore()

const metaKeys = computed(() => {
    const keys = Object.keys(props.fn ?? {}).filter((k) => k !== 'function_name')
    return keys.length ? keys.join(', ') : '(无)'
})

const timeText = computed(() => {
    const t = store.currentDataTime
    return t ? new Date(t).toLocaleString() : '--'
})

const rawText = computed(() => {
    return JSON.stringify(store.currentData ?? {}, null, 2)
})
</script>

<style scoped>
.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 8px;
}

.data-item {
  background: #eaeef2;
  border: 1px solid #d0d7de;
  padding: 8px 10px;
}

.raw-pre {
  padding: 10px;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 13px;
  overflow: auto;
  max-height: 320px;
}

@media (max-width: 900px) {
  .meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
