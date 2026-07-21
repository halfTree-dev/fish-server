import mqtt from "mqtt";
import { v4 as uuidv4, v4 } from "uuid";
import { mqttServiceConfig } from "../utils/config";

import { EventEmitter } from "events";
import logger from "../utils/logger";

class MQTTService extends EventEmitter {
    private client: mqtt.MqttClient | null = null;

    constructor() {
        super();
    }

    init() {
        const password = process.env[mqttServiceConfig.mqtt_password_env_name];
        logger.info(`准备连接到位于 ${mqttServiceConfig.mqtt_broker}:${mqttServiceConfig.mqtt_port} 的 MQTT Broker。`)
        const client = mqtt.connect(`${mqttServiceConfig.mqtt_broker}:${mqttServiceConfig.mqtt_port}`, {
            clientId: `usv_server_${uuidv4()}`,
            connectTimeout: 10000,
            username: mqttServiceConfig.mqtt_user_name,
            password: password,
            reconnectPeriod: 3000,
        });
        this.client = client;

        this.client.on("connect", () => {
            logger.info("MQTT Broker 已连接！");
            this.emit("mqtt_connected");
        });

        this.client.on("reconnect", () => {
            logger.warn("MQTT Broker 正在重新连接。");
            this.emit("mqtt_reconnecting");
        });

        this.client.on("error", (err) => {
            logger.error(`MQTT 的连接出现错误: ${err.message}`);
            this.emit("mqtt_error");
        });

        this.client.on("message", (topic, message) => {
            logger.debug(`MQTT 在话题 ${topic} 上收到消息：${message.toString()}`);
            this.emit("mqtt_receive_message", topic, message.toString());
        });
    }

    public mqttPublishString(topic: string, message: string | Buffer) {
        if (!this.client) { return; }
        this.client.publish(topic, message);
        logger.debug(`MQTT 在话题 ${topic} 上发布消息 ${message.toString()}`);
    }

    public mqttPublishPayload(topic: string, payload: object) {
        if (!this.client) { return; }
        const message = JSON.stringify(payload);
        this.client.publish(topic, message);
        logger.debug(`MQTT 在话题 ${topic} 上发布消息 ${message}`);
    }

    public mqttSubscribe(topic: string) {
        if (!this.client) { return; }
        this.client.subscribe(topic);
        logger.info(`MQTT 订阅话题 ${topic}`);
    }

    public mqttUnsubscribe(topic: string) {
        if (!this.client) { return; }
        this.client.unsubscribe(topic);
        logger.info(`MQTT 取消订阅话题 ${topic}`);
    }
}

const mqttService = new MQTTService();
export default mqttService;