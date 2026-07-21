<template>
  <div class="motor-panel">
    <div class="status-bar">
      <div class="stat">
        <span class="stat-label">电机状态</span>
        <span class="stat-value">
          <span class="status-dot" :class="{ on: motorData?.started }"></span>
          {{ motorData?.started ? '运行中' : '已停止' }}
        </span>
      </div>
      <div class="stat">
        <span class="stat-label">电机1 设定转速</span>
        <span class="stat-value">{{ fmt(motorData?.motor1?.set_speed) }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">电机2 设定转速</span>
        <span class="stat-value">{{ fmt(motorData?.motor2?.set_speed) }}</span>
      </div>
    </div>

    <div class="control-card">
      <div class="mode-tabs">
        <button
          type="button"
          :class="{ active: mode === 'manual' }"
          :disabled="!store.isControlActive"
          @click="mode = 'manual'"
        >
          手动
        </button>
        <button
          type="button"
          :class="{ active: mode === 'keyboard' }"
          :disabled="!store.isControlActive"
          @click="mode = 'keyboard'"
        >
          键盘控制
        </button>
        <button
          type="button"
          :class="{ active: mode === 'gamepad' }"
          :disabled="!store.isControlActive"
          @click="mode = 'gamepad'"
        >
          手柄控制
        </button>
      </div>

      <div class="mode-content">
        <div v-if="mode === 'manual'" class="manual-mode">
          <div class="slider-grid">
            <div class="slider-cell">
              <label>电机1 目标转速<span class="num">{{ motor1SetSpeed }}</span></label>
              <input
                v-model.number="motor1SetSpeed"
                type="range"
                min="-100"
                max="100"
                :disabled="!store.isControlActive"
              />
            </div>
            <div class="slider-cell">
              <label>电机2 目标转速<span class="num">{{ motor2SetSpeed }}</span></label>
              <input
                v-model.number="motor2SetSpeed"
                type="range"
                min="-100"
                max="100"
                :disabled="!store.isControlActive"
              />
            </div>
          </div>
          <div class="input-bar">
            <input
              v-model.number="inputSetSpeed"
              type="number"
              min="-100"
              max="100"
              :disabled="!store.isControlActive"
              placeholder="同步设定转速"
            />
            <button
              type="button"
              :disabled="!store.isControlActive"
              @click="setSpeedByInputBar"
            >
              同步应用
            </button>
          </div>
        </div>

        <div v-else-if="mode === 'keyboard'" class="keyboard-mode">
          <p class="hint muted">W/S 同步加减速 · A/D 反向转向 · Space 归零</p>
          <div class="config-row">
            <label>推进速度
              <input v-model.number="keyboardThrottleSpeed" type="number" min="0" max="100" step="1" />
            </label>
            <label>转向速度
              <input v-model.number="keyboardTurnSpeed" type="number" min="0" max="100" step="1" />
            </label>
          </div>
          <div class="readout">
            <div class="readout-row">
              <span class="readout-label">电机1</span>
              <progress :value="keyboardMotor1 + 100" max="200"></progress>
              <span class="readout-num">{{ keyboardMotor1 }}</span>
            </div>
            <div class="readout-row">
              <span class="readout-label">电机2</span>
              <progress :value="keyboardMotor2 + 100" max="200"></progress>
              <span class="readout-num">{{ keyboardMotor2 }}</span>
            </div>
          </div>
        </div>

        <div v-else class="gamepad-mode">
          <p class="hint muted">
            手柄：<span :class="gamepadConnected ? 'ok' : 'warn'">{{ gamepadConnected ? '已连接' : '未连接' }}</span>
            · 左摇杆控制转速
          </p>
          <div class="readout">
            <div class="readout-row">
              <span class="readout-label">电机1</span>
              <progress :value="gamepadMotor1 + 100" max="200"></progress>
              <span class="readout-num">{{ gamepadMotor1 }}</span>
            </div>
            <div class="readout-row">
              <span class="readout-label">电机2</span>
              <progress :value="gamepadMotor2 + 100" max="200"></progress>
              <span class="readout-num">{{ gamepadMotor2 }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="action-bar">
        <button
          type="button"
          class="primary"
          :disabled="!store.isControlActive || mode !== 'manual'"
          @click="sendSpeed"
        >
          发送当前转速
        </button>
        <button
          type="button"
          :disabled="!store.isControlActive || mode !== 'manual'"
          @click="stopMotor"
        >
          设置停止
        </button>
      </div>
    </div>

    <div class="chart-area">
      <div class="chart-area-title">转速趋势</div>
      <div class="chart-grid">
        <LineTrendChart title="电机1 转速-时间" y-axis-name="转速" :series="motor1Series" />
        <LineTrendChart title="电机2 转速-时间" y-axis-name="转速" :series="motor2Series" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '../../stores/app'
import type { ClientFunction } from '../../stores/app'
import { getSocketClient } from '../../service/socket'
import LineTrendChart from '../../components/LineTrendChart.vue'

defineProps<{ fn: ClientFunction }>()

const store = useAppStore()
const route = useRoute()

const motorData = computed(() => store.currentData?.motor_data)

const mode = ref<'manual' | 'keyboard' | 'gamepad'>('manual')
const motor1SetSpeed = ref(0)
const motor2SetSpeed = ref(0)
const keyboardMotor1 = ref(0)
const keyboardMotor2 = ref(0)
const gamepadConnected = ref(false)
const gamepadMotor1 = ref(0)
const gamepadMotor2 = ref(0)
const gamepadIndex = ref<number | null>(null)

const inputSetSpeed = ref(0)
const pressedKeys = new Set<string>()
const keySet = new Set(['w', 'a', 's', 'd', 'space'])
const maxSpeed = 100
const keyboardThrottleSpeed = ref(20)
const keyboardTurnSpeed = ref(15)
const gamepadDeadzone = 0.15
const controlTickMs = 100

let controlTimer: number | null = null
let lastSentMotor1 = Number.NaN
let lastSentMotor2 = Number.NaN

function fmt(v: unknown): string {
    return typeof v === 'number' && Number.isFinite(v) ? String(v) : '--'
}

function clampSpeed(value: number) {
    return Math.max(-maxSpeed, Math.min(maxSpeed, value))
}

function normalizeKey(key: string) {
    return key === ' ' ? 'space' : key.toLowerCase()
}

function applyDeadzone(value: number) {
    return Math.abs(value) < gamepadDeadzone ? 0 : value
}

function sendMotorCommand(motor1: number, motor2: number, force = false) {
    if (!store.isControlActive) return
    if (!force && motor1 === lastSentMotor1 && motor2 === lastSentMotor2) return

    // 内部使用 -100 到 100 的范围，发送时归一化到 -1 到 1
    getSocketClient()?.sendCommand(route.params.id as string, 'motor_control', {
        motor1_set_speed: motor1 / maxSpeed,
        motor2_set_speed: motor2 / maxSpeed
    })

    lastSentMotor1 = motor1
    lastSentMotor2 = motor2
}

function setSpeedByInputBar() {
    if (!store.isControlActive) return
    motor1SetSpeed.value = inputSetSpeed.value
    motor2SetSpeed.value = inputSetSpeed.value
}

function computeKeyboardTargets() {
    if (pressedKeys.has('space')) {
        return { motor1: 0, motor2: 0 }
    }
    const throttle = (pressedKeys.has('w') ? 1 : 0) - (pressedKeys.has('s') ? 1 : 0)
    const turn = (pressedKeys.has('d') ? 1 : 0) - (pressedKeys.has('a') ? 1 : 0)
    return {
        motor1: clampSpeed(throttle * keyboardThrottleSpeed.value + turn * keyboardTurnSpeed.value),
        motor2: clampSpeed(throttle * keyboardThrottleSpeed.value - turn * keyboardTurnSpeed.value)
    }
}

function computeGamepadTargets() {
    if (gamepadIndex.value === null) {
        return { motor1: 0, motor2: 0 }
    }
    const gamepad = navigator.getGamepads?.()[gamepadIndex.value]
    if (!gamepad) {
        gamepadConnected.value = false
        gamepadIndex.value = null
        return { motor1: 0, motor2: 0 }
    }
    const x = applyDeadzone(gamepad.axes[0] ?? 0)
    const y = applyDeadzone(-(gamepad.axes[1] ?? 0))
    return {
        motor1: clampSpeed(Math.round((y + x) * maxSpeed)),
        motor2: clampSpeed(Math.round((y - x) * maxSpeed))
    }
}

function syncConnectedGamepad() {
    const pads = navigator.getGamepads?.() ?? []
    const firstConnected = Array.from(pads).find((pad): pad is Gamepad => !!pad)
    if (firstConnected) {
        gamepadConnected.value = true
        gamepadIndex.value = firstConnected.index
        return
    }
    gamepadConnected.value = false
    gamepadIndex.value = null
}

function controlTick() {
    if (!store.isControlActive) {
        keyboardMotor1.value = 0
        keyboardMotor2.value = 0
        gamepadMotor1.value = 0
        gamepadMotor2.value = 0
        return
    }
    if (mode.value === 'keyboard') {
        const { motor1, motor2 } = computeKeyboardTargets()
        keyboardMotor1.value = motor1
        keyboardMotor2.value = motor2
        sendMotorCommand(motor1, motor2)
        return
    }
    if (mode.value === 'gamepad') {
        const { motor1, motor2 } = computeGamepadTargets()
        gamepadMotor1.value = motor1
        gamepadMotor2.value = motor2
        sendMotorCommand(motor1, motor2)
    }
}

function handleKeyDown(event: KeyboardEvent) {
    if (!store.isControlActive || mode.value !== 'keyboard') return
    const key = normalizeKey(event.key)
    if (!keySet.has(key)) return
    event.preventDefault()
    pressedKeys.add(key)
}

function handleKeyUp(event: KeyboardEvent) {
    const key = normalizeKey(event.key)
    if (!keySet.has(key)) return
    event.preventDefault()
    pressedKeys.delete(key)
}

function handleGamepadConnected(event: GamepadEvent) {
    gamepadConnected.value = true
    gamepadIndex.value = event.gamepad.index
}

function handleGamepadDisconnected(event: GamepadEvent) {
    if (gamepadIndex.value !== event.gamepad.index) return
    gamepadConnected.value = false
    gamepadIndex.value = null
    gamepadMotor1.value = 0
    gamepadMotor2.value = 0
    sendMotorCommand(0, 0, true)
    syncConnectedGamepad()
}

function sendSpeed() {
    if (!store.isControlActive || mode.value !== 'manual') return
    sendMotorCommand(motor1SetSpeed.value, motor2SetSpeed.value, true)
}

function stopMotor() {
    if (!store.isControlActive || mode.value !== 'manual') return
    motor1SetSpeed.value = 0
    motor2SetSpeed.value = 0
    keyboardMotor1.value = 0
    keyboardMotor2.value = 0
    gamepadMotor1.value = 0
    gamepadMotor2.value = 0
    sendMotorCommand(0, 0, true)
}

watch(mode, (newMode, oldMode) => {
    pressedKeys.clear()
    if (oldMode === 'keyboard') {
        keyboardMotor1.value = 0
        keyboardMotor2.value = 0
    }
    if (oldMode === 'gamepad') {
        gamepadMotor1.value = 0
        gamepadMotor2.value = 0
    }
    if ((oldMode === 'keyboard' || oldMode === 'gamepad') && newMode !== oldMode) {
        sendMotorCommand(0, 0, true)
    }
})

watch(keyboardThrottleSpeed, (value) => {
    const clamped = Math.max(0, Math.min(maxSpeed, Math.trunc(Number(value) || 0)))
    keyboardThrottleSpeed.value = Math.min(clamped, maxSpeed - keyboardTurnSpeed.value)
})

watch(keyboardTurnSpeed, (value) => {
    const clamped = Math.max(0, Math.min(maxSpeed, Math.trunc(Number(value) || 0)))
    keyboardTurnSpeed.value = Math.min(clamped, maxSpeed - keyboardThrottleSpeed.value)
})

const motor1Series = computed(() => {
    const cache = store.timeSeriesByShip[route.params.id as string]
    return [
        { name: '设定转速', points: cache?.motor.motor1Set ?? [] },
    ]
})

const motor2Series = computed(() => {
    const cache = store.timeSeriesByShip[route.params.id as string]
    return [
        { name: '设定转速', points: cache?.motor.motor2Set ?? [] },
    ]
})

onMounted(() => {
    syncConnectedGamepad()
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('gamepadconnected', handleGamepadConnected)
    window.addEventListener('gamepaddisconnected', handleGamepadDisconnected)
    controlTimer = window.setInterval(controlTick, controlTickMs)
})

onBeforeUnmount(() => {
    if (controlTimer !== null) {
        clearInterval(controlTimer)
        controlTimer = null
    }
    pressedKeys.clear()
    window.removeEventListener('keydown', handleKeyDown)
    window.removeEventListener('keyup', handleKeyUp)
    window.removeEventListener('gamepadconnected', handleGamepadConnected)
    window.removeEventListener('gamepaddisconnected', handleGamepadDisconnected)
})
</script>

<style scoped>
.motor-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 状态条 */
.status-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: #21262d;
  border: 1px solid #30363d;
  padding: 8px 10px;
  min-width: 0;
}

.stat-label {
  font-size: 12px;
  color: #8b949e;
}

.stat-value {
  font-size: 16px;
  font-weight: 600;
  color: #f0f6fc;
  display: flex;
  align-items: center;
  gap: 6px;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #484f58;
}

.status-dot.on {
  background: #2ea043;
  box-shadow: 0 0 0 3px rgba(46, 160, 67, 0.18);
}

/* 控制卡片 */
.control-card {
  background: #161b22;
  border: 1px solid #30363d;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mode-tabs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.mode-tabs button {
  flex: 1;
  min-width: 96px;
}

.mode-tabs button.active {
  border-color: #1f6feb;
  background: rgba(31, 111, 235, 0.18);
  color: #79c0ff;
}

.mode-content {
  min-height: 0;
}

.hint {
  margin: 0 0 8px;
  font-size: 13px;
}

.hint .ok {
  color: #7ee787;
}

.hint .warn {
  color: #ffa198;
}

/* 手动模式 */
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

.input-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}

.input-bar input {
  width: 160px;
}

/* 键盘 / 手柄 读数 */
.config-row {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.config-row label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.config-row input {
  width: 80px;
}

.readout {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.readout-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.readout-label {
  flex: 0 0 48px;
  font-size: 13px;
  color: #8b949e;
}

.readout-num {
  flex: 0 0 40px;
  text-align: right;
  font-family: ui-monospace, Consolas, monospace;
  color: #f0f6fc;
}

progress {
  flex: 1;
  height: 8px;
  appearance: none;
  -webkit-appearance: none;
  border: none;
  background: #21262d;
  border-radius: 4px;
}

progress::-webkit-progress-bar {
  background: #21262d;
  border-radius: 4px;
}

progress::-webkit-progress-value {
  background: #1f6feb;
  border-radius: 4px;
}

progress::-moz-progress-bar {
  background: #1f6feb;
  border-radius: 4px;
}

/* 操作栏 */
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

/* 图表区 */
.chart-area-title {
  font-size: 13px;
  font-weight: 600;
  color: #f0f6fc;
  margin-bottom: 4px;
}

.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 900px) {
  .status-bar,
  .slider-grid,
  .chart-grid {
    grid-template-columns: 1fr;
  }
}
</style>
