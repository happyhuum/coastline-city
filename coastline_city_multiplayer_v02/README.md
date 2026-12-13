# Coastline City — Multiplayer Browser Prototype

## Requirements
- Node.js 18 or newer.
- Modern browser with WebGL 2.
- Internet connection on first load for Three.js CDN.

## Start the multiplayer server
Open a terminal in this folder and run:

```bash
npm install
npm start
```

Then open `http://localhost:8080` in your browser.

The Node server serves the game and its WebSocket multiplayer endpoint on port 8080.

## Play with another device on the same Wi-Fi
1. On your Linux/Windows computer, run `npm install` and `npm start`.
2. Find the computer's local IP address (`hostname -I` on Linux).
3. On the second device, open `http://COMPUTER-IP:8080`.
4. Enter a player name. Leave the room code blank to create a room.
5. Share the room code with the other player. They enter that code and press Create / Join Room.

Both devices must be able to reach the host computer on TCP port 8080. Allow it through the firewall if necessary.

## Controls
- WASD: move / drive
- Shift: sprint
- Space: jump
- F: enter or exit the red car
- Mouse: camera
- Esc: pause
- Touch devices: left joystick, right-side camera drag, action buttons

## Multiplayer prototype scope
- Room creation and joining by room code.
- Up to 10 players per room.
- Live player position and rotation updates.
- Remote player avatars and player list.
- Disconnect cleanup.
- Same server works for Android, Windows and Linux browsers.

This is an early multiplayer prototype. It does not yet synchronize remote vehicles, combat, NPCs, missions, inventory or persistent accounts. It is intended for LAN testing; public internet play requires hosting this server on an internet-accessible machine with HTTPS/WSS and appropriate security hardening.
