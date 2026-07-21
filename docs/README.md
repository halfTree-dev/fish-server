# 无人船控制系统

## 1. 概述

该控制系统组旨在让用户通过服务端提供的 Web 界面，与若干下位机航行器（无人船 / USV）通信，实现对无人船组的远程操控与实时观察。

整套系统由两侧程序组成：

- **服务端**（`usv-server`）：部署在公网服务器或与各航行器同内网的服务器上，承担消息中转、状态汇聚、Web 界面与数据记录职责。
- **客户端**（`usv-client`）：部署在每艘无人船的工控机上，直接驱动外设、采集传感器，并通过网络与服务端交换信息。

两侧之间以 **MQTT** 作为命令与状态的信令通道，以 **MediaMTX + WebRTC** 作为视频流的媒体通道（规划中）。

> **文档定位**：本文档是该系统的**目标设计文档**。各章节会以 `[已实现]` / `[规划中]` 标注当前实现状态，并在第 11 章给出实现状态对照表，便于区分"已落地"与"路线图"。

---

## 2. 系统架构

### 2.1 部署拓扑

```
                       ┌─────────────────────────── 服务端 (usv-server) ───────────────────────────┐
                       │                                                                            │
                       │   ┌─────────────┐   ┌──────────────┐   ┌──────────────────────────────┐    │
                       │   │ Mosquitto   │   │  MediaMTX    │   │  Node.js 后端 + Vue.js 前端  │    │
                       │   │ (MQTT 代理) │   │ (流媒体服务) │   │  ┌──────────┐ ┌───────────┐  │    │
                       │   │             │   │              │   │  │ MQTT 桥  │ │ WebSocket │  │    │
                       │   └─────┬───────┘   └──────┬───────┘   │  │  服务    │ │   服务    │  │    │
                       │         │                  │           │  └────┬─────┘ └─────┬─────┘  │    │
                       │         │                  │           │       │            │        │    │
                       │         └────────┬─────────┘           │  ┌────▼────────────▼─────┐  │    │
                       │                  │                     │  │    Processor / DB     │  │    │
                       │                  │                     │  └──────────────────────┘  │    │
                       └──────────────────┼─────────────────────┼────────────────────────────┘    │
                                          │                     │                                  │
   ──────────── 公网 / 内网 ──────────────┼─────────────────────┼─────────────────┼──────────────
                                          │ MQTT(mqtts)         │ WebSocket       │ WebRTC(规划)
                       ┌──────────────────┴─────────┐    ┌───────┴────────┐   ┌─────┴──────────┐
                       │   无人船 A 工控机           │    │  浏览器 (用户)  │   │ 浏览器拉取视频 │
                       │   usv-client (Python)      │    │  操作者/观察者  │   │   (规划)        │
                       │   ┌─────┐ ┌─────┐ ┌──────┐ │    └────────────────┘   └────────────────┘
                       │   │ GNSS│ │电机 │ │ 摄像 │ │
                       │   └─────┘ └─────┘ └──────┘ │
                       └────────────────────────────┘
```

### 2.2 组件职责

**服务端 `[已实现]`（Web 服务部分） / `[规划中]`（自托管 Mosquitto / MediaMTX）**

- **MQTT Broker**：当前实现直接连接云端 EMQX（`mqtts://...emqxsl.cn:8883`）。设计目标为自托管 Mosquitto 并开放到公网，供无人船接入。
- **MediaMTX**：作为流媒体中转平台，接收无人船推流，供 Web 端按需通过 WebRTC 拉取 `[规划中]`。
- **Node.js + Vue.js 的 Web 服务**：
  - 订阅 MQTT Broker 与 MediaMTX，汇聚下位机上报的元数据与流媒体信息，经 Web 界面呈现给用户；
  - 用户在前端操作时，将命令经 WebSocket 回传后端，由后端通过 MQTT 下发到对应下位机。

**客户端 `[已实现]`**

- 连接 MQTT Broker，处理下发命令；
- 维护并周期性广播自身状态；
- 采集传感器数据（GNSS）、驱动外设（经单片机串口控制电机）；
- `[规划中]` 将摄像头视频流推送到 MediaMTX。

---

## 3. 通信约定

> 本章定义的 MQTT 话题命名是该系统的**目标方案**，全文统一使用。当前代码实现使用了简化版命名（见各节"实现注记"与第 11 章），后续将向本方案收敛。

### 3.1 MQTT 话题命名

| 方向 | 话题 | 用途 |
|---|---|---|
| 服务端 → 全体客户端 | `usv/server/watchdog` | 服务端存活广播（看门狗心跳） |
| 客户端 → 服务端 | `usv/client/{client_id}/register` | 客户端注册与能力声明 |
| 客户端 → 服务端 | `usv/client/{client_id}/status` | 客户端状态上报 |
| 服务端 → 指定客户端 | `usv/server/{client_id}/command` | 控制命令 / 面向该客户端的心跳 |

其中 `{client_id}` 为工控机唯一标识，启动时生成并持久化（见 7.2）。

> **实现注记**：当前代码实际使用 `usv/register/`、`usv/status/+`、`usv/command/+`，且服务端心跳复用 `usv/command/{client_id}` 话题下发，而非独立全局话题。本设计文档推荐将心跳独立到 `usv/server/watchdog`，以降低发布次数并解耦"控制通道"与"存活通道"。

### 3.2 消息载荷定义

所有 MQTT 消息均为 JSON 对象，统一包含 `action_type`、`client_id`、`timestamp`（UNIX 毫秒）三个公共字段。

**(1) 服务端存活广播** —— `usv/server/watchdog`

```json
{
    "action_type": "server_watchdog",
    "server_name": "服务器名称",
    "timestamp": 1719900000000,
    "version": "服务端版本号"
}
```

**(2) 客户端注册与能力声明** —— `usv/client/{client_id}/register`

```json
{
    "action_type": "register",
    "client_id": "工控机 ID",
    "client_name": "工控机可读名称",
    "timestamp": 1719900000000,
    "functions": [
        { "function_name": "motor_control" },
        { "function_name": "gnss_gpgga" },
        { "function_name": "camera_stream", "path": "usv/cam/{client_id}" }
    ]
}
```

`functions` 用于向服务端声明该工控机支持的子功能，前端据此动态渲染侧栏（见第 9 章）。该列表预置在工控机配置文件中。

**(3) 客户端状态上报** —— `usv/client/{client_id}/status`

```json
{
    "action_type": "status_update",
    "client_id": "工控机 ID",
    "timestamp": 1719900000000,
    "data": { /* USVStatus，见 4.1 */ }
}
```

**(4) 服务端控制命令** —— `usv/server/{client_id}/command`

```json
{
    "action_type": "control_command",
    "client_id": "工控机 ID",
    "timestamp": 1719900000000,
    "command": {
        "command_type": "motor_control",
        "parameters": {
            "motor1_set_speed": 0.0,
            "motor2_set_speed": 0.0
        }
    }
}
```

`command` 的语义由前端定义、后端透传，服务端不解析命令含义，仅负责鉴权与转发（见第 8 章）。当前支持的命令：

| `command_type` | 参数 | 说明 |
|---|---|---|
| `motor_control` | `motor1_set_speed`、`motor2_set_speed`（浮点，范围 -1.0 ~ 1.0） | 设置两路电机目标转速，归一化值 |

### 3.3 串口通信约定（工控机 ↔ 单片机）`[已实现]`

工控机与下位单片机之间通过串口交换二进制帧。帧格式：

```
27 CC  <命令类型:1B>  <数据长度:1B>  <数据:N B>  AF
```

- `27 CC` 为固定帧头，`AF` 为固定帧尾；
- 数据长度字段表示其后数据字节数。

当前支持的命令类型：

| 方向 | 类型 | 数据 | 说明 |
|---|---|---|---|
| 工控机 → 单片机 | `01` | 2 × 4B 小端浮点 | 设置两路电机旋转强度（-1.0 ~ 1.0） |
| 单片机 → 工控机 | `02` | 2 × 4B 小端浮点 | 回传两路电机实际转速（RPM） |

### 3.4 视频流约定 `[规划中]`

- 工控机将摄像头流以 RTSP/RTMP 推送至 MediaMTX；
- Web 前端通过 WebRTC 协议从 MediaMTX 按需拉取；
- 仅在相关功能（如"摄像机"面板）被打开时建立拉流连接，节省带宽。

---

## 4. 数据模型

### 4.1 USVStatus（状态对象）

工控机维护、并周期性上报的状态结构。各字段可被不同进程独立更新，服务端采用**增量合并**（`merge`）方式接入，允许部分字段上报。

```python
class USVStatus:
    motor_data = {
        "started": False,
        "motor1": {"set_speed": 0.0, "actual_speed": 0.0},  # 归一化 / RPM
        "motor2": {"set_speed": 0.0, "actual_speed": 0.0},
    }
    gnss_data = {  # $GPGGA
        "utc_time": "", "latitude": "", "latitude_dir": "",
        "longitude": "", "longitude_dir": "",
        "gps_status": 0, "satellites": 0, "hdop": 0.0, "altitude": 0.0,
    }
    battery_data = {  # [规划中] 电池 SOC 采集
        "battery1": {"soc": 0}, "battery2": {"soc": 0},
    }
    last_update_time = 0  # UNIX 毫秒
```

### 4.2 控制命令对象

见 3.2 第 (4) 条 `command` 字段。

### 4.3 能力声明（functions）

见 3.2 第 (2) 条 `functions` 字段。前端依据该列表动态决定显示哪些功能面板 `[规划中：动态侧栏]`；当前实现使用固定侧栏。

---

## 5. 运作流程

### 5.1 启动与上线

**步骤 1 —— 服务端基础设施启动 `[规划中：自托管]`**

Mosquitto 与 MediaMTX 在开放端口运行，无人船在提供正确凭证后即可向 Broker 推送。
（当前实现跳过此步，直接连接云端 EMQX Broker。）

**步骤 2 —— 服务端 Web 服务启动 `[已实现]`**

Node.js 后端启动，依次初始化：

1. WebSocket 服务（Socket.IO，监听 3000 端口）；
2. 数据库 / 时序缓存服务；
3. MQTT 服务，连接 Broker，订阅 `usv/register/` 与 `usv/status/+`；
4. Processor 启动两个定时器：
   - 看门狗检查定时器（默认 15s）：剔除超时未上报的无人船；
   - 心跳发送定时器（默认 3s）：向每个在线无人船下发 `watchdog_heartbeat`。

**步骤 3 —— 工控机启动并上线 `[已实现]`**

1. `main.py` 启动各子进程（见第 7 章）；
2. MQTT 进程读取 / 生成 `client_id`，连接 Broker，订阅自身命令话题 `usv/command/{client_id}`；
3. **上线判定**：工控机在收到服务端的任意消息（含心跳）后，置 `watchdog_active = True`；只有在该状态为真时，才会向服务端发送注册与状态；
4. Register 进程以固定间隔（默认 3s）向 `usv/register/` 发送注册消息；
5. Boardcast 进程以固定间隔（默认 1s）向 `usv/status/{client_id}` 上报 USVStatus。

> 若未连上 Broker 或一段时间内未收到服务端消息（默认 10s），工控机判定服务端离线，置 `watchdog_active = False`，停止上报，并可进入安全模式（如停车）`[规划中：自动安全模式]`。

### 5.2 用户接入与控制

1. 浏览器加载 Vue 前端，建立到后端的 WebSocket 连接；
2. 后端 `client_connected` 事件触发，向该浏览器推送当前在线无人船列表；
3. 用户在选择菜单中点击某艘在线无人船，进入其控制面板；
4. 前端通过 WebSocket `join_usv` 加入该无人船的房间，后端立即回送其最新状态与当前控制锁持有者；
5. 用户若需操控，点击"激活控制"，后端依据**控制锁**模型（第 8 章）授权或拒绝。

### 5.3 运行时数据环路

```
传感器/外设 ──► 工控机各进程 ──► global_dictionary(USVStatus)
                                        │
                                  Boardcast 进程
                                        ▼
                                MQTT usv/status/{id}
                                        │
                                   MQTT Broker
                                        │
                                服务端 MQTT 服务
                                        │
                                  Processor 合并
                                   ├─► 时序缓存（DB）
                                   └─► WebSocket 广播到房间
                                                │
                                         浏览器 Pinia store
                                                │
                                          Vue 响应式视图

用户操作 ──► Vue ──► WebSocket user_command ──► 后端 Processor（校验控制锁）
                                                        │ 通过
                                            MQTT usv/command/{id}
                                                        │
                                                  MQTT Broker
                                                        │
                                          工控机 MQTT 进程 → rx_message_queue
                                                        │
                                              Processor 解析 → command_queue
                                                        │
                                          单片机进程组帧 → 串口 → 电机
```

**控制平面**（用户 → 船）：浏览器 → WebSocket → 后端 → MQTT → 工控机 → 串口 → 单片机。
**数据平面**（船 → 用户）：传感器 → 工控机进程 → MQTT → 后端 → WebSocket → 浏览器。

### 5.4 异常与离线处理

| 场景 | 行为 |
|---|---|
| 工控机超过看门狗阈值未上报 | 服务端从在线列表移除该船，前端被踢回选择菜单 `[已实现]` |
| 工控机收不到服务端消息 | `watchdog_active = False`，停止上报；进入安全模式 `[规划中：自动停车]` |
| 控制者浏览器断开 | 服务端自动释放该无人船的控制锁 `[已实现]` |
| 浏览器标签页挂起（非干净断开） | 控制锁可能滞留 —— 见第 10 章 TTL 建议 |
| MQTT 连接中断 | 客户端 / 服务端均内置指数退避自动重连 `[已实现]` |

### 5.5 数据记录与导出

- **后端时序缓存 `[已实现]`**：服务端在每次收到状态时，将关键量（两路电机设定/实际转速、电池 SOC）追加到该船的内存时序缓存；
- **前端时序缓存 `[已实现]`**：前端 Pinia 同步维护一份滚动窗口（默认最多 3600 点）；
- **历史回放**：用户在"数据导出"页请求历史数据，后端将内存时序缓存经 WebSocket 回送前端，填充图表 `[已实现]`；
- **CSV 导出**：由前端各面板的导出按钮触发，浏览器本地生成文件 `[已实现]`；
- **断线持久化到文件 `[规划中]`**：设计目标为无人船从连接到断线期间，服务端每秒采样 USVStatus，断线时落盘存档。

---

## 6. 服务端实现（`usv-server`）

### 6.1 后端（Node.js + Express + Socket.IO）

| 模块 | 职责 |
|---|---|
| `service/mqtt.ts` | MQTT 客户端封装，订阅 / 发布 / 事件分发 |
| `service/socket.ts` | WebSocket 服务，房间管理与广播 |
| `service/database.ts` | 时序数据缓存与历史回放 |
| `manager/processor.ts` | 核心业务：在线列表、状态合并、命令转发、控制锁、看门狗 |
| `manager/status.ts` | `USVStatus` 类型定义 |
| `utils/logger.ts` | 日志 |

数据合并采用 `lodash.merge`，支持客户端**增量上报**部分字段。

### 6.2 前端（Vue 3 + Vite + Pinia + Vue Router）

| 模块 | 职责 |
|---|---|
| `stores/index.ts` | Pinia 全局状态：无人船列表、当前船数据、控制锁、时序缓存 |
| `service/socket.ts` | Socket.IO 客户端，事件订阅与命令发送 |
| `views/SelectMenu.vue` | 在线无人船选择菜单 |
| `views/ControlPanel.vue` | 控制面板外壳（标题 + 侧栏 + 内容区） |
| `views/SideBar.vue` | 功能侧栏 |
| `views/showcases/*` | 各功能面板：Overview / Control / Motor / GNSS / Log / DataExport |

---

## 7. 客户端实现（`usv-client`）

### 7.1 多进程架构 `[已实现]`

客户端采用 Python `multiprocessing`，每个职责一个独立进程，彼此通过队列与共享字典通信，任一外设崩溃不会拖垮整体。

```
                    ┌──────────────┐
                    │   main.py    │  启动各进程、维护生命周期
                    └──────┬───────┘
        ┌─────────────────┼─────────────────┬──────────────┬───────────────┐
        ▼                 ▼                 ▼              ▼               ▼
   Logger 进程       Processor 进程     设备进程组       服务进程组      Watchdog 进程
   (统一日志输出)    (解析 MQTT 命令)   ├ GNSS           ├ MQTT          (服务端存活判定)
                                       └ Singlechip     ├ Register
                                                         └ Boardcast
```

### 7.2 共享数据与队列

| 名称 | 类型 | 作用 |
|---|---|---|
| `global_dictionary` | `Manager().dict()` | 全局共享状态：`client_id`、`usv_status`（USVStatus）、`watchdog_last_message_time`、`watchdog_active` 等 |
| `rx_message_queue` | `Queue` | MQTT 收到的消息 → Processor |
| `tx_message_queue` | `Queue` | Register / Boardcast → MQTT 发送 |
| `command_queue` | `Queue` | Processor 解析出的命令 → 设备进程 |
| `logging_queue` | `Queue` | 各进程日志 → Logger 进程统一输出 |

`client_id` 首次启动时生成 UUID 并写入 `config/client_id.txt` 持久化，之后复用。

---

## 8. 控制权限模型

为避免多人同时操控同一艘无人船造成冲突，系统采用 **"观察者 / 操作者 + 服务端控制锁"** 模型：

- **观察者**：任何进入某船房间的 WebSocket 连接，都能收到该船的实时状态与视频流，但不能下发控制命令。
- **操作者**：点击"激活控制"向服务端申请控制锁；服务端保证**同一时刻每艘船至多一名操作者**。
- **锁的释放**：操作者主动"解除控制"、离开房间、或 WebSocket 断开时，服务端自动释放锁并广播锁状态变更。
- **命令校验 `[已实现]`**：服务端 Processor 在转发命令前会校验该船当前是否被该 socket 持锁，未持锁的命令被丢弃。
- **锁时效 `[规划中]`**：设计目标为操作者需周期性（如 120s）重新激活控制，超时自动释放，避免操作者离开而浏览器未断开时锁长期占用。（当前实现无 TTL，依赖 socket 断开释放。）

---

## 9. 前端界面

### 9.1 选择菜单

顶部标题"无人船选择菜单"，下方表格列出在线无人船：`client_id`、最后上报时间、操作入口（总览 / 控制按钮）。无在线船只时显示占位提示。

### 9.2 控制面板

顶部显示无人船 `client_id`、名称与最后注册时间；左侧侧栏列出功能项；右侧为内容区。

**侧栏动态渲染 `[规划中]`**：理想方案下，侧栏项由该船 `register` 消息中的 `functions` 列表动态决定（电机 / GNSS / 摄像机 / 机械手…）。
**当前实现 `[已实现]`**：固定侧栏 —— 总览 / 控制 / 电机 / GNSS / 日志 / 数据导出。

**多分屏 `[规划中]`**：设计目标为支持同时选中 1 ~ 4 个功能项，内容区对应 1 / 左右二分 / 三分 / 2×2 四分布局。当前实现为单视图切换。

各功能面板由独立的 Vue 组件（`showcases/*`）定义。

---

## 10. 安全与可靠性

本章记录当前安全相关现状，并给出改进建议。

### 10.1 现状

| 维度 | 现状 | 风险 |
|---|---|---|
| **Web 鉴权** | WebSocket 服务 `cors: { origin: "*" }`，无任何身份认证 | 任何能访问 Web 端口的人都可进入面板、申请控制锁 |
| **MQTT 鉴权** | 全部客户端共用同一用户名 `usv` + 单一密码 | 任一客户端可伪造任意 `client_id`，冒充他船 |
| **传输加密** | MQTT 走 mqtts（TLS，含 CA 证书）`[已实现]` | 良好 |
| **命令可靠度** | 全链路 MQTT QoS 0、无命令 ACK | 丢包时控制命令（尤其"停止"）可能丢失 |
| **控制锁时效** | 无 TTL，依赖 socket 断开释放 | 浏览器挂起会导致锁滞留 |
| **看门狗语义** | 客户端 `watchdog_last_message_time` 在**任何**入站 MQTT 消息上刷新 | 命令洪流也会维持"在线"判定；语义偏宽 |
| **故障安全** | 客户端失联时仅停止上报 | 未自动执行停车等安全动作 |

### 10.2 建议

1. **Web 端鉴权**：在 Socket.IO 上加中间件校验会话 / Token；CORS 收敛为白名单域名；按用户角色（操作者 / 观察者）限制事件。
2. **MQTT 客户端隔离**：为每艘无人船颁发独立凭证（EMQX 的 ACL / 客户端证书），按 `client_id` 限制其只能发布 / 订阅自身话题，杜绝冒充。
3. **命令可靠度**：对安全相关命令（电机）使用 **QoS 1 + 命令 ACK**：工控机收到并执行后回送 `command_ack`；服务端未收到 ACK 时重发或告警；可考虑对"最后一条命令"使用 retained 消息。
4. **控制锁 TTL**：为控制锁引入过期时间（如 120s），操作者需周期性续约；同时保留断开即释放。
5. **看门狗精确化**：客户端仅在被明确的 `server_watchdog` 心跳消息刷新，而非任意消息，避免误判。
6. **故障安全模式**：客户端判定服务端失联后，除停止上报外，应主动执行预设安全动作（停车 / 维持当前航向 / 返航），并在配置文件中可调。
7. **Broker 部署**：对内陆 / 湖面无公网场景，支持自托管 Mosquitto 作为本地回退；保留云端 Broker 作为公网作业时的默认通道。

---

## 11. 实现状态对照表

| 能力 | 状态 | 备注 |
|---|---|---|
| 服务端 Web 服务（后端 + 前端） | 已实现 | Node.js + Vue 3 |
| MQTT 通信（命令 / 状态 / 注册 / 心跳） | 已实现 | 当前接云端 EMQX；话题命名见 3.1 注记 |
| 自托管 Mosquitto | 规划中 | 当前用云端 Broker |
| 工控机多进程架构 | 已实现 | multiprocessing + Manager 字典 |
| GNSS 采集（$GPGGA） | 已实现 | 串口解析 |
| 电机控制（经单片机串口） | 已实现 | HEX 帧协议，类型 01 / 02 |
| 客户端看门狗（服务端存活判定） | 已实现 | 失联时停止上报 |
| 服务端看门狗（剔除离线船） | 已实现 | 15s 超时 |
| 控制锁（防多操作者冲突） | 已实现 | Socket 级互斥；无 TTL |
| 锁 TTL / 周期续约 | 规划中 | |
| 动态能力注册 → 前端侧栏 | 规划中 | 当前为固定侧栏 |
| 多分屏（1/2/3/4） | 规划中 | 当前为单视图 |
| 视频：MediaMTX + WebRTC | 规划中 | |
| 电池 SOC 采集 | 规划中 | 状态对象已预留字段 |
| 后端时序缓存 + 历史回放 | 已实现 | 内存缓存 |
| 前端 CSV 导出 | 已实现 | 浏览器本地生成 |
| 断线落盘持久化 | 规划中 | |
| 自动安全模式（失联停车等） | 规划中 | |
| Web 鉴权 / 客户端凭证隔离 | 规划中 | 见第 10 章 |

---

## 12. 部署

### 12.1 服务端

- 依赖：Node.js；根目录 `npm install` 会触发 `install:all`（含 `client` 与 `server`）；
- 开发运行：`npm run dev`（concurrently 同时起前后端）；
- 后端监听 3000 端口；前端 Vite 默认 5173；
- MQTT 凭证通过环境变量注入（`MQTT_PASS`，对应 `config/mqtt.config.json` 中 `password_env_name`）；
- CA 证书置于 `cert/emqxsl-ca.crt`。

### 12.2 客户端

- 依赖：Python 3 + `requirements.txt`（`paho-mqtt`、`pyserial` 等）；
- 配置：`config/` 下各 `*.config.json`（MQTT、注册、广播、看门狗、GNSS、单片机）；
- 凭证：环境变量 `MQTT_PASS`（建议经 `/etc/usv-client/mqtt.env` 注入）；
- 守护进程：以 systemd 托管，单元文件见各仓库 `SETUP.md`；
- `client_id` 首次启动自动生成并写入 `config/client_id.txt`。
