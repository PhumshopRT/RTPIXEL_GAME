import http from 'node:http';
import express from 'express';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { HospitalChannelRoom } from './rooms/HospitalChannelRoom.js';
import { DungeonInstanceRoom } from './rooms/DungeonInstanceRoom.js';
import { SERVER_CONFIG } from './shared/ServerValidator.js';

const PORT = Number(process.env.PORT ?? 2567);
const app = express();
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', region: SERVER_CONFIG.region, tickHz: SERVER_CONFIG.tickHz });
});

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});

gameServer.define('hospital_channel', HospitalChannelRoom);
gameServer.define('dungeon_instance', DungeonInstanceRoom);

httpServer.listen(PORT, () => {
  console.log(`RADTECH PIXEL Authoritative Server (${SERVER_CONFIG.region}) listening on :${PORT}`);
});
