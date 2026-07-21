import { Socket } from "socket.io";
import crypto from "crypto";
import socketService from "../services/socketService";
import { authManagerConfig } from "../utils/config";
import logger from "../utils/logger";

// 权限枚举
type Role = "user" | "admin" | "superadmin";

const ROLE_RANK: Record<Role, number> = {
    user: 1,
    admin: 2,
    superadmin: 3
};

// 命令鉴权结果
interface CommandCheckResult {
    allowed: boolean;
    reason?: "unauthorized" | "forbidden" | "not_holder";
}

function sha256(value: string): string {
    return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

class AuthManager {
    // 存放各级别 authKey
    private hashedKeys: { user: string; admin: string; superadmin: string } = {
        user: "",
        admin: "",
        superadmin: ""
    };

    // socket.id -> 角色
    private sessions = new Map<string, Role>();
    // socket.id -> Socket 引用
    private sockets = new Map<string, Socket>();
    // client_id -> 持有者 socket.id；
    private controlLocks = new Map<string, string>();

    public init() {
        // 读取并哈希各角色 authKey
        const userRaw = process.env[authManagerConfig.user_authkey_env_name] ?? "";
        const adminRaw = process.env[authManagerConfig.admin_authkey_env_name] ?? "";
        const superadminRaw = process.env[authManagerConfig.superadmin_authkey_env_name] ?? "";

        if (!userRaw) {
            logger.warn(`环境变量 ${authManagerConfig.user_authkey_env_name} 缺失，user 级鉴权将恒失败。`);
        }
        if (!adminRaw) {
            logger.warn(`环境变量 ${authManagerConfig.admin_authkey_env_name} 缺失，admin 级鉴权将恒失败。`);
        }
        if (!superadminRaw) {
            logger.warn(`环境变量 ${authManagerConfig.superadmin_authkey_env_name} 缺失，superadmin 级鉴权将恒失败。`);
        }

        this.hashedKeys = {
            user: userRaw ? sha256(userRaw) : "",
            admin: adminRaw ? sha256(adminRaw) : "",
            superadmin: superadminRaw ? sha256(superadminRaw) : ""
        };

        this.registerListeners();
        logger.info("authManager 初始化完成。");
    }

    private registerListeners() {
        socketService.on("client_connected", (socket: Socket) => {
            this.sockets.set(socket.id, socket);
            logger.debug(`authManager 记录 socket ${socket.id}，等待鉴权。`);
        });

        socketService.on("client_auth", (socket: Socket, authKey: string) => {
            this.handleAuth(socket, authKey);
        });

        socketService.on("client_join_usv_room", (socket: Socket, usvID: string) => {
            this.handleJoinRoom(socket, usvID);
        });

        socketService.on("client_leave_usv_room", (socket: Socket, usvID: string) => {
            this.handleLeaveRoom(socket, usvID);
        });

        // 注意：socketService 此事件签名是 (usvID, socket)
        socketService.on("client_request_control", (usvID: string, socket: Socket) => {
            this.handleRequestControl(usvID, socket);
        });

        // 注意：socketService 此事件签名是 (usvID, socketId)
        socketService.on("client_release_control", (usvID: string, socketId: string) => {
            this.handleReleaseControl(usvID, socketId);
        });

        // 工控机离线：statusManager 判定离线后经 socketService 总线 emit ipc_disconnect
        socketService.on("ipc_disconnect", (clientId: string) => {
            this.handleIpcDisconnect(clientId);
        });

        socketService.on("client_disconnected", (socketId: string) => {
            this.handleDisconnected(socketId);
        });
    }

    // Socket 使用 authKey 进行鉴权
    // 前端已对明文 authKey 做 sha256，服务端仅与环境变量的哈希值比较
    private handleAuth(socket: Socket, authKey: string) {
        const incoming = (authKey ?? "").trim();

        let role: Role | null = null;
        if (this.hashedKeys.superadmin && incoming === this.hashedKeys.superadmin) {
            role = "superadmin";
        } else if (this.hashedKeys.admin && incoming === this.hashedKeys.admin) {
            role = "admin";
        } else if (this.hashedKeys.user && incoming === this.hashedKeys.user) {
            role = "user";
        }

        if (role === null) {
            logger.warn(`socket ${socket.id} 鉴权失败。`);
            socketService.sendToClient(socket, "auth_result", { ok: false });
            return;
        }

        this.sessions.set(socket.id, role);
        logger.info(`socket ${socket.id} 鉴权成功，角色：${role}。`);
        socketService.sendToClient(socket, "auth_result", { ok: true, role });
    }

    // 加入/离开无人船界面
    private handleJoinRoom(socket: Socket, usvID: string) {
        const role = this.sessions.get(socket.id);
        if (!role) {
            logger.warn(`未鉴权 socket ${socket.id} 尝试加入 usv_${usvID}，拒绝。`);
            setImmediate(() => socket.leave(`usv_${usvID}`));
            socketService.sendToClient(socket, "error", { code: "unauthorized", message: "请先完成鉴权。" });
            return;
        }
        if (ROLE_RANK[role] < ROLE_RANK.user) {
            setImmediate(() => socket.leave(`usv_${usvID}`));
            socketService.sendToClient(socket, "error", { code: "forbidden", message: "权限不足。" });
            return;
        }
        // 放行；下发该工控机当前的控制状态
        const holder = this.controlLocks.get(usvID) ?? null;
        socketService.sendToClient(socket, "control_state", { client_id: usvID, holder });
        logger.debug(`socket ${socket.id}（${role}）加入房间 usv_${usvID}。`);
    }

    private handleLeaveRoom(socket: Socket, usvID: string) {
        const role = this.sessions.get(socket.id);
        if (!role) {
            socketService.sendToClient(socket, "error", { code: "unauthorized", message: "请先完成鉴权。" });
            return;
        }
        logger.debug(`socket ${socket.id}（${role}）离开房间 usv_${usvID}。`);
    }

    // 接管/放弃无人船控制
    private handleRequestControl(usvID: string, socket: Socket) {
        const role = this.sessions.get(socket.id);
        if (!role) {
            socketService.sendToClient(socket, "error", { code: "unauthorized", message: "请先完成鉴权。" });
            return;
        }
        if (ROLE_RANK[role] < ROLE_RANK.admin) {
            socketService.sendToClient(socket, "control_denied", { client_id: usvID, reason: "forbidden" });
            return;
        }

        const existing = this.controlLocks.get(usvID);
        if (existing && existing !== socket.id) {
            socketService.sendToClient(socket, "control_denied", { client_id: usvID, reason: "occupied" });
            return;
        }

        this.controlLocks.set(usvID, socket.id);
        logger.info(`socket ${socket.id}（${role}）接管 usv_${usvID}。`);
        this.broadcastControlState(usvID);
    }

    private handleReleaseControl(usvID: string, socketId: string) {
        const role = this.sessions.get(socketId);
        if (!role) {
            const sock = this.sockets.get(socketId);
            if (sock) {
                socketService.sendToClient(sock, "error", { code: "unauthorized", message: "请先完成鉴权。" });
            }
            return;
        }

        const holder = this.controlLocks.get(usvID);

        if (!holder) {
            this.broadcastControlState(usvID);
            return;
        }

        // admin 仅可释放自己持有的锁；superadmin 可释放任意锁
        if (ROLE_RANK[role] < ROLE_RANK.superadmin && holder !== socketId) {
            const sock = this.sockets.get(socketId);
            if (sock) {
                socketService.sendToClient(sock, "control_denied", { client_id: usvID, reason: "forbidden" });
            }
            return;
        }

        this.controlLocks.delete(usvID);
        logger.info(`socket ${socketId}（${role}）释放 usv_${usvID} 的控制权。`);
        this.broadcastControlState(usvID);
    }

    // 工控机离线时，释放该船的接管锁
    private handleIpcDisconnect(clientId: string) {
        if (this.controlLocks.has(clientId)) {
            this.controlLocks.delete(clientId);
            logger.info(`因工控机离线，强制释放 usv_${clientId} 的控制权。`);
            this.broadcastControlState(clientId);
        }
    }

    // 用户离线时，释放用户的接管锁
    private handleDisconnected(socketId: string) {
        this.sessions.delete(socketId);
        this.sockets.delete(socketId);

        const released: string[] = [];
        for (const [clientId, holder] of this.controlLocks) {
            if (holder === socketId) {
                this.controlLocks.delete(clientId);
                released.push(clientId);
            }
        }
        for (const clientId of released) {
            logger.info(`socket ${socketId} 断开，自动释放 usv_${clientId} 的控制权。`);
            this.broadcastControlState(clientId);
        }
    }

    // 命令鉴权，检查是否允许下放命令
    public checkCommandAllowed(socketId: string, clientId: string): CommandCheckResult {
        const role = this.sessions.get(socketId);
        if (!role) {
            return { allowed: false, reason: "unauthorized" };
        }
        if (ROLE_RANK[role] < ROLE_RANK.admin) {
            return { allowed: false, reason: "forbidden" };
        }
        if (this.controlLocks.get(clientId) !== socketId) {
            return { allowed: false, reason: "not_holder" };
        }
        return { allowed: true };
    }

    // 向指定工控机房间广播当前控制状态
    private broadcastControlState(clientId: string) {
        const holder = this.controlLocks.get(clientId) ?? null;
        socketService.broadcastToEveryClientInRoom(`usv_${clientId}`, "control_state", { client_id: clientId, holder });
    }
}

const authManager = new AuthManager();
export default authManager;
