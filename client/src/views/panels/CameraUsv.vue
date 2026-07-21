<template>
  <div class="camera-usv-panel">
    <section>
      <h3>USV 摄像机视频流</h3>
      <div class="meta-grid">
        <div class="data-item">
          <span class="label">拉流路径（meidamtx_path）</span>
          <code>{{ streamPath || '--' }}</code>
        </div>
        <div class="data-item">
          <span class="label">WebRTC 端口（MediaMTX）</span>
          <span>{{ webrtcPort }}</span>
        </div>
        <div class="data-item">
          <span class="label">连接状态</span>
          <span :class="['status', status]">{{ statusLabel }}</span>
        </div>
        <div class="data-item">
          <span class="label">WHEP 端点</span>
          <code class="break">{{ resolvedUrl || '--' }}</code>
        </div>
      </div>
    </section>

    <section>
      <div class="video-placeholder">
        <div class="video-wrap">
          <video
            ref="videoEl"
            controls
            muted
            autoplay
            playsinline
          ></video>
          <div v-if="status !== 'connected'" class="overlay">
            <span>{{ overlayText }}</span>
          </div>
        </div>
        <div class="actions">
          <button
            type="button"
            :disabled="!streamPath || status === 'connecting' || status === 'reconnecting'"
            @click="restart"
          >
            {{ status === 'connected' ? '重新连接' : '开始拉流' }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ClientFunction } from '../../stores/app'
import { buildWhepUrl, WhepStream, type WhepStatus } from '../../service/whep'

const MEDIAMTX_WEBRTC_PORT = 29966

const props = defineProps<{ fn: ClientFunction }>()

const videoEl = ref<HTMLVideoElement | null>(null)
const status = ref<WhepStatus>('idle')
const detail = ref('')

let whep: WhepStream | null = null

// README 约定字段为 meidamtx_path（注意拼写），同时兼容 mediamtx_path。
const streamPath = computed(() => {
    const raw = (props.fn.meidamtx_path ?? props.fn.mediamtx_path) as string | undefined
    return (raw ?? '').trim()
})

const webrtcPort = MEDIAMTX_WEBRTC_PORT

const resolvedUrl = computed(() =>
    streamPath.value ? buildWhepUrl(streamPath.value, undefined, MEDIAMTX_WEBRTC_PORT) : ''
)

const statusLabel = computed(() => {
    switch (status.value) {
        case 'idle':
            return '未连接'
        case 'connecting':
            return '连接中…'
        case 'connected':
            return '已连接'
        case 'reconnecting':
            return '重连中…'
        case 'error':
            return '错误'
        default:
            return '--'
    }
})

const overlayText = computed(() => {
    if (!streamPath.value) {
        return '该船未声明 meidamtx_path，无法拉流'
    }
    if (status.value === 'error') {
        return `拉流失败：${detail.value || '未知原因'}`
    }
    if (status.value === 'connecting') {
        return '正在与 MediaMTX 建立 WebRTC 连接…'
    }
    if (status.value === 'reconnecting') {
        return '连接断开，正在自动重连…'
    }
    return '等待视频流…'
})

function applyStream(stream: MediaStream | null) {
    const el = videoEl.value
    if (!el) return
    el.srcObject = stream
    if (stream) {
        // muted + autoplay 通常可自动播放；被阻止时用户可手动点击播放。
        el.play().catch(() => {})
    }
}

function start() {
    stop()
    if (!streamPath.value || !videoEl.value) {
        status.value = 'idle'
        return
    }
    whep = new WhepStream({
        streamPath: streamPath.value,
        webrtcPort: MEDIAMTX_WEBRTC_PORT,
        onStatus: (next, reason) => {
            status.value = next
            if (reason) detail.value = reason
        },
        onStream: applyStream
    })
    void whep.start()
}

function stop() {
    if (whep) {
        void whep.stop()
        whep = null
    }
    applyStream(null)
}

function restart() {
    start()
}

watch(streamPath, () => {
    start()
})

onMounted(() => {
    start()
})

onBeforeUnmount(() => {
    stop()
})
</script>

<style scoped>
.camera-usv-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

h3 {
  margin: 0 0 8px;
  font-size: 16px;
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.data-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: #21262d;
  border: 1px solid #30363d;
  padding: 8px 10px;
  min-width: 0;
}

.data-item .label {
  font-size: 12px;
  color: #8b949e;
}

.data-item code {
  font-family: ui-monospace, Consolas, monospace;
  font-size: 13px;
  word-break: break-all;
}

.break {
  word-break: break-all;
}

.status {
  font-weight: 600;
}

.status.idle {
  color: #8b949e;
}

.status.connecting,
.status.reconnecting {
  color: #d29922;
}

.status.connected {
  color: #3fb950;
}

.status.error {
  color: #f85149;
}

.video-placeholder {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 12px;
  background: #0d1117;
  border: 1px dashed #30363d;
}

.video-wrap {
  position: relative;
  width: 100%;
}

.video-wrap video {
  width: 100%;
  max-width: 100%;
  aspect-ratio: 16 / 9;
  background: #000;
  display: block;
}

.overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.55);
  color: #f0f6fc;
  font-size: 14px;
  pointer-events: none;
}

.actions {
  display: flex;
  justify-content: flex-end;
}

.actions button {
  background: #238636;
  border: 1px solid #2ea043;
  color: #fff;
  padding: 6px 14px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
}

.actions button:hover:not(:disabled) {
  background: #2ea043;
}

.actions button:disabled {
  background: #21262d;
  border-color: #30363d;
  color: #8b949e;
  cursor: not-allowed;
}

@media (max-width: 900px) {
  .meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
