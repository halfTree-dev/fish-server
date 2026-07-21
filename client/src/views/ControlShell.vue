<template>
  <div class="control-page">
    <header class="control-header">
      <div class="header-info">
        <button class="back-btn" type="button" @click="$router.push('/')">
          返回无人船列表
        </button>
        <div class="header-title">
          <h1>{{ ship?.client_name ?? route.params.id }}</h1>
          <div class="header-sub muted">
            <span>{{ ship?.client_id ?? route.params.id }}</span>
            <span v-if="lastStatusText" class="header-meta">
              · 最后在线时间：{{ lastStatusText }}
            </span>
          </div>
        </div>
      </div>

      <div class="header-actions">
        <span v-if="store.isControlActive" class="role-badge active">
          操作者
        </span>
        <span v-else-if="store.isLockedByOther" class="role-badge busy">
          其他用户控制中
        </span>
        <span v-else class="role-badge observer">观察者</span>

        <button
          v-if="store.isControlActive"
          type="button"
          @click="handleRelease"
        >
          解除控制
        </button>
        <button
          v-else
          type="button"
          :disabled="store.isLockedByOther || store.authRole == 'user' || store.authRole == ''"
          @click="handleRequest"
        >
          激活控制
        </button>
      </div>
    </header>

    <div class="control-layout">
      <SideBar />
      <div class="content-area">
        <SplitGrid />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '../stores/app'
import { getSocketClient } from '../service/socket'
import SideBar from './SideBar.vue'
import SplitGrid from './SplitGrid.vue'

const store = useAppStore()
const route = useRoute()

const ship = computed(() => store.currentShip)

const lastStatusText = computed(() => {
    const t = ship.value?.lastStatusTime ?? 0
    if (!t) return ''
    return new Date(t).toLocaleString()
})

function handleRequest() {
    const id = route.params.id as string
    getSocketClient()?.requestControl(id)
}

function handleRelease() {
    const id = route.params.id as string
    getSocketClient()?.releaseControl(id)
}
</script>

<style scoped>
.control-page {
  width: 95vw;
  height: calc(100vh - 16px);
  margin: 8px auto;
  padding: 16px;
  padding-top: 8px;
  display: flex;
  flex-direction: column;
}

.control-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 12px 14px;
  background: #161b22;
  border: 1px solid #30363d;
  margin-bottom: 14px;
}

.header-info {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.back-btn {
  white-space: nowrap;
}

.header-title h1 {
  margin: 0;
  font-size: 20px;
}

.header-sub {
  font-size: 13px;
  font-family: ui-monospace, Consolas, monospace;
}

.header-meta {
  margin-left: 8px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.role-badge.active {
  background: rgba(46, 160, 67, 0.2);
  border-color: rgba(46, 160, 67, 0.6);
  color: #7ee787;
}

.role-badge.busy {
  background: rgba(248, 81, 73, 0.18);
  border-color: rgba(248, 81, 73, 0.55);
  color: #ffa198;
}

.role-badge.observer {
  background: rgba(139, 148, 158, 0.18);
  border-color: rgba(139, 148, 158, 0.5);
  color: #c9d1d9;
}

.control-layout {
  display: grid;
  grid-template-columns: 19.5% 79.5%;
  gap: 1%;
  align-items: stretch;
  flex: 1;
  min-height: 0;
}

.content-area {
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

@media (max-width: 900px) {
  .control-layout {
    grid-template-columns: 1fr;
  }
}
</style>
