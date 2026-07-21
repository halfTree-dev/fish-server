<template>
  <div class="split-grid" :class="layoutClass">
    <div
      v-for="functionName in store.activePanels"
      :key="functionName"
      class="grid-cell"
    >
      <div class="cell-header">
        <span class="cell-icon">{{ panelOf(functionName).icon }}</span>
        <span class="cell-title">{{ panelOf(functionName).title }}</span>
        <button
          type="button"
          class="cell-close"
          title="关闭面板"
          @click="store.togglePanel(functionName)"
        >
          ×
        </button>
      </div>
      <div class="cell-body">
        <component
          :is="panelOf(functionName).component"
          :fn="fnOf(functionName)"
        />
      </div>
    </div>

    <div v-if="store.activePanels.length === 0" class="empty-content">
      请在左侧选择功能项
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '../stores/app'
import { resolvePanel } from './panels/PanelRegistry'

const store = useAppStore()

const layoutClass = computed(() => {
    const n = store.activePanels.length
    if (n <= 1) return 'layout-1'
    if (n === 2) return 'layout-2'
    if (n === 3) return 'layout-3'
    return 'layout-4'
})

function panelOf(functionName: string) {
    return resolvePanel(functionName)
}

function fnOf(functionName: string) {
    const ship = store.currentShip
    return (
        ship?.functions.find((f) => f.function_name === functionName) ?? {
            function_name: functionName
        }
    )
}
</script>

<style scoped>
.split-grid {
  width: 100%;
  height: 100%;
  min-height: 0;
  display: grid;
  gap: 12px;
}

.layout-1 {
  grid-template-columns: 1fr;
  grid-template-rows: 1fr;
}

.layout-2 {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr;
}

.layout-3 {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
}

.layout-3 .grid-cell:nth-child(3) {
  grid-column: 1 / -1;
}

.layout-4 {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
}

.grid-cell {
  background: #0d1117;
  border: 1px solid #30363d;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}

.cell-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  background: #161b22;
  border-bottom: 1px solid #30363d;
}

.cell-icon {
  font-size: 14px;
}

.cell-title {
  flex: 1;
  font-size: 14px;
  font-weight: 600;
  color: #f0f6fc;
}

.cell-close {
  background: transparent;
  border: 1px solid transparent;
  color: #8b949e;
  font-size: 18px;
  line-height: 1;
  padding: 2px 8px;
}

.cell-close:hover {
  background: #30363d;
  color: #f0f6fc;
}

.cell-body {
  flex: 1;
  padding: 12px;
  overflow: auto;
}

.empty-content {
  grid-column: 1 / -1;
  text-align: center;
  color: #8b949e;
  padding: 80px 16px;
  border: 1px dashed #30363d;
  background: #0d1117;
}

@media (max-width: 1100px) {
  .layout-2,
  .layout-3,
  .layout-4 {
    grid-template-columns: 1fr;
    grid-template-rows: none;
    grid-auto-rows: 1fr;
  }
}
</style>
