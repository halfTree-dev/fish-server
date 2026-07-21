import mqttService from "../services/mqttService";
import socketService from "../services/socketService";
import authManager from "./authManager";
import { mqttServiceConfig, statusManagerConfig } from "../utils/config";
import logger from "../utils/logger";
import { Socket } from "socket.io";

// 工控机（IPC）注册时声明的功能项
// function_name 必填，其余字段（如 path、direction、channel 等）由各功能自定义，结构与值任意
interface ClientFunction {
    function_name: string;
    [key: string]: any;
}

// 在线工控机条目
// latest_status 结构因 functions 而异，由前端依据 functions 解读
interface IPCEntry {
    client_id: string;
    client_name: string;
    functions: ClientFunction[];
    last_seen: number;
    latest_status: object;
}

// 下发到前端的精简条目（不含 latest_status）
interface ClientListEntry {
    client_id: string;
    client_name: string;
    functions: ClientFunction[];
}

// 服务端 → 工控机的命令信封
interface ControlCommandEnvelope {
    action_type: "control_command";
    client_id: string;
    timestamp: number;
    command: object;
}

// 服务端 watchdog 信封
interface ServerWatchdogEnvelope {
    action_type: "server_watchdog";
    server_name: string;
    timestamp: number;
    version: string;
}

// 工控机 → 服务端的注册 / 状态信封
interface RegisterEnvelope {
    action_type: "register";
    client_id: string;
    client_name?: string;
    timestamp: number;
    functions?: ClientFunction[];
}

interface StatusUpdateEnvelope {
    action_type: "status_update";
    client_id: string;
    timestamp: number;
    data?: object;
}

// 前端 command 事件的载荷结构
// client_id 指明命令的目标工控机，command 由前端原样填充
interface CommandPayload {
    client_id: string;
    command: object;
}

class StatusManager {
    private ipcList = new Map<string, IPCEntry>();

    private watchdogTimer: NodeJS.Timeout | null = null;

    // MQTT 是否就绪；mqttService 内部对未就绪发布静默返回，
    // 此标志用于让 publishCommand 给出明确的失败原因
    private mqttReady = false;

    public init() {
        this.registerListeners();
        logger.info("statusManager 初始化完成。");
    }

    private registerListeners() {
        mqttService.on("mqtt_connected", () => {
            this.mqttReady = true;
            mqttService.mqttSubscribe(mqttServiceConfig.client_register_topic);
            mqttService.mqttSubscribe(mqttServiceConfig.client_status_topic);
            this.startWatchdog();
        });

        mqttService.on("mqtt_reconnecting", () => {
            this.mqttReady = false;
        });

        mqttService.on("mqtt_error", () => {
            this.mqttReady = false;
        });

        mqttService.on("mqtt_receive_message", (topic: string, message: string) => {
            this.handleMqttMessage(topic, message);
        });

        // 前端命令事件全权由 statusManager 处理；下发前调用 authManager 鉴权
        socketService.on("client_user_command", (socket: Socket, payload: object) => {
            this.handleUserCommand(socket, payload);
        });
    }

    // 看门狗部分，watchdogTimer 将总是维护当前的无人船列表
    private startWatchdog() {
        if (this.watchdogTimer) {
            return;
        }
        const interval = statusManagerConfig.server_register_send_interval_ms;
        this.watchdogTimer = setInterval(() => {
            this.publishWatchdog();
            this.sweepOffline();
        }, interval);
        logger.info(`statusManager watchdog 已启动，周期 ${interval} ms。`);
    }

    private publishWatchdog() {
        const envelope: ServerWatchdogEnvelope = {
            action_type: "server_watchdog",
            server_name: statusManagerConfig.server_name,
            timestamp: Date.now(),
            version: statusManagerConfig.server_version
        };
        mqttService.mqttPublishPayload(mqttServiceConfig.server_register_topic, envelope);
    }

    private sweepOffline() {
        const now = Date.now();
        const timeout = statusManagerConfig.server_watchdog_timeout_ms;
        const offlineIds: string[] = [];

        for (const [clientId, entry] of this.ipcList) {
            if (now - entry.last_seen > timeout) {
                offlineIds.push(clientId);
            }
        }

        for (const clientId of offlineIds) {
            this.ipcList.delete(clientId);
            logger.info(`工控机 ${clientId} 超时未上报，判定离线并移出列表。`);
            // 经 socketService 总线通知 authManager 释放该船的接管锁
            socketService.emit("ipc_disconnect", clientId);
            // 工控机列表/离线属非敏感信息，广播给所有客户端
            socketService.broadcastToEveryClient("client_offline", { client_id: clientId });
            socketService.broadcastToEveryClient("client_list", this.serializeList());
        }
    }

    // MQTT 消息处理
    private handleMqttMessage(topic: string, message: string) {
        // 工控机侧 topic 前缀
        const registerPrefix = mqttServiceConfig.client_register_topic.replace("+", "");
        const statusPrefix = mqttServiceConfig.client_status_topic.replace("+", "");

        let parsed: any;
        try {
            parsed = JSON.parse(message);
        } catch (err) {
            logger.warn(`MQTT 消息 JSON 解析失败 (topic=${topic})：${message}`);
            return;
        }

        if (typeof parsed?.action_type !== "string") {
            logger.warn(`MQTT 消息缺少 action_type (topic=${topic})：${message}`);
            return;
        }
        if (topic.startsWith(registerPrefix)) {
            // 处理注册消息
            this.handleRegister(parsed as RegisterEnvelope);
        } else if (topic.startsWith(statusPrefix)) {
            // 处理状态消息
            this.handleStatusUpdate(parsed as StatusUpdateEnvelope);
        } else {
            logger.debug(`未识别的 MQTT 话题：${topic}`);
        }
    }

    private handleRegister(envelope: RegisterEnvelope) {
        const clientId = envelope.client_id;
        if (!clientId) {
            logger.warn(`register 消息缺少 client_id，丢弃。`);
            return;
        }

        const now = Date.now();
        const existing = this.ipcList.get(clientId);
        const entry: IPCEntry = {
            client_id: clientId,
            client_name: envelope.client_name ?? existing?.client_name ?? clientId,
            functions: Array.isArray(envelope.functions) ? envelope.functions : [],
            last_seen: now,
            latest_status: existing?.latest_status ?? {}
        };
        this.ipcList.set(clientId, entry);

        logger.debug(`工控机 ${clientId}（${entry.client_name}）注册/刷新，功能：${entry.functions.map(f => f.function_name).join(",") || "(无)"}`);

        // 工控机列表/注册属非敏感信息，广播给所有客户端
        const listEntry: ClientListEntry = {
            client_id: entry.client_id,
            client_name: entry.client_name,
            functions: entry.functions
        };
        socketService.broadcastToEveryClient("client_register", listEntry);
        socketService.broadcastToEveryClient("client_list", this.serializeList());
    }

    private handleStatusUpdate(envelope: StatusUpdateEnvelope) {
        const clientId = envelope.client_id;
        if (!clientId) {
            logger.warn(`status_update 消息缺少 client_id，丢弃。`);
            return;
        }

        const now = Date.now();
        const existing = this.ipcList.get(clientId);

        const entry: IPCEntry = existing ?? {
            client_id: clientId,
            client_name: clientId,
            functions: [],
            last_seen: now,
            latest_status: {}
        };
        entry.last_seen = now;
        entry.latest_status = envelope.data ?? {};
        this.ipcList.set(clientId, entry);

        // 转发给该工控机房间内的客户端
        socketService.broadcastToEveryClientInRoom(`usv_${clientId}`, "status_update", {
            client_id: clientId,
            timestamp: envelope.timestamp,
            data: entry.latest_status
        });
    }

    // 处理用户发送 MQTT
    private handleUserCommand(socket: Socket, payload: object) {
        const { client_id, command } = (payload as CommandPayload) ?? {};
        if (!client_id || command === undefined) {
            socket.emit("error", { code: "bad_payload", message: "payload 需包含 client_id 与 command。" });
            return;
        }

        const check = authManager.checkCommandAllowed(socket.id, client_id);
        if (!check.allowed) {
            socket.emit("command_result", { ok: false, client_id, reason: check.reason });
            return;
        }

        const published = this.publishCommand(client_id, command);
        if (!published) {
            socket.emit("command_result", { ok: false, client_id, reason: "mqtt_not_ready" });
            return;
        }
        logger.debug(`socket ${socket.id} 下发命令到 ${client_id}。`);
        socket.emit("command_result", { ok: true, client_id });
    }

    // 封装命令信封并发布到 MQTT
    public publishCommand(clientId: string, command: object): boolean {
        if (!this.mqttReady) {
            logger.warn(`MQTT 未就绪，下发命令到 ${clientId} 失败。`);
            return false;
        }
        const envelope: ControlCommandEnvelope = {
            action_type: "control_command",
            client_id: clientId,
            timestamp: Date.now(),
            command
        };
        const topic = `${mqttServiceConfig.server_command_topic}/${clientId}`;
        mqttService.mqttPublishPayload(topic, envelope);
        return true;
    }


    // 获取当前在线无人船列表
    private serializeList(): ClientListEntry[] {
        const result: ClientListEntry[] = [];
        for (const entry of this.ipcList.values()) {
            result.push({
                client_id: entry.client_id,
                client_name: entry.client_name,
                functions: entry.functions
            });
        }
        return result;
    }
}

const statusManager = new StatusManager();
export default statusManager;
