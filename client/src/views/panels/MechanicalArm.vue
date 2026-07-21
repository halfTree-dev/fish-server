<template>
  <div>
    <section>
      <h3>ROV 机械手控制</h3>
      <p class="muted">
        位于 ROV 上的机械手。命令协议尚未定义，本面板暂为结构化占位，
        待协议明确后替换为实际控制 UI。
      </p>
      <div class="meta-grid">
        <div class="data-item">功能组：<code>{{ fn.function_name }}</code></div>
        <div class="data-item">附加字段：<code>{{ metaKeys }}</code></div>
      </div>
    </section>

    <section>
      <h4>机械手状态（原始）</h4>
      <pre class="raw-pre">{{ armStateText }}</pre>
    </section>

    <section>
      <div class="placeholder-actions">
        <button type="button" disabled>（待协议定义）激活</button>
        <button type="button" disabled>（待协议定义）复位</button>
      </div>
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

const armStateText = computed(() => {
    const data = store.currentData?.mechanical_arm_data
    return JSON.stringify(data ?? {}, null, 2)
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
  background: #21262d;
  border: 1px solid #30363d;
  padding: 8px 10px;
}

.raw-pre {
  padding: 10px;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 13px;
  overflow: auto;
  max-height: 240px;
}

.placeholder-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

@media (max-width: 900px) {
  .meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
