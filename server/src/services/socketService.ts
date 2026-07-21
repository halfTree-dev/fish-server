import { Server, Socket } from "socket.io";
import { Server as HttpServer } from "http";
import { EventEmitter } from "events";
import logger from "../utils/logger";

// SocketService 将维护到各个客户端的 Websocket 链接
// 从用户处发来的 Websocket 消息将被转接到事件
// 将提供发送方法允许其它目标调用并发送 Websocket 方法
class SocketService extends EventEmitter {
    private socketServer: Server | null = null;

    constructor() {
        super();
    }

    public init(httpServer: HttpServer) {
        this.socketServer = new Server(httpServer, {
            cors: {
                origin: "*",
                methods: ["GET", "POST"]
            }
        });

        this.socketServer.on("connection", (socket: Socket) => {
            logger.info(`客户端 ${socket.id}（IP: ${socket.handshake.address}）在 ${socket.handshake.time} 时连接。`);
            // 客户端链接事件
            this.emit("client_connected", socket);

            // 客户端鉴权事件
            socket.on("auth", (authKey: string) => {
                this.emit("client_auth", socket, authKey);
            });

            // 客户端进入指定管理界面
            socket.on("join_ship", (usvID: string) => {
                this.emit("client_join_usv_room", socket, usvID);
                socket.join(`usv_${usvID}`);
            });

            // 客户端离开指定管理界面
            socket.on("leave_ship", (usvID: string) => {
                this.emit("client_leave_usv_room", socket, usvID);
                socket.leave(`usv_${usvID}`);
            });

            // 客户端申请对船的控制接管
            socket.on("request_control_ship", (usvID: string) => {
                this.emit("client_request_control", usvID, socket);
            });

            // 客户端停止操作者对船的控制接管
            socket.on("release_control", (usvID: string) => {
                this.emit("client_release_control", usvID, socket.id);
            });

            // 客户端发送命令
            socket.on("command", (payload: object) => {
                this.emit("client_user_command", socket, payload);
            });

            socket.on("disconnect", () => {
                logger.info(`客户端 ${socket.id} 断开了连接。`);
                this.emit("client_disconnected", socket.id);
            });
        });
    }

    // 对指定客户端发送
    public sendToClient(socket: Socket, topic: string, payload: any) {
        if (!this.socketServer) { logger.error(`socketServer 没有准备好，广播消息失败！`); return; }
        socket.emit(topic, payload);
    }

    // 对所有客户端广播
    public broadcastToEveryClient(topic: string, payload: any) {
        if (!this.socketServer) { logger.error(`socketServer 没有准备好，广播消息失败！`); return; }
        this.socketServer.emit(topic, payload);
    }

    // 对房间内客户端广播
    public broadcastToEveryClientInRoom(room: string, topic: string, payload: any) {
        if (this.socketServer) {
            this.socketServer.to(room).emit(topic, payload);
        }
    }
}

const socketService = new SocketService();
export default socketService;