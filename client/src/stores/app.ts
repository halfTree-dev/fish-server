import { defineStore } from 'pinia'

// 工控机 register 消息中的功能项
export interface ClientFunction {
    function_name: string
    [key: string]: any
}

// 无人船列表条目
export interface ShipEntry {
    client_id: string
    client_name: string
    functions: ClientFunction[]
    lastStatusTime: number
}

export type AuthRole = '' | 'user' | 'admin' | 'superadmin'

export interface TrendPoint {
    timestamp: number
    value: number
}

export interface MotorTrendCache {
    motor1Set: TrendPoint[]
    motor2Set: TrendPoint[]
}

export interface ShipTimeSeriesCache {
    motor: MotorTrendCache
}

// 多分屏最大面板数
export const MAX_PANELS = 4
// 前端滚动窗口最大点数
export const TREND_MAX_POINTS = 3600

function createEmptySeriesCache(): ShipTimeSeriesCache {
    return {
        motor: {
            motor1Set: [],
            motor2Set: [],
        }
    }
}

function pushPoint(series: TrendPoint[], point: TrendPoint, maxPoints: number) {
    series.push(point)
    if (series.length > maxPoints) {
        series.splice(0, series.length - maxPoints)
    }
}

function normalizeEntry(raw: any): ShipEntry | null {
    if (!raw || typeof raw.client_id !== 'string') return null
    return {
        client_id: raw.client_id,
        client_name: typeof raw.client_name === 'string' ? raw.client_name : raw.client_id,
        functions: Array.isArray(raw.functions) ? raw.functions : [],
        lastStatusTime: 0
    }
}

export const useAppStore = defineStore('app', {
    state: () => ({
        // 无人船列表
        shipList: [] as ShipEntry[],
        // 用户的权限枚举
        authRole: '' as AuthRole,
        // 用户 Socket 的 ID
        mySocketId: '' as string,

        // 当前面板中船的 ID
        currentShipId: '' as string,
        // 当前船发来状态
        currentData: null as any,
        // 最后一次船发来状态的时间
        currentDataTime: 0 as number,
        // 当前船的控制者
        controlHolder: null as string | null,

        // 当前启用的控制面板（在右方显示的）
        activePanels: [] as string[],
        // 图标项的存储字段
        timeSeriesByShip: {} as Record<string, ShipTimeSeriesCache>,
        // 日志
        logContent: '' as string
    }),
    getters: {
        isAuthed: (state): boolean => !!state.authRole,
        currentShip: (state): ShipEntry | undefined => {
            return state.shipList.find((s) => s.client_id === state.currentShipId)
        },
        isControlActive: (state): boolean => {
            return !!state.mySocketId && state.mySocketId === state.controlHolder
        },
        isLockedByOther: (state): boolean => {
            return !!state.controlHolder && state.controlHolder !== state.mySocketId
        },
        canSelectMorePanels: (state): boolean => state.activePanels.length < MAX_PANELS
    },
    actions: {
        setMySocketId(id: string) {
            this.mySocketId = id
        },
        setAuthRole(role: AuthRole) {
            this.authRole = role
        },
        setControlHolder(holder: string | null) {
            this.controlHolder = holder
        },

        // 进入/离开某艘船的控制界面
        enterShip(shipId: string) {
            this.currentShipId = shipId
            this.currentData = null
            this.currentDataTime = 0
            this.controlHolder = null
            this.activePanels = []
        },
        leaveShip() {
            this.currentShipId = ''
            this.currentData = null
            this.currentDataTime = 0
            this.controlHolder = null
            this.activePanels = []
        },

        // 列表维护：批量合并（保留已知的 lastStatusTime）
        mergeShipList(list: any[]) {
            const incoming = (list ?? [])
                .map(normalizeEntry)
                .filter((e): e is ShipEntry => !!e)

            const byId = new Map<string, ShipEntry>()
            for (const existing of this.shipList) {
                byId.set(existing.client_id, existing)
            }
            for (const entry of incoming) {
                const prev = byId.get(entry.client_id)
                byId.set(entry.client_id, {
                    ...entry,
                    lastStatusTime: prev?.lastStatusTime ?? entry.lastStatusTime ?? 0
                })
            }
            // 仅保留列表中仍然存在的船
            this.shipList = incoming.map((e) => byId.get(e.client_id) ?? e)
        },

        upsertShip(raw: any) {
            const entry = normalizeEntry(raw)
            if (!entry) return
            const idx = this.shipList.findIndex((s) => s.client_id === entry.client_id)
            if (idx >= 0) {
                // 保留 lastStatusTime，更新名称与功能
                this.shipList[idx] = {
                    ...this.shipList[idx],
                    client_name: entry.client_name,
                    functions: entry.functions
                }
            } else {
                this.shipList.push(entry)
            }
        },

        removeShip(clientId: string) {
            this.shipList = this.shipList.filter((s) => s.client_id !== clientId)
        },

        updateCurrentData(data: any, timestamp: number) {
            this.currentData = data
            this.currentDataTime = timestamp
            const idx = this.shipList.findIndex((s) => s.client_id === this.currentShipId)
            if (idx >= 0) {
                this.shipList[idx].lastStatusTime = timestamp
            }
        },

        // 时序趋势：按新后端 snake_case 解析 motor_data
        appendTrends(shipId: string, timestamp: number, data: any) {
            if (!data) return
            const motor = data.motor_data

            const cache = this.ensureTimeSeriesCache(shipId)
            const max = TREND_MAX_POINTS

            if (motor.motor1 && typeof motor.motor1.set_speed === 'number') {
                pushPoint(cache.motor.motor1Set, { timestamp, value: motor.motor1.set_speed }, max)
            }
            if (motor.motor2 && typeof motor.motor2.set_speed === 'number') {
                pushPoint(cache.motor.motor2Set, { timestamp, value: motor.motor2.set_speed }, max)
            }
        },

        ensureTimeSeriesCache(shipId: string): ShipTimeSeriesCache {
            if (!this.timeSeriesByShip[shipId]) {
                this.timeSeriesByShip[shipId] = createEmptySeriesCache()
            }
            return this.timeSeriesByShip[shipId]
        },

        clearTimeSeriesCache(shipId: string) {
            delete this.timeSeriesByShip[shipId]
        },

        // 多分屏面板选择
        togglePanel(functionName: string) {
            const idx = this.activePanels.indexOf(functionName)
            if (idx >= 0) {
                this.activePanels.splice(idx, 1)
                return
            }
            if (this.activePanels.length >= MAX_PANELS) return
            this.activePanels.push(functionName)
        },

        resetActivePanels() {
            this.activePanels = []
        },

        appendLog(line: string) {
            if (!line) return
            this.logContent = (this.logContent ? this.logContent + '\n' : '') + line
        },
        clearLog() {
            this.logContent = ''
        }
    }
})
