<template>
  <div class="sidebar">
    <h3>功能项</h3>
    <p class="muted hint">
      可同时选择最多 {{ MAX_PANELS }} 项；再次点击取消
    </p>
    <ul>
      <li
        v-for="item in items"
        :key="item.fn.function_name"
      >
        <button
          type="button"
          class="side-item"
          :class="{ active: isActive(item.fn.function_name) }"
          :disabled="!isActive(item.fn.function_name) && !store.canSelectMorePanels"
          :title="item.panel.description"
          @click="store.togglePanel(item.fn.function_name)"
        >
          <span class="side-icon">{{ item.panel.icon }}</span>
          <span class="side-text">{{ item.panel.title }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore, MAX_PANELS } from '../stores/app'
import { buildSideBarItems } from './panels/PanelRegistry'

const store = useAppStore()

const items = computed(() => {
    const ship = store.currentShip
    return buildSideBarItems(ship?.functions ?? [])
})

function isActive(functionName: string): boolean {
    return store.activePanels.includes(functionName)
}
</script>

<style scoped>
.sidebar {
  width: 100%;
  background: #f6f8fa;
  border: 1px solid #d0d7de;
  padding: 12px;
}

h3 {
  margin-bottom: 6px;
}

.hint {
  font-size: 12px;
  margin-bottom: 12px;
}

ul {
  list-style: none;
  padding: 0;
  margin: 0;
}

li {
  margin: 6px 0;
}

.side-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  text-align: left;
  padding: 8px 10px;
}

.side-item:hover:not(:disabled) {
  border-color: #0969da;
  background: #ddf4ff;
}

.side-item.active {
  font-weight: 600;
  color: #ffffff;
  background: #0969da;
  border-color: #0969da;
}

.side-item:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.side-icon {
  font-size: 16px;
  width: 20px;
  text-align: center;
}
</style>
