export class MultiplayerClient {
  constructor(scene, THREE, statusEl, roomEl, playersEl) {
    this.scene = scene;
    this.THREE = THREE;
    this.statusEl = statusEl;
    this.roomEl = roomEl;
    this.playersEl = playersEl;
    this.ws = null;
    this.playerId = null;
    this.room = null;
    this.remote = new Map();
    this.lastSend = 0;
    this.connected = false;
    this.name = "Player";
  }

  setStatus(message, good = false) {
    if (this.statusEl) {
      this.statusEl.textContent = message;
      const dot = this.statusEl.parentElement?.querySelector("i");
      if (dot) dot.style.background = good ? "#65e0c0" : "#e4b65c";
    }
  }

  connect(name, roomCode = "") {
    this.disconnect(false);
    this.name = (name || "Player").trim().slice(0, 16) || "Player";
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${location.host}`;
    this.setStatus("Connecting…");
    try {
      this.ws = new WebSocket(wsUrl);
    } catch (err) {
      this.setStatus("Could not connect");
      return;
    }

    this.ws.addEventListener("open", () => {
      this.ws.send(JSON.stringify({
        type: "join",
        name: this.name,
        room: (roomCode || "").trim().toUpperCase()
      }));
    });
    this.ws.addEventListener("message", event => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      this.handleMessage(msg);
    });
    this.ws.addEventListener("close", () => {
      this.connected = false;
      this.setStatus("Disconnected");
      this.removeAllRemote();
      this.refreshPlayers([]);
    });
    this.ws.addEventListener("error", () => this.setStatus("Connection error"));
  }

  handleMessage(msg) {
    if (msg.type === "joined") {
      this.connected = true;
      this.playerId = msg.id;
      this.room = msg.room;
      if (this.roomEl) this.roomEl.textContent = msg.room;
      this.setStatus(`Connected · ${msg.count}/10 players`, true);
      this.refreshPlayers(msg.players || []);
      return;
    }
    if (msg.type === "players") {
      this.refreshPlayers(msg.players || []);
      this.setStatus(`Connected · ${(msg.players || []).length}/10 players`, true);
      return;
    }
    if (msg.type === "player-joined") {
      this.refreshPlayers(msg.players || []);
      return;
    }
    if (msg.type === "player-left") {
      this.removeRemote(msg.id);
      this.refreshPlayers(msg.players || []);
      return;
    }
    if (msg.type === "state") {
      if (msg.id === this.playerId) return;
      this.updateRemote(msg);
      return;
    }
    if (msg.type === "error") {
      this.setStatus(msg.message || "Room error");
    }
  }

  refreshPlayers(players) {
    if (!this.playersEl) return;
    this.playersEl.innerHTML = "";
    if (!players.length) {
      this.playersEl.textContent = this.connected ? "You are the only player here" : "Not in a room";
      return;
    }
    for (const p of players) {
      const row = document.createElement("div");
      row.textContent = `${p.name || "Player"}${p.id === this.playerId ? " (YOU)" : ""}`;
      this.playersEl.appendChild(row);
    }
  }

  makeRemote(id, name) {
    const group = new this.THREE.Group();
    const bodyMat = new this.THREE.MeshStandardMaterial({ color: 0x4c9bd2, roughness: 0.8 });
    const headMat = new this.THREE.MeshStandardMaterial({ color: 0xc58e6a, roughness: 0.9 });
    const body = new this.THREE.Mesh(new this.THREE.CapsuleGeometry(0.43, 0.85, 4, 7), bodyMat);
    body.position.y = 1.02;
    const head = new this.THREE.Mesh(new this.THREE.SphereGeometry(0.29, 10, 8), headMat);
    head.position.y = 1.9;
    group.add(body, head);
    group.position.set(0, 0, 0);
    this.scene.add(group);
    this.remote.set(id, { group, target: new this.THREE.Vector3(), yaw: 0, name });
  }

  updateRemote(msg) {
    if (!this.remote.has(msg.id)) this.makeRemote(msg.id, msg.name);
    const item = this.remote.get(msg.id);
    item.target.set(Number(msg.x) || 0, Number(msg.y) || 0, Number(msg.z) || 0);
    item.yaw = Number(msg.yaw) || 0;
    item.driving = !!msg.driving;
  }

  removeRemote(id) {
    const item = this.remote.get(id);
    if (item) {
      this.scene.remove(item.group);
      item.group.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
          else obj.material.dispose();
        }
      });
      this.remote.delete(id);
    }
  }

  removeAllRemote() {
    for (const id of this.remote.keys()) this.removeRemote(id);
  }

  updateLocal(state) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.connected) return;
    const now = performance.now();
    if (now - this.lastSend < 50) return;
    this.lastSend = now;
    this.ws.send(JSON.stringify({
      type: "state",
      x: state.x, y: state.y, z: state.z,
      yaw: state.yaw, driving: !!state.driving
    }));
  }

  renderRemote(dt) {
    for (const item of this.remote.values()) {
      item.group.position.lerp(item.target, 1 - Math.pow(0.001, dt));
      item.group.rotation.y = item.yaw;
    }
  }

  disconnect(sendLeave = true) {
    if (this.ws) {
      if (sendLeave && this.ws.readyState === WebSocket.OPEN) {
        try { this.ws.send(JSON.stringify({ type: "leave" })); } catch {}
      }
      try { this.ws.close(); } catch {}
    }
    this.ws = null;
    this.connected = false;
    this.playerId = null;
    this.room = null;
    this.removeAllRemote();
    if (this.roomEl) this.roomEl.textContent = "—";
    this.setStatus("Not connected");
    this.refreshPlayers([]);
  }
}
