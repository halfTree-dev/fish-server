# 支持的功能组
- motor-only-tail-thruster
    电机控制界面，左右两个尾部推进器

    function 结构体
    ```json
    "functions": [
        { "function_name": "motor-only-tail-thruster" },
    ]
    ```

    命令结构
    ```json
    "command": {
        "command_type": "motor_control",
        "parameters": {
            "motor1_set_speed": 0.0,
            "motor2_set_speed": 0.0
        }
    }
    ```

    有回传数据结构 `motor_data`
    ```python
    {
        "started": False,
        "motor1": {"set_speed": 0.0},
        "motor2": {"set_speed": 0.0},
    }
    ```

- gnss
    GNSS 查看界面，定位

    function 结构体
    ```json
    "functions": [
        { "function_name": "gnss" },
    ]
    ```

    没有主动命令

    有回传数据结构 `gnss_data`
    ```python
    DEFAULT_GNSS_DATA = {
        "utc_time": "",
        "latitude": "",
        "latitude_dir": "",
        "longitude": "",
        "longitude_dir": "",
        "gps_status": 0,
        "satellites": 0,
        "hdop": 0.0,
        "altitude": 0.0,
    }
    ```

- camera-usv
    位于 USV 上的 HIKVISION 摄像机视频推流

    function 结构体
    ```json
    "functions": [
        { "function_name": "camera-usv", "meidamtx_path": "<此处输入需要获取的视频流地址>"},
    ]
    ```

    没有主动命令

    没有因此要回传的数据结构，因为数据通过 MediaMTX 中转


- motor-gnss-data-export
    导出前两者数据

    function 结构体
    ```json
    "functions": [
        { "function_name": "motor-gnss-data-export" },
    ]
    ```

    没有主动命令

    没有因此要回传的数据结构

- mechanical-arm
    位于 ROV 上的机械手控制

    function 结构体
    ```json
    "functions": [
        { "function_name": "mechanical-arm" },
    ]
    ```

    命令结构
    ```json
    "command": {
        "command_type": "mechanical_arm_control",
        "parameters": {
            "mechanical_arm_enable": true | false,
            "mechanical_arm_action": "stretch" | "shrink",
        }
    }
    ```
    机械手控制板块中，首先有按键 “启动机械手舵机” 和 “关停机械手舵机”，
    这两个按键将发送这样的指令
    ```json
    "command": {
        "command_type": "mechanical_arm_control",
        "parameters": {
            "mechanical_arm_enable": true | false,
        }
    }
    ```

    然后有按键 “张开” 和 “缩紧” 两个按键
    这两个按键将发送这样的指令
    ```json
    "command": {
        "command_type": "mechanical_arm_control",
        "parameters": {
            "mechanical_arm_action": "stretch" | "shrink",
        }
    }
    ```

    没有因此要回传的数据结构

- light
    位于 ROV 上的灯光控制

    function 结构体
    ```json
    "functions": [
        { "function_name": "light" },
    ]
    ```

    命令结构
    ```json
    "command": {
        "command_type": "light_control",
        "parameters": {
            "light_enable": true | false,
            "light1_intensity": 0.2,
            "light2_intensity": 0.2,
        }
    }
    ```
    灯光控制板块中，首先有按键 “启动灯光” 和 “关停灯光”，
    这两个按键将发送这样的指令
    ```json
    "command": {
        "command_type": "light_control",
        "parameters": {
            "light_enable": true | false,
        }
    }
    ```

    然后有两个滑动进度条，标签分别为灯光 1 和 灯光 2
    根据灯光 1 和 2 进度条的进度，归一化强度到 0 至 1，然后有个按钮 “发送灯光强度”，发送以下格式的指令
    ```json
    "command": {
        "command_type": "light_control",
        "parameters": {
            "light1_intensity": 0.2,
            "light2_intensity": 0.2,
        }
    }
    ```

    没有因此要回传的数据结构


- camera-rov-original
    位于 ROV 上的原始视频流

    function 结构体
    ```json
    "functions": [
        { "function_name": "camera-rov-original", "meidamtx_path": "<此处输入需要获取的视频流地址>"},
    ]
    ```

    没有主动命令

    没有因此要回传的数据结构，因为数据通过 MediaMTX 中转

- camera-rov-recog
    位于 ROV 上目标识别后的视频流

    function 结构体
    ```json
    "functions": [
        { "function_name": "camera-rov-recog", "meidamtx_path": "<此处输入需要获取的视频流地址>"},
    ]
    ```

    没有主动命令

    没有因此要回传的数据结构，因为数据通过 MediaMTX 中转

- logging
    传输客户端的日志

    目前不支持这个功能。

# 配置 Mosquitto
安装 Mosquitto
```sh
sudo apt install mosquitto mosquitto-clients
```

启动 Mosquitto
```sh
sudo systemctl enable mosquitto
sudo systemctl start mosquitto
```
mosquitto.service 被挂载并启动。

在 `/etc/mosquitto/conf.d` 可以编辑配置文件
```sh
# 安全设置
allow_anonymous false
password_file /etc/mosquitto/passwd/pwfile

# MQTT 监听位于 19961
listener 19961 0.0.0.0
protocol mqtt

# Socket 监听位于 19962
listener 19962 0.0.0.0
protocol websockets
```

创建用户与密码，并给予服务可读权限
```sh
sudo mosquitto_passwd -c /etc/mosquitto/passwd/pwfile fish
Password: <此处输入的是老服务器的 Fish 系列密码>

sudo chown mosquitto:mosquitto /etc/mosquitto/passwd/pwfile
sudo chmod 640 /etc/mosquitto/passwd/pwfile
```

打开防火墙，允许在 MQTT 端口上的入站请求
```sh
sudo ufw allow 19961/tcp
sudo ufw allow 19962/tcp
```

# 配置 MediaMTX
下载 MediaMTX
```sh
wget https://github.com/bluenviron/mediamtx/releases/download/v1.19.2/mediamtx_v1.19.2_linux_amd64.tar.gz
sudo mkdir -p /opt/mediamtx
sudo tar -xzf mediamtx_v1.19.2_linux_amd64.tar.gz -C /opt/mediamtx
sudo chmod +x /opt/mediamtx/mediamtx
```

编辑配置文件于 `/opt/mediamtx/mediamtx.yml`，填充以下内容
```yml
# 日志
logLevel: info
logDestinations: [file]
logFile: /var/log/mediamtx/mediamtx.log

# SRT 监听于 29961
srt: true
srtAddress: :29961

# RTSP 监听于 29962
rtsp: true
rtspAddress: :29962
rtspsAddress: :29963
rtpAddress: :29964
rtcpAddress: :29965

# WebRTC 服务于 29966
webrtc: true
webrtcAddress: :29966
webrtcAllowOrigins: <公网上的 IP 地址>

# 内部 API 开放，服务于 29970
api: yes
apiAddress: :29970

# 允许推流，且应当使用用户名与密码
authInternalUsers:
  - user: fish
    pass: <此处输入的是老服务器的 Fish 系列密码>
    ips: []
    permissions:
      - action: publish
        path:
      - action: read
        path:
      - action: playback
        path:
```

创建系统服务文件于 `/etc/systemd/system/mediamtx.service`
```ini
[Unit]
Description=MediaMTX Media Server
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/mediamtx
ExecStart=/opt/mediamtx/mediamtx /opt/mediamtx/mediamtx.yml
Restart=on-failure
RestartSec=5
LimitNOFILE=1048576

[Install]
WantedBy=multi-user.target
```

启用系统服务
```sh
sudo systemctl daemon-reload
sudo systemctl enable mediamtx
sudo systemctl start mediamtx
```

端口太多，使用该命令查验开放的 TCP 和 UDP 端口
```sh
sudo ss -tlnp | grep -E 'mediamtx'
sudo ss -ulnp | grep -E 'mediamtx'
```