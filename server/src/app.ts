import express from "express";
import http from "http";
import dotenv from 'dotenv'
import logger from "./utils/logger";
import socketService from "./services/socketService";
import mqttService from "./services/mqttService";
import authManager from "./managers/authManager";
import statusManager from "./managers/statusManager";

import path from "path";

dotenv.config({ path: '.env' });

const app = express();
const server = http.createServer(app);

socketService.init(server);
mqttService.init();
authManager.init();
statusManager.init();

const clientPath = path.join(__dirname, '../../client/dist'); 
app.use(express.static(clientPath));

server.listen(3000, () => {
    logger.info("Server running on port 3000");
});