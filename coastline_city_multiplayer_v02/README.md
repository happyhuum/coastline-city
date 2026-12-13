# COASTLINE CITY — COMPLETE ISLAND MULTIPLAYER GAME

This ZIP contains the complete deployable project, not just changed frontend files.

## Included files

- `index.html` — game page and interface
- `style.css` — graphics/UI styling and mobile layout
- `src/main.js` — 3D island, player movement, vehicles, map and game loop
- `src/multiplayer.js` — browser multiplayer client
- `server.js` — Node.js HTTP + WebSocket multiplayer server
- `package.json` — dependencies and Render start command
- `assets/island-map-reference.webp` — supplied island map image
- `README.md` — these instructions

## Deploy on Render

Create a **Web Service** connected to your GitHub repository.

Use these settings:
- Language: `Node`
- Branch: `main`
- Root Directory: `coastline_city_multiplayer_v02` (if you upload this folder into the existing repository structure)
- Build Command: `npm install`
- Start Command: `npm start`
- Instance: Free (if available)

Render provides the `PORT` environment variable automatically. The server listens on that port and serves the game and WebSocket connection from the same URL.

## Replace the entire project folder in GitHub

1. Download and extract this ZIP.
2. Open the extracted `coastline_city_multiplayer_v02` folder.
3. Replace the contents of the matching folder in your GitHub repository with ALL files and folders from this ZIP.
4. Make sure `.git` is not deleted if using Git locally; do not upload a `.git` folder from this ZIP (there is none).
5. Commit the replacement to the `main` branch.
6. Render should deploy automatically.

If instead you put all project files at the repository root, change Render's Root Directory to blank before deploying.

## Play with friends

1. Open your Render website URL on each device.
2. Enter a player name.
3. One player leaves Room code blank and presses CREATE / JOIN ROOM.
4. Share the generated room code with friends.
5. Friends enter that code and press CREATE / JOIN ROOM.

The server supports up to 10 players per room. Multiplayer syncs player position, rotation and whether the player is driving. This prototype does not yet synchronize vehicle positions as separate shared objects, combat, NPCs, missions, accounts or saved progress.

## Controls

Desktop:
- WASD — move / drive
- Shift — sprint
- Space — jump
- F — enter or exit the nearby car
- Mouse — camera
- M — open / close map
- Esc — close map or pause

Mobile:
- Left joystick — move
- Drag right side — camera
- Buttons — jump, run, enter car, map

## Notes

- Three.js is loaded from jsDelivr, so players need internet access.
- This is an early playable prototype. The island terrain is procedural and inspired by the supplied map; it is not a precise 3D conversion of every road in the reference.
- Low-end devices should use Low graphics quality.
