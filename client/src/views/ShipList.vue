<template>
  <div class="ship-list-page">
    <header class="page-header">
      <h1 class="page-title">无人船控制台</h1>

      <section class="auth-bar">
        <template v-if="store.isAuthed">
          <span class="auth-status">
            你的用户身份：
            <span class="role-badge">{{ store.authRole }}</span>
          </span>
          <button type="button" @click="handleClearAuth">取消鉴权</button>
        </template>
        <template v-else>
          <input
            v-model="authKey"
            type="password"
            placeholder="输入 authKey"
            class="auth-input"
            @keyup.enter="handleAuth"
          />
          <button type="button" :disabled="authBusy || !authKey" @click="handleAuth">
            {{ authBusy ? '鉴权中…' : '鉴权' }}
          </button>
        </template>
      </section>
    </header>

    <section class="ship-cards">
      <div v-if="store.shipList.length === 0" class="empty-hint">
        无在线无人船
      </div>

      <article
        v-for="ship in store.shipList"
        :key="ship.client_id"
        class="ship-card"
        :class="{ disabled: !store.isAuthed }"
        @click="handleSelect(ship.client_id)"
      >
        <div class="ship-card-main">
          <div class="ship-name">{{ ship.client_name }}</div>
          <div class="ship-id">{{ ship.client_id }}</div>
        </div>
        <div class="ship-card-funcs">
          <span
            v-for="fn in ship.functions"
            :key="fn.function_name"
            class="tag"
          >
            {{ fn.function_name }}
          </span>
          <span v-if="!ship.functions || ship.functions.length === 0">
            （无功能声明）
          </span>
        </div>
      </article>
    </section>

    <p v-if="authMessage" class="auth-message muted">{{ authMessage }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import { getSocketClient } from '../service/socket'

const store = useAppStore()
const router = useRouter()

const authKey = ref('')
const authBusy = ref(false)
const authMessage = ref('')

async function handleAuth() {
    const plain = authKey.value.trim()
    if (!plain) return
    authBusy.value = true
    authMessage.value = '正在鉴权…'
    try {
        await getSocketClient()?.authenticate(plain)
        // 监听结果由 store.authRole 反映；短暂等待让 socket 事件落盘
        window.setTimeout(() => {
            authBusy.value = false
            if (store.isAuthed) {
                authMessage.value = ''
                authKey.value = ''
            } else {
                authMessage.value = '鉴权失败：authKey 不正确'
            }
        }, 300)
    } catch (err) {
        authBusy.value = false
        authMessage.value = '鉴权请求异常：' + String(err)
    }
}

function handleClearAuth() {
    store.setAuthRole('')
    authMessage.value = '已清除本地鉴权状态'
}

function handleSelect(shipId: string) {
    if (!store.isAuthed) {
        authMessage.value = '无权访问控制界面'
        return
    }
    router.push(`/control/${shipId}`)
}
</script>

<style scoped>
.ship-list-page {
  width: 95vw;
  margin: 0 auto;
  padding: 28px 16px 48px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.page-header {
  width: 95vw;
  display: flex;
  flex-direction: row;
  text-align: center;
  margin-bottom: 18px;
  justify-content: center;
}

.page-title {
  margin-right: 20vw;
}

.auth-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: 520px;
  justify-content: center;
  border: none;
  background: none;
}

.auth-input {
  flex: 1;
  min-width: 0;
}

.auth-status {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #c9d1d9;
}

.auth-message {
  margin-top: 10px;
  text-align: center;
}

.ship-cards {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 20px;
}

.empty-hint {
  text-align: center;
  padding: 36px 16px;
  color: #8b949e;
  background: #161b22;
  border: 1px dashed #30363d;
}

.ship-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  background: #161b22;
  border: 1px solid #30363d;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.ship-card:hover {
  border-color: #1f6feb;
  background: #1c2330;
}

.ship-card.disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.ship-card.disabled:hover {
  border-color: #30363d;
  background: #161b22;
}

.ship-card-main {
  min-width: 0;
}

.ship-name {
  font-size: 18px;
  color: #f0f6fc;
  font-weight: 600;
  margin-bottom: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ship-id {
  font-family: ui-monospace, Consolas, monospace;
  font-size: 13px;
}

.ship-card-funcs {
  text-align: right;
  max-width: 60%;
}

</style>
