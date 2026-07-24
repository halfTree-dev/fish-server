// MediaMTX WebRTC URL 构建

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
