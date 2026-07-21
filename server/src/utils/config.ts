import fs from "fs";
import path from "path";
import logger from "./logger";

interface MQTTServiceConfig {
    mqtt_broker: string;
    mqtt_port: number;
    mqtt_user_name: string;
    mqtt_password_env_name: string;

    client_register_topic: string;
    client_status_topic: string;
    server_register_topic: string;
    server_command_topic: string;
}

interface StatusManagerConfig {
    server_watchdog_timeout_ms: number;
    server_register_send_interval_ms: number;
    server_name: string;
    server_version: string;
}

interface AuthManagerConfig {
    superadmin_authkey_env_name: string;
    admin_authkey_env_name: string;
    user_authkey_env_name: string;
}

// 工作区根目录下的 config 目录绝对路径。
// 本文件位于 server/src/utils/，向上回溯三级即可到达工作区根目录（fish-server/）。
// 使用 __dirname 解析可避免依赖进程的当前工作目录，编译输出到 dist/ 时同样有效。
const CONFIG_DIR = path.resolve(__dirname, "..", "..", "..", "config");

function loadConfig<T>(fileName: string): T {
    const filePath = path.join(CONFIG_DIR, fileName);

    if (!fs.existsSync(filePath)) {
        logger.error(`配置文件不存在: ${filePath}`);
        throw new Error(`Config file not found: ${filePath}`);
    }

    let rawContent: string;
    try {
        rawContent = fs.readFileSync(filePath, "utf-8");
    } catch (err) {
        logger.error(`读取配置文件 ${filePath} 失败: ${err}`);
        throw err;
    }

    try {
        return JSON.parse(rawContent) as T;
    } catch (err) {
        logger.error(`解析配置文件 ${filePath} 失败: ${err}`);
        throw err;
    }
}

const mqttServiceConfig = loadConfig<MQTTServiceConfig>("mqttService.config.json");
const statusManagerConfig = loadConfig<StatusManagerConfig>("statusManager.config.json");
const authManagerConfig = loadConfig<AuthManagerConfig>("authManager.config.json");

export {
    MQTTServiceConfig,
    mqttServiceConfig,

    StatusManagerConfig,
    statusManagerConfig,

    AuthManagerConfig,
    authManagerConfig
};
