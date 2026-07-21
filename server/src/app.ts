import express from "express";
import http from "http";
import dotenv from 'dotenv'
import logger from "./utils/logger";
import socketService from "./services/socketService";
import mqttService from "./services/mqttService";
import authManager from "./managers/authManager";
import statusManager from "./managers/statusManager";

dotenv.config({ path: '.env' });

const app = express();
const server = http.createServer(app);

socketService.init(server);
mqttService.init();
authManager.init();
statusManager.init();

server.listen(3000, () => {
    logger.info("Server running on port 3000");
});