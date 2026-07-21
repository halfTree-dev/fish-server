// MediaMTX WebRTC (WHEP) 拉流封装。
//
// MediaMTX 在 webrtcAddress 上同时承载 WHIP（推流）与 WHEP（拉流）端点。
// 读取某个流只需向 `${base}/${streamPath}` POST 一份 SDP offer，
// 服务器返回 SDP answer，即可建立 WebRTC 连接。
//

export type WhepStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'

export interface WhepOptions {
    // MediaMTX WebRTC 服务地址（含协议与端口）。
    // 留空时自动使用页面所在主机（window.location.hostname）+ webrtcPort。
    base?: string
    // WebRTC 端口，base 为空时生效。对应 README 中 webrtcAddress: :29966。
    webrtcPort?: number
    // 拉流路径，例如 "usv/cam"。若已是完整 http(s) URL 则直接使用。
    streamPath: string
    // 自动重连间隔（毫秒），<=0 表示不自动重连。
    reconnectIntervalMs?: number
    // 候选收集的最长等待时间（毫秒）。
    iceGatheringTimeoutMs?: number
    // 状态变化回调。
    onStatus?: (status: WhepStatus, detail?: string) => void
    // 收到远端媒体流时回调（重建连接或停止时会以 null 回调一次）。
    onStream?: (stream: MediaStream | null) => void
}

function defaultBase(webrtcPort: number): string {
    const host = typeof window !== 'undefined' && window.location.hostname
        ? window.location.hostname
        : 'localhost'
    return `http://${host}:${webrtcPort}`
}

// 构造 WHEP 端点 URL。streamPath 若为完整 http(s) URL 则原样返回。
export function buildWhepUrl(streamPath: string, base?: string, webrtcPort = 29966): string {
    if (/^https?:\/\//i.test(streamPath)) {
        return streamPath
    }
    const root = base && base.length > 0 ? base : defaultBase(webrtcPort)
    const trimmedRoot = root.replace(/\/+$/, '')
    const trimmedPath = streamPath.replace(/^\/+/, '')
    return `${trimmedRoot}/${trimmedPath}`
}

// 等待 ICE 候选收集完成，或在超时后强制结束（避免某些环境收集不全）。
function waitIceGatheringComplete(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
    return new Promise((resolve) => {
        if (pc.iceGatheringState === 'complete') {
            resolve()
            return
        }
        let settled = false
        const finish = () => {
            if (settled) return
            settled = true
            pc.removeEventListener('icegatheringstatechange', check)
            clearTimeout(timer)
            resolve()
        }
        const check = () => {
            if (pc.iceGatheringState === 'complete') finish()
        }
        const timer = setTimeout(finish, timeoutMs)
        pc.addEventListener('icegatheringstatechange', check)
    })
}

export class WhepStream {
    private pc: RTCPeerConnection | null = null
    private resourceUrl: string | null = null
    private stopped = false
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null
    private readonly opts: {
        base: string
        webrtcPort: number
        streamPath: string
        reconnectIntervalMs: number
        iceGatheringTimeoutMs: number
        onStatus?: WhepOptions['onStatus']
        onStream?: WhepOptions['onStream']
    }

    constructor(opts: WhepOptions) {
        this.opts = {
            base: opts.base ?? '',
            webrtcPort: opts.webrtcPort ?? 29966,
            streamPath: opts.streamPath,
            reconnectIntervalMs: opts.reconnectIntervalMs ?? 3000,
            iceGatheringTimeoutMs: opts.iceGatheringTimeoutMs ?? 2000,
            onStatus: opts.onStatus,
            onStream: opts.onStream
        }
    }

    async start(): Promise<void> {
        this.stopped = false
        await this.connect()
    }

    async stop(): Promise<void> {
        this.stopped = true
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer)
            this.reconnectTimer = null
        }
        this.teardownPeer()
        this.emitStream(null)
        this.setStatus('idle')
    }

    private setStatus(status: WhepStatus, detail?: string) {
        this.opts.onStatus?.(status, detail)
    }

    private emitStream(stream: MediaStream | null) {
        this.opts.onStream?.(stream)
    }

    private async connect(): Promise<void> {
        if (this.stopped) return
        this.teardownPeer()
        this.setStatus('connecting')

        const url = buildWhepUrl(this.opts.streamPath, this.opts.base, this.opts.webrtcPort)

        const pc = new RTCPeerConnection()
        this.pc = pc

        // 仅接收：视频为主，附带音频以兼容带音频的摄像机。
        pc.addTransceiver('video', { direction: 'recvonly' })
        pc.addTransceiver('audio', { direction: 'recvonly' })

        pc.ontrack = (event) => {
            this.emitStream(event.streams[0] ?? new MediaStream([event.track]))
        }

        pc.onconnectionstatechange = () => {
            const state = pc.connectionState
            if (state === 'failed') {
                this.setStatus('error', '连接失败')
                this.scheduleReconnect()
            } else if (state === 'disconnected') {
                this.scheduleReconnect()
            }
        }

        try {
            const offer = await pc.createOffer()
            await pc.setLocalDescription(offer)
            await waitIceGatheringComplete(pc, this.opts.iceGatheringTimeoutMs)

            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/sdp' },
                body: pc.localDescription?.sdp
            })

            if (!response.ok) {
                const body = await response.text().catch(() => '')
                throw new Error(`WHEP ${response.status}: ${body || response.statusText}`)
            }

            // 记录会话资源地址，停止时 DELETE 释放服务端资源。
            const location = response.headers.get('Location')
            if (location) {
                this.resourceUrl = new URL(location, url).toString()
            }

            const answer = await response.text()
            await pc.setRemoteDescription({ type: 'answer', sdp: answer })
            this.setStatus('connected')
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            this.setStatus('error', message)
            this.teardownPeer()
            this.scheduleReconnect()
        }
    }

    private scheduleReconnect(): Promise<void> {
        if (this.stopped) return Promise.resolve()
        if (this.opts.reconnectIntervalMs <= 0) return Promise.resolve()
        if (this.reconnectTimer) return Promise.resolve()
        this.setStatus('reconnecting')
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null
            void this.connect()
        }, this.opts.reconnectIntervalMs)
        return Promise.resolve()
    }

    private teardownPeer(): void {
        if (this.pc) {
            this.pc.ontrack = null
            this.pc.onconnectionstatechange = null
            try {
                this.pc.close()
            } catch {
                // 忽略关闭错误
            }
            this.pc = null
        }
        if (this.resourceUrl) {
            const target = this.resourceUrl
            this.resourceUrl = null
            // 尽力释放服务端会话，忽略错误。
            fetch(target, { method: 'DELETE' }).catch(() => {})
        }
    }
}
