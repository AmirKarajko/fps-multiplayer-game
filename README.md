# Neon Frontline
Neon Frontline is a browser-based 3D multiplayer first-person shooter built with Babylon.js and Socket.IO. Players join the same free-for-all arena, fight using server-checked hits, and compete on the live leaderboard.

## How to run
```
npm install express socket.io
npm run start
```
Open [http://localhost:3000](http://localhost:3000) in one or more browser tabs. Dependencies are installed with `npm install`.

## Controls
- **W / A / S / D** — move
- **Mouse** — aim
- **Left click** — fire
- **1–5** — switch weapons; use the **< / >** arrows to cycle through the loadout
- **R** — reload
- **Shift** — sprint
- **Escape** — release the mouse; click **Redeploy to Arena** to resume
- **Touch devices** — left stick to move, drag the right side to aim, use the **< / >** arrows to change weapons, and tap the fire, reload, and sprint buttons

The server runs on port `3000` by default. Set the `PORT` environment variable to use another port.
