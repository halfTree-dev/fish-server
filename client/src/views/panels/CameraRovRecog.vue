<template>
  <div class="camera-usv-panel">
    <section>
      <h3>ROV 摄像机处理后视频流</h3>
      <div class="meta-item">
        <span class="label">WHEP 端点</span>
        <code class="break">{{ resolvedUrl || '--' }}</code>
      </div>
    </section>

    <section v-if="resolvedUrl">
      <div class="video-frame">
        <iframe
          :src="resolvedUrl"
          allow="autoplay; encrypted-media"
          frameborder="0"
        ></iframe>
      </div>
    </section>
    <section v-else>
      <div class="video-frame">
        <div class="overlay">
          <span>该船未声明 meidamtx_path，无法拉流</span>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ClientFunction } from '../../stores/app'
import { buildWhepUrl } from '../../service/whep'

const MEDIAMTX_WEBRTC_PORT = 29966

const props = defineProps<{ fn: ClientFunction }>()

const streamPath = computed(() => {
    const raw = (props.fn.meidamtx_path ?? props.fn.mediamtx_path) as string | undefined
    return (raw ?? '').trim()
})

const resolvedUrl = computed(() =>
    streamPath.value ? buildWhepUrl(streamPath.value, undefined, MEDIAMTX_WEBRTC_PORT) : ''
)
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

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  background: #eaeef2;
  border: 1px solid #d0d7de;
  padding: 8px 10px;
  min-width: 0;
}

.meta-item .label {
  font-size: 12px;
  color: #57606a;
}

.meta-item code {
  font-family: ui-monospace, Consolas, monospace;
  font-size: 13px;
  word-break: break-all;
}

.break {
  word-break: break-all;
}

.video-frame {
  position: relative;
  width: 100%;
  background: #f6f8fa;
  border: 1px dashed #d0d7de;
  aspect-ratio: 16 / 9;
}

.video-frame iframe {
  width: 100%;
  height: 100%;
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
  background: rgba(248, 250, 252, 0.9);
  color: #1f2328;
  font-size: 14px;
}
</style>