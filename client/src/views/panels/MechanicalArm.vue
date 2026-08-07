<template>
  <div class="arm-panel">
    <h3>ROV 机械手控制</h3>

    <div class="control-card">
      <div class="control-group">
        <div class="group-title">舵机启停</div>
        <div class="action-bar">
          <button
            type="button"
            class="primary"
            :disabled="!store.isControlActive"
            @click="enableArm(true)"
          >
            启动机械手舵机
          </button>
          <button
            type="button"
            :disabled="!store.isControlActive"
            @click="enableArm(false)"
          >
            复位机械手舵机
          </button>
        </div>
      </div>

      <div class="control-group">
        <div class="group-title">机械手动作</div>
        <div class="action-bar">
          <button
            type="button"
            :disabled="!store.isControlActive"
            @click="armAction('stretch')"
          >
            抓取
          </button>
          <button
            type="button"
            :disabled="!store.isControlActive"
            @click="armAction('shrink')"
          >
            放开
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useAppStore } from '../../stores/app'
import type { ClientFunction } from '../../stores/app'
import { getSocketClient } from '../../service/socket'

defineProps<{ fn: ClientFunction }>()

const store = useAppStore()
const route = useRoute()

function enableArm(on: boolean) {
    if (!store.isControlActive) return
    getSocketClient()?.sendCommand(route.params.id as string, 'mechanical_arm_control', {
        mechanical_arm_enable: on
    })
}

function armAction(action: 'stretch' | 'shrink') {
    if (!store.isControlActive) return
    getSocketClient()?.sendCommand(route.params.id as string, 'mechanical_arm_control', {
        mechanical_arm_action: action
    })
}
</script>

<style scoped>
.arm-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

h3 {
  margin: 0;
  font-size: 16px;
  color: #1f2328;
}

.control-card {
  background: #f6f8fa;
  border: 1px solid #d0d7de;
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
  color: #24292f;
}

.action-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.action-bar .primary {
  border-color: #0969da;
  background: rgba(9, 105, 218, 0.1);
  color: #0969da;
}

.action-bar .primary:hover:not(:disabled) {
  background: rgba(9, 105, 218, 0.18);
}
</style>
