<template>
  <div>
    <section>
      <h3>USV 摄像机（HIKVISION）</h3>
      <p class="muted">
        视频流由 USV 推送到 MediaMTX，前端经 WebRTC 按需拉取（规划中）。
      </p>
      <div class="meta-grid">
        <div class="data-item">
          推流路径（function.path）：<code>{{ fn.path ?? '--' }}</code>
        </div>
        <div class="data-item">WebRTC 端口（MediaMTX）：29966</div>
        <div class="data-item">API 端口（MediaMTX）：29970</div>
      </div>
    </section>

    <section>
      <h4>视频预览（占位）</h4>
      <div class="video-placeholder">
        <video controls muted playsinline></video>
        <p class="muted">
          实际拉流将使用 MediaMTX 的 WebRTC WHEP 端点；待视频链路落地后接入。
        </p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { ClientFunction } from '../../stores/app'

defineProps<{ fn: ClientFunction }>()
</script>

<style scoped>
.meta-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 8px;
}

.data-item {
  background: #21262d;
  border: 1px solid #30363d;
  padding: 8px 10px;
}

.video-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px;
  background: #0d1117;
  border: 1px dashed #30363d;
}

video {
  width: 100%;
  max-width: 640px;
  aspect-ratio: 16 / 9;
  background: #000;
}

@media (max-width: 900px) {
  .meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
