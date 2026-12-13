
import * as THREE from 'three';

export class MultiplayerClient {
  constructor(scene, three, statusEl, roomEl, playersEl) {
    this.scene = scene;
    this.THREE = three;
    this.statusEl = statusEl;
    this.roomEl = roomEl;
    this.playersEl = playersEl;

    this.socket = null;
    this.id = null;
    this.room = null;
    this.remote = new Map();
    this.lastSend = 0;
    this.localState = null;
  }

  setStatus(text, good = false) {
    this.statusEl.textContent = text;

    const indicator = this.statusEl.parentElement?.querySelector('i');
    if (indicator) {
      indicator.style.background = good ? '#65e0c0' : '#e4b65c';
    }
  }

  connect(name, room) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.setStatus('Already connected', true);
      return;
    }

    if (this.socket) {
      this.socket.close();
    }

    // Automatically select secure WebSocket on HTTPS hosting.
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${location.host}`;

    this.setStatus('Connecting...');

    try {
      this.socket = new WebSocket(url);

      this.socket.onopen = () => {
        this.socket.send(JSON.stringify({
          type: 'join',
          name: (name || 'Player').trim().slice(0, 16),
          room: (room || '').trim().toUpperCase().slice(0, 8)
        }));

        this.setStatus('Connected — joining room', true);
      };

      this.socket.onmessage = event => {
        try {
          this.handle(JSON.parse(event.data));
        } catch (error) {
          console.error('Invalid multiplayer message:', error);
        }
      };

      this.socket.onerror = () => {
        this.setStatus('Cannot reach server');
      };

      this.socket.onclose = () => {
        this.setStatus('Disconnected');
        this.id = null;
        this.room = null;
        this.roomEl.textContent = '—';
        this.playersEl.textContent = 'Not in a room';
        this.clearRemote();
      };

    } catch (error) {
      console.error(error);
      this.setStatus('WebSocket unavailable');
    }
  }

  handle(msg) {
    if (msg.type === 'joined') {
      this.id = msg.id;
      this.room = msg.room;
      this.roomEl.textContent = msg.room;
      this.setStatus('Online · ' + msg.count + ' player(s)', true);
      this.updateList(msg.players);
    }

    if (msg.type === 'players') {
      this.setStatus('Online · ' + msg.players.length + ' player(s)', true);
      this.updateList(msg.players);
      this.syncPlayers(msg.players);
    }

    if (msg.type === 'state') {
      this.syncOne(msg.player);
    }

    if (msg.type === 'left') {
      this.remove(msg.id);
      this.updateList(msg.players || []);
    }

    if (msg.type === 'error') {
      this.setStatus(msg.message || 'Server error');
    }
  }

  updateList(players) {
    this.playersEl.textContent = players.length
      ? players.map(p => p.name + (p.id === this.id ? ' (you)' : '')).join(' · ')
      : 'Waiting for players...';
  }

  updateLocal(state) {
    this.localState = state;

    if (this.socket?.readyState === WebSocket.OPEN && this.id) {
      const now = performance.now();

      if (now - this.lastSend > 50) {
        this.lastSend = now;

        this.socket.send(JSON.stringify({
          type: 'state',
          state
        }));
      }
    }
  }

  syncPlayers(players) {
    for (const player of players) {
      if (player.id !== this.id) {
        this.syncOne(player);
      }
    }
  }

  syncOne(player) {
    if (!player || player.id === this.id) return;

    let obj = this.remote.get(player.id);

    if (!obj) {
      obj = new THREE.Group();

      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.42, 0.85, 4, 8),
        new THREE.MeshStandardMaterial({
          color: player.color || '#5cc9b4',
          roughness: 0.8
        })
      );

      body.position.y = 1.0;
      body.castShadow = true;
      obj.add(body);

      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#c58e6a' })
      );

      head.position.y = 1.9;
      obj.add(head);

      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 6),
        new THREE.MeshBasicMaterial({
          color: player.color || '#65e0c0'
        })
      );

      marker.position.y = 2.35;
      obj.add(marker);

      obj.userData.target = new THREE.Vector3(
        Number(player.x) || 0,
        Number(player.y) || 0,
        Number(player.z) || 0
      );

      obj.userData.targetYaw = Number(player.yaw) || 0;

      this.scene.add(obj);
      this.remote.set(player.id, obj);
    }

    obj.userData.target.set(
      Number(player.x) || 0,
      Number(player.y) || 0,
      Number(player.z) || 0
    );

    obj.userData.targetYaw = Number(player.yaw) || 0;
    obj.userData.name = player.name || 'Player';
  }

  renderRemote(dt) {
    for (const obj of this.remote.values()) {
      obj.position.lerp(
        obj.userData.target,
        1 - Math.pow(0.001, dt)
      );

      obj.rotation.y = THREE.MathUtils.lerp(
        obj.rotation.y,
        obj.userData.targetYaw,
        Math.min(1, dt * 10)
      );
    }
  }

  remove(id) {
    const obj = this.remote.get(id);

    if (obj) {
      this.scene.remove(obj);
      this.remote.delete(id);
    }
  }

  clearRemote() {
    for (const id of this.remote.keys()) {
      this.remove(id);
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }

    this.clearRemote();
    this.setStatus('Not connected');
  }
}
