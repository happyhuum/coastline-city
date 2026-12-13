const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.PORT || 8080);
const ROOT = __dirname;
const MAX_PLAYERS = 10;
const rooms = new Map();
const clients = new Map();

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function safePath(urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath.split("?")[0]); }
  catch { return null; }
  if (decoded === "/") decoded = "/index.html";
  const full = path.resolve(ROOT, "." + decoded);
  if (!full.startsWith(ROOT + path.sep) && full !== ROOT) return null;
  return full;
}

const server = http.createServer((req, res) => {
  const file = safePath(req.url || "/");
  if (!file) { res.writeHead(400); return res.end("Bad request"); }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    res.writeHead(200, {
      "Content-Type": mime[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    fs.createReadStream(file).pipe(res);
  });
});

const wss = new WebSocketServer({ server });
const makeCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function roomPlayers(room) {
  return [...room.values()].map(p => ({ id: p.id, name: p.name }));
}
function broadcast(room, data, except = null) {
  for (const p of room.values()) if (p.ws !== except) send(p.ws, data);
}
function leave(ws) {
  const p = clients.get(ws);
  if (!p) return;
  const room = rooms.get(p.room);
  clients.delete(ws);
  if (room) {
    room.delete(p.id);
    broadcast(room, { type: "player-left", id: p.id, players: roomPlayers(room) });
    if (room.size === 0) rooms.delete(p.room);
  }
  p.room = null;
}

wss.on("connection", ws => {
  ws.isAlive = true;
  ws.on("pong", () => { ws.isAlive = true; });

  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === "join") {
      leave(ws);
      let code = String(msg.room || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
      if (!code) {
        do { code = makeCode(); } while (rooms.has(code));
      }
      if (!rooms.has(code)) rooms.set(code, new Map());
      const room = rooms.get(code);
      if (room.size >= MAX_PLAYERS) return send(ws, { type: "error", message: "Room is full (10 players maximum)." });
      const id = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(12).toString("hex");
      const player = {
        id, name: String(msg.name || "Player").trim().slice(0, 16) || "Player",
        room: code, ws, x: 0, y: 0, z: 0, yaw: 0, driving: false
      };
      room.set(id, player);
      clients.set(ws, player);
      send(ws, { type: "joined", id, room: code, count: room.size, players: roomPlayers(room) });
      broadcast(room, { type: "player-joined", id, players: roomPlayers(room) }, ws);
      return;
    }

    const player = clients.get(ws);
    if (!player) return;
    if (msg.type === "leave") { leave(ws); return; }
    if (msg.type === "state") {
      player.x = Number(msg.x) || 0;
      player.y = Number(msg.y) || 0;
      player.z = Number(msg.z) || 0;
      player.yaw = Number(msg.yaw) || 0;
      player.driving = !!msg.driving;
      broadcast(rooms.get(player.room), {
        type: "state", id: player.id, name: player.name,
        x: player.x, y: player.y, z: player.z,
        yaw: player.yaw, driving: player.driving
      }, ws);
    }
  });

  ws.on("close", () => leave(ws));
  ws.on("error", () => leave(ws));
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Coastline City running on port ${PORT}`);
});
server.on("close", () => clearInterval(heartbeat));
