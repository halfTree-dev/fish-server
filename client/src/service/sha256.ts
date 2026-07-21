// SHA256 加密函数，用于加密 authKey 然后和后端比较 hashCode

export async function sha256Hex(plain: string): Promise<string> {
    const encoder = new TextEncoder()
    const data = encoder.encode(plain)
    const digest = await crypto.subtle.digest('SHA-256', data)
    const bytes = new Uint8Array(digest)
    let hex = ''
    for (const b of bytes) {
        hex += b.toString(16).padStart(2, '0')
    }
    return hex
}
