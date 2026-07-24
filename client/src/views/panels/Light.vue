<template>
  <div class="light-panel">
    <h3>ROV 灯光控制</h3>

    <div class="control-card">
      <div class="control-group">
        <div class="group-title">灯光启停</div>
        <div class="action-bar">
          <button
            type="button"
            class="primary"
            :disabled="!store.isControlActive"
            @click="enableLight(true)"
          >
            启动灯光
          </button>
          <button
            type="button"
            :disabled="!store.isControlActive"
            @click="enableLight(false)"
          >
            关停灯光
          </button>
        </div>
      </div>

      <div class="control-group">
        <div class="group-title">灯光强度</div>
        <div class="slider-grid">
          <div class="slider-cell">
            <label>灯光 1<span class="num">{{ light1Percent }}%</span></label>
            <input
              v-model.number="light1Percent"
              type="range"
              min="0"
              max="100"
              step="1"
              :disabled="!store.isControlActive"
            />
          </div>
          <div class="slider-cell">
            <label>灯光 2<span class="num">{{ light2Percent }}%</span></label>
            <input
              v-model.number="light2Percent"
              type="range"
              min="0"
              max="100"
              step="1"
              :disabled="!store.isControlActive"
            />
          </div>
        </div>
        <div class="action-bar">
          <button
            type="button"
            class="primary"
            :disabled="!store.isControlActive"
            @click="sendIntensity"
          >
            发送灯光强度
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '../../stores/app'
import type { ClientFunction } from '../../stores/app'
import { getSocketClient } from '../../service/socket'

defineProps<{ fn: ClientFunction }>()

const store = useAppStore()
const route = useRoute()

const light1Percent = ref(0)
const light2Percent = ref(0)

function enableLight(on: boolean) {
    if (!store.isControlActive) return
    getSocketClient()?.sendCommand(route.params.id as string, 'light_control', {
        light_enable: on
    })
}

function sendIntensity() {
    if (!store.isControlActive) return
    getSocketClient()?.sendCommand(route.params.id as string, 'light_control', {
        light1_intensity: light1Percent.value / 100,
        light2_intensity: light2Percent.value / 100
    })
}
</script>

<style scoped>
.light-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

h3 {
  margin: 0;
  font-size: 16px;
  color: #f0f6fc;
}

.control-card {
  background: #161b22;
  border: 1px solid #30363d;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.group-title {
  font-size: 13px;
  font-weight: 600;
  color: #c9d1d9;
}

.slider-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.slider-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.slider-cell label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  color: #c9d1d9;
}

.slider-cell .num {
  font-family: ui-monospace, Consolas, monospace;
  color: #79c0ff;
  font-weight: 600;
}

.slider-cell input[type='range'] {
  width: 100%;
  height: 22px;
  border: none;
  background: transparent;
  cursor: pointer;
}

.slider-cell input[type='range']:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.slider-cell input[type='range']::-webkit-slider-runnable-track {
  height: 6px;
  background: #30363d;
  border-radius: 3px;
}

.slider-cell input[type='range']::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  margin-top: -5px;
  border-radius: 50%;
  background: #1f6feb;
  border: 2px solid #0d1117;
}

.slider-cell input[type='range']::-moz-range-track {
  height: 6px;
  background: #30363d;
  border-radius: 3px;
}

.slider-cell input[type='range']::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #1f6feb;
  border: 2px solid #0d1117;
}

.action-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.action-bar .primary {
  border-color: #1f6feb;
  background: rgba(31, 111, 235, 0.2);
  color: #79c0ff;
}

.action-bar .primary:hover:not(:disabled) {
  background: rgba(31, 111, 235, 0.32);
}

@media (max-width: 900px) {
  .slider-grid {
    grid-template-columns: 1fr;
  }
}
</style>
