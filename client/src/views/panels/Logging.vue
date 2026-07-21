<template>
  <div>
    <div class="log-toolbar">
      <select v-model="logLevel" aria-label="日志等级">
        <option value="DEBUG">DEBUG</option>
        <option value="INFO">INFO</option>
        <option value="WARN">WARN</option>
        <option value="ERROR">ERROR</option>
      </select>
      <button type="button" @click="store.clearLog">清空日志</button>
      <button type="button" @click="exportLogs">导出日志</button>
    </div>

    <p class="muted hint">
      注：新后端尚未定义客户端日志推送事件；当前仅展示浏览器会话内缓冲的内容。
    </p>

    <textarea
      class="log-textarea"
      :value="store.logContent"
      readonly
      placeholder="暂无日志"
    ></textarea>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useAppStore } from '../../stores/app'
import type { ClientFunction } from '../../stores/app'

defineProps<{ fn: ClientFunction }>()

const store = useAppStore()
const logLevel = ref('INFO')

function exportLogs() {
    const content = store.logContent?.trim()
    if (!content) {
        alert('暂无可导出的日志内容')
        return
    }
    const now = new Date().toISOString().replace(/[.:]/g, '-')
    const filename = `usv_logs_${logLevel.value.toLowerCase()}_${now}.log`
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
}
</script>

<style scoped>
.log-toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.hint {
  font-size: 12px;
  margin-bottom: 8px;
}

.log-textarea {
  width: 100%;
  min-height: 360px;
  padding: 10px;
  box-sizing: border-box;
  resize: vertical;
  font-family: Consolas, 'Courier New', monospace;
  line-height: 1.5;
}
</style>
