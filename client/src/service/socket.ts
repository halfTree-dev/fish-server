import { io, Socket } from 'socket.io-client'
import { useAppStore } from '../stores/app'
import { router } from '../router'
import { sha256Hex } from './sha256'

// SocketClient 维护到后端的 WebSocket 连接，订阅服务端事件并写入 Pinia store，
// 同时暴露 emit 封装供各面板调用。
//
//   C->S: auth / join_ship / leave_ship / request_control_ship / release_control / command
//   S->C: auth_result / client_list / client_register / client_offline /
//         status_update / control_state / command_result / control_denied / error

class SocketClient {
    private socket: Socket
    private currentShipId: string | null = null
    private store: ReturnType<typeof useAppStore>

    constructor() {
        const url = `http://${window.location.hostname}:3000`
        console.log('链接到 Socket 服务器', url)
        this.socket = io(url)
        this.store = useAppStore()
        this.initializeListeners()
        this.initializeRouterGuard()
    }

    private initializeListeners() {
        this.socket.on('connect', () => {
            // eslint-disable-next-line no-console
            console.log('链接到 fish-server')
            this.store.setMySocketId(this.socket.id ?? '')
            if (this.currentShipId) {
                this.socket.emit('join_ship', this.currentShipId)
            }
        })

        this.socket.on('auth_result', (payload: { ok: boolean; role?: string }) => {
            if (payload?.ok && payload.role) {
                this.store.setAuthRole(payload.role as any)
            } else {
                this.store.setAuthRole('')
            }
        })

        this.socket.on('client_list', (list: any[]) => {
            this.store.mergeShipList(list ?? [])
            this.checkCurrentStillOnline()
        })

        this.socket.on('client_register', (entry: any) => {
            if (!entry?.client_id) return
            this.store.upsertShip(entry)
            this.checkCurrentStillOnline()
        })

        this.socket.on('client_offline', (payload: { client_id: string }) => {
            if (!payload?.client_id) return
            this.store.removeShip(payload.client_id)
            if (payload.client_id === this.currentShipId) {
                // eslint-disable-next-line no-console
                console.warn(`USV ${this.currentShipId} went offline.`)
                router.push('/')
            }
        })

        this.socket.on('status_update', (payload: { client_id: string; timestamp: number; data: any }) => {
            if (!payload || payload.client_id !== this.currentShipId) return
            this.store.updateCurrentData(payload.data ?? {}, payload.timestamp ?? Date.now())
            this.store.appendTrends(payload.client_id, payload.timestamp ?? Date.now(), payload.data)
        })

        this.socket.on('control_state', (payload: { client_id: string; holder: string | null }) => {
            if (!payload || payload.client_id !== this.currentShipId) return
            this.store.setControlHolder(payload.holder ?? null)
        })

        this.socket.on('command_result', (payload: { ok: boolean; client_id?: string; reason?: string }) => {
            if (payload?.ok) return
            // eslint-disable-next-line no-console
            console.warn('Command failed:', payload)
        })

        this.socket.on('control_denied', (payload: { client_id?: string; reason?: string }) => {
            // eslint-disable-next-line no-console
            console.warn('Control denied:', payload)
        })

        this.socket.on('error', (payload: { code?: string; message?: string }) => {
            // eslint-disable-next-line no-console
            console.warn('Server error:', payload)
        })

        this.socket.on('disconnect', () => {
            // eslint-disable-next-line no-console
            console.log('Disconnected from server')
            this.store.setMySocketId('')
            this.store.setControlHolder(null)
        })
    }

    private initializeRouterGuard() {
        this.handleRouteChange(router.currentRoute.value)
        router.afterEach((to) => {
            this.handleRouteChange(to)
        })
    }

    private handleRouteChange(to: any) {
        const path = String(to?.path ?? '')
        const params = to?.params ?? {}
        if (path.includes('/control/') && params.id) {
            const newId = params.id as string
            if (newId !== this.currentShipId) {
                if (this.currentShipId) {
                    this.socket.emit('leave_ship', this.currentShipId)
                }
                this.currentShipId = newId
                this.socket.emit('join_ship', newId)
                this.store.enterShip(newId)
            }
        } else {
            if (this.currentShipId) {
                this.socket.emit('leave_ship', this.currentShipId)
                this.currentShipId = null
                this.store.leaveShip()
            }
        }
    }

    private checkCurrentStillOnline() {
        if (!this.currentShipId) return
        const stillOnline = this.store.shipList.some((s) => s.client_id === this.currentShipId)
        if (!stillOnline) {
            console.warn(`USV 离线 ${this.currentShipId}, 回到路由 /`)
            router.push('/')
        }
    }

    public async authenticate(plainAuthKey: string): Promise<void> {
        const hashed = await sha256Hex(plainAuthKey)
        this.socket.emit('auth', hashed)
    }

    public requestControl(shipId: string) {
        this.socket.emit('request_control_ship', shipId)
    }

    public releaseControl(shipId: string) {
        this.socket.emit('release_control', shipId)
    }

    public sendCommand(shipId: string, commandType: string, parameters: object) {
        const command = {
            command_type: commandType,
            parameters
        }
        this.socket.emit('command', { client_id: shipId, command })
    }
}

let instance: SocketClient | null = null

export function initSocket() {
    if (!instance) {
        instance = new SocketClient()
    }
    return instance
}

export function getSocketClient(): SocketClient | null {
    return instance
}
