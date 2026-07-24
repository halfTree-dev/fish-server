# Plan: Implement MechanicalArm.vue & Light.vue panels

## Goal
Replace the placeholder `MechanicalArm.vue` and create `Light.vue` as real, command-emitting control panels, per the `mechanical-arm` and `light` sections of `README.md`. Both panels emit socket commands; neither has return data.

## Key decisions (confirmed)
- **No state display.** Neither device returns data (`mechanical_arm_data`/`light_data` do not exist on the backend; only the old placeholder referenced `mechanical_arm_data`). Panels must NOT show device state, "last sent" mirrors, or active-state highlighting on toggles. Controls are plain action triggers.
- **Control gating.** Every interactive control is `:disabled="!store.isControlActive"`.
- **Command structure.** Follow README's split-command shape exactly (each action is its own minimal `parameters` payload — do NOT combine enable+action or enable+intensity into one payload).
- **Light sliders.** Rendered as 0–100% (step 1, default 0) for usability; the numeric readout beside each slider is input echo only (not device state); values are normalized to 0..1 on send.
- **No store / backend changes.** Both are pure command-emitting Vue SFCs. `PanelRegistry.ts` already registers both components correctly — no change needed.

## Established patterns to follow (from MotorTailThruster.vue / Gnss.vue / CameraUsv.vue)
- Props: `defineProps<{ fn: ClientFunction }>()`.
- Ship id: `const route = useRoute(); const shipId = route.params.id as string`.
- Store: `const store = useAppStore()`; gate on `store.isControlActive`.
- Send: `getSocketClient()?.sendCommand(shipId, commandType, parameters)`.
- Imports: `getSocketClient` from `../../service/socket`; `useAppStore` + `ClientFunction` from `../../stores/app`.
- Dark theme tokens: bg `#161b22` / `#21262d` / `#0d1117`, border `#30363d`, text `#f0f6fc` / `#c9d1d9` / `#8b949e`, accent `#1f6feb` / `#79c0ff`. Reuse slider CSS from `MotorTailThruster.vue` (`.slider-cell`, `::-webkit-slider-thumb`, `::-moz-range-thumb`).

## Task 1 — Rewrite `client/src/views/panels/MechanicalArm.vue`
Delete current placeholder content; implement:

**Template** — control card with two button groups:
- Group A (舵机启停): buttons `启动机械手舵机`, `关停机械手舵机`.
- Group B (动作): buttons `张开`, `缩紧`.
- All four buttons `:disabled="!store.isControlActive"`.
- A short `<h3>ROV 机械手控制</h3>` header. Remove the `meta-grid` and the raw `armStateText` `<pre>` block entirely (no return data).

**Script** (`<script setup lang="ts">`):
- `import { useRoute } from 'vue-router'`
- `import { useAppStore } from '../../stores/app'`
- `import type { ClientFunction } from '../../stores/app'`
- `import { getSocketClient } from '../../service/socket'`
- `defineProps<{ fn: ClientFunction }>()`
- `const store = useAppStore(); const route = useRoute()`
- Functions:
  - `enableArm(on: boolean)` → `getSocketClient()?.sendCommand(route.params.id as string, 'mechanical_arm_control', { mechanical_arm_enable: on })`
  - `armAction(action: 'stretch' | 'shrink')` → `getSocketClient()?.sendCommand(route.params.id as string, 'mechanical_arm_control', { mechanical_arm_action: action })`
- Wire buttons: 启动 → `enableArm(true)`; 关停 → `enableArm(false)`; 张开 → `armAction('stretch')`; 缩紧 → `armAction('shrink')`.

**Style** (`<style scoped>`): reuse dark-theme button/bar styles; keep it minimal and consistent with `MotorTailThruster.vue` (`.control-card`, `.action-bar`, button hover/disabled states). Responsive `@media (max-width: 900px)` optional.

## Task 2 — Create `client/src/views/panels/Light.vue`
**Template** — control card:
- Header `<h3>ROV 灯光控制</h3>`.
- Group A (灯光启停): buttons `启动灯光`, `关停灯光`.
- Group B (强度): two sliders in a `.slider-grid`:
  - `灯光 1` bound to `light1Percent` (range 0–100, step 1) with numeric readout.
  - `灯光 2` bound to `light2Percent` (range 0–100, step 1) with numeric readout.
- Action bar: button `发送灯光强度`.
- All controls `:disabled="!store.isControlActive"`.

**Script** (`<script setup lang="ts">`):
- Same imports as Task 1.
- `const light1Percent = ref(0)` and `const light2Percent = ref(0)` (default 0 = off).
- Functions:
  - `enableLight(on: boolean)` → `getSocketClient()?.sendCommand(route.params.id as string, 'light_control', { light_enable: on })`
  - `sendIntensity()`:
    - Guard: `if (!store.isControlActive) return`
    - Normalize: `light1_intensity: light1Percent.value / 100`, `light2_intensity: light2Percent.value / 100` (JS number division yields 0..1 float).
    - `getSocketClient()?.sendCommand(route.params.id as string, 'light_control', { light1_intensity, light2_intensity })`
- Wire buttons: 启动灯光 → `enableLight(true)`; 关停灯光 → `enableLight(false)`; 发送灯光强度 → `sendIntensity()`.

**Style** (`<style scoped>`): reuse `.control-card`, `.slider-grid`, `.slider-cell`, `.action-bar` and the range-input thumb CSS from `MotorTailThruster.vue` for visual consistency. Add `.action-bar .primary` accent for the 发送灯光强度 button.

## Out of scope
- No backend / `app.ts` store changes.
- No `PanelRegistry.ts` changes (already correct).
- No keyboard/gamepad modes, no charts, no status strip (no return data).
- `camera-rov-recog` (already mapped to `CameraRovOriginal`) untouched.

## Validation
1. `cd client && npm run build` (or the repo's type-check/build command) — must pass with no TS errors.
2. Manual smoke (requires a registered ship + control held):
   - mechanical-arm: click 启动/关停/张开/缩紧; confirm each emits a `command` socket event with the exact `command_type` + minimal `parameters` from README; confirm all buttons disabled when control not held.
   - light: click 启动/关停 (emits `light_enable`); set sliders e.g. 20% / 50%, click 发送灯光强度; confirm emitted `light1_intensity: 0.2`, `light2_intensity: 0.5`; confirm disabled state when control not held.
3. Confirm no remaining reference to `mechanical_arm_data` anywhere (`rg mechanical_arm_data` → only README-irrelevant, ideally zero in client).

## Risks / notes
- Sliders hold their own input value across sends (input echo), which is acceptable and necessary; this is NOT device-state display.
- `light1_intensity`/`light2_intensity` must be floats in [0,1]; ensure division by 100 (not integer division — fine in JS).
- If backend later adds return data, panels can be extended with a status strip; current design intentionally omits it per the confirmed decision.
