const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const players = new Map();
const PORT = Number(process.env.PORT) || 3000;
const ARENA_LIMIT = 21.4;
const SHOT_RANGE = 70;
const RELOAD_TIME = 1300;
const RESPAWN_TIME = 3000;
const COLORS = ["#54f2d2", "#ff775f", "#83a7ff", "#f7c95e", "#c18cff", "#6ae083"];
const COVER = [
  { x: -8, z: -7, w: 4, d: 2, h: 2 },
  { x: 8, z: -7, w: 4, d: 2, h: 2 },
  { x: -8, z: 7, w: 4, d: 2, h: 2 },
  { x: 8, z: 7, w: 4, d: 2, h: 2 },
  { x: 0, z: -10, w: 2, d: 3, h: 2.6 },
  { x: 0, z: 10, w: 2, d: 3, h: 2.6 },
  { x: -12, z: 0, w: 2, d: 4, h: 2.2 },
  { x: 12, z: 0, w: 2, d: 4, h: 2.2 },
  { x: -4, z: 0, w: 3, d: 2, h: 1.6 },
  { x: 4, z: 0, w: 3, d: 2, h: 1.6 }
];

app.use(express.static("public"));

const publicPlayer = (player) => ({
  id: player.id,
  name: player.name,
  x: player.x,
  z: player.z,
  yaw: player.yaw,
  hp: player.hp,
  kills: player.kills,
  deaths: player.deaths,
  color: player.color
});

const findSpawn = () => {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const x = Math.round((Math.random() * 30 - 15) * 10) / 10;
    const z = Math.round((Math.random() * 30 - 15) * 10) / 10;
    const blocked = COVER.some((item) =>
      Math.abs(x - item.x) < item.w / 2 + 1.2 && Math.abs(z - item.z) < item.d / 2 + 1.2
    );
    if (!blocked) return { x, z };
  }
  return { x: -16, z: -16 };
};

const rayBoxDistance = (origin, direction, box, maxDistance) => {
  const bounds = [
    [box.x - box.w / 2, box.x + box.w / 2, origin.x, direction.x],
    [0, box.h, origin.y, direction.y],
    [box.z - box.d / 2, box.z + box.d / 2, origin.z, direction.z]
  ];
  let near = 0;
  let far = maxDistance;
  for (const [minimum, maximum, start, delta] of bounds) {
    if (Math.abs(delta) < 1e-8) {
      if (start < minimum || start > maximum) return null;
      continue;
    }
    let first = (minimum - start) / delta;
    let second = (maximum - start) / delta;
    if (first > second) [first, second] = [second, first];
    near = Math.max(near, first);
    far = Math.min(far, second);
    if (near > far) return null;
  }
  return near <= maxDistance ? near : null;
};

const raySphereHit = (origin, direction, center, radius, maxDistance) => {
  const offset = { x: center.x - origin.x, y: center.y - origin.y, z: center.z - origin.z };
  const distanceAlongRay = offset.x * direction.x + offset.y * direction.y + offset.z * direction.z;
  if (distanceAlongRay < 0 || distanceAlongRay > maxDistance) return null;
  const closest = {
    x: origin.x + direction.x * distanceAlongRay,
    y: origin.y + direction.y * distanceAlongRay,
    z: origin.z + direction.z * distanceAlongRay
  };
  const dx = closest.x - center.x;
  const dy = closest.y - center.y;
  const dz = closest.z - center.z;
  if (dx * dx + dy * dy + dz * dz > radius * radius) return null;
  const halfChord = Math.sqrt(Math.max(0, radius * radius - dx * dx - dy * dy - dz * dz));
  const hitDistance = Math.max(0, distanceAlongRay - halfChord);
  if (hitDistance > maxDistance) return null;
  return {
    distance: hitDistance,
    point: {
      x: origin.x + direction.x * hitDistance,
      y: origin.y + direction.y * hitDistance,
      z: origin.z + direction.z * hitDistance
    }
  };
};

io.on("connection", (socket) => {
  const spawn = findSpawn();
  const player = {
    id: socket.id,
    socket,
    name: `Operator-${socket.id.slice(-4)}`,
    x: spawn.x,
    z: spawn.z,
    yaw: 0,
    hp: 100,
    kills: 0,
    deaths: 0,
    ammo: 12,
    reloading: false,
    lastShotAt: 0,
    lastPositionAt: Date.now(),
    color: COLORS[players.size % COLORS.length]
  };
  players.set(socket.id, player);

  const snapshot = {};
  for (const current of players.values()) snapshot[current.id] = publicPlayer(current);
  snapshot[player.id] = { ...publicPlayer(player), ammo: player.ammo, reloading: player.reloading };
  socket.emit("gameState", { id: socket.id, players: snapshot });
  socket.broadcast.emit("playerConnected", publicPlayer(player));
  console.log("Player joined:", socket.id);

  socket.on("playerPosition", (data) => {
    if (!data || !Number.isFinite(data.x) || !Number.isFinite(data.z) || !Number.isFinite(data.yaw) || player.hp <= 0) return;
    const now = Date.now();
    const elapsed = Math.max(0.01, (now - player.lastPositionAt) / 1000);
    player.lastPositionAt = now;
    let nextX = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, data.x));
    let nextZ = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, data.z));
    const deltaX = nextX - player.x;
    const deltaZ = nextZ - player.z;
    const distance = Math.hypot(deltaX, deltaZ);
    const maxDistance = 11 * elapsed + 0.35;
    if (distance > maxDistance) {
      nextX = player.x + (deltaX / distance) * maxDistance;
      nextZ = player.z + (deltaZ / distance) * maxDistance;
    }
    player.x = nextX;
    player.z = nextZ;
    player.yaw = Math.atan2(Math.sin(data.yaw), Math.cos(data.yaw));
    socket.broadcast.emit("playerUpdate", publicPlayer(player));
  });

  socket.on("shoot", (data) => {
    if (player.hp <= 0 || player.reloading || player.ammo <= 0) return;
    const now = Date.now();
    if (now - player.lastShotAt < 165) return;
    if (!data || !data.direction) return;
    const direction = data.direction;
    if (!Number.isFinite(direction.x) || !Number.isFinite(direction.y) || !Number.isFinite(direction.z)) return;
    const magnitude = Math.hypot(direction.x, direction.y, direction.z);
    if (magnitude < 0.9 || magnitude > 1.1) return;

    player.lastShotAt = now;
    player.ammo -= 1;
    socket.emit("ammoUpdate", { ammo: player.ammo, reloading: false });

    const normalized = {
      x: direction.x / magnitude,
      y: direction.y / magnitude,
      z: direction.z / magnitude
    };
    const origin = { x: player.x, y: 1.65, z: player.z };
    let target = null;
    let targetHit = null;
    let targetIsHeadshot = false;

    for (const candidate of players.values()) {
      if (candidate.id === player.id || candidate.hp <= 0) continue;
      const bodyHit = raySphereHit(origin, normalized, { x: candidate.x, y: 1.02, z: candidate.z }, 0.62, SHOT_RANGE);
      const headHit = raySphereHit(origin, normalized, { x: candidate.x, y: 1.78, z: candidate.z }, 0.27, SHOT_RANGE);
      let candidateHit = bodyHit;
      let headshot = false;
      if (headHit && (!bodyHit || headHit.distance < bodyHit.distance)) {
        candidateHit = headHit;
        headshot = true;
      }
      if (!candidateHit) continue;
      const blocked = COVER.some((box) => {
        const distance = rayBoxDistance(origin, normalized, box, candidateHit.distance);
        return distance !== null && distance < candidateHit.distance - 0.04;
      });
      if (!blocked && (!targetHit || candidateHit.distance < targetHit.distance)) {
        target = candidate;
        targetHit = candidateHit;
        targetIsHeadshot = headshot;
      }
    }

    let end = {
      x: origin.x + normalized.x * SHOT_RANGE,
      y: origin.y + normalized.y * SHOT_RANGE,
      z: origin.z + normalized.z * SHOT_RANGE
    };
    if (targetHit) end = targetHit.point;
    io.emit("shotFired", {
      id: `${socket.id}-${now}`,
      shooterId: player.id,
      from: origin,
      to: end,
      hit: Boolean(target)
    });
    socket.emit("shotResult", { hit: Boolean(target) });

    if (target) {
      target.hp = Math.max(0, target.hp - (targetIsHeadshot ? 50 : 34));
      target.socket.emit("damageTaken", { hp: target.hp, attacker: player.id });
      io.emit("playerUpdate", publicPlayer(target));
      if (target.hp === 0) {
        target.deaths += 1;
        player.kills += 1;
        io.emit("elimination", {
          killerId: player.id,
          killerName: player.name,
          victimId: target.id,
          victimName: target.name
        });
        io.emit("playerUpdate", publicPlayer(target));
        io.emit("playerUpdate", publicPlayer(player));
        target.socket.emit("playerDied", { respawnIn: RESPAWN_TIME });
        setTimeout(() => {
          if (players.get(target.id) !== target) return;
          const nextSpawn = findSpawn();
          target.x = nextSpawn.x;
          target.z = nextSpawn.z;
          target.hp = 100;
          target.ammo = 12;
          target.reloading = false;
          io.emit("playerRespawned", { ...publicPlayer(target), id: target.id });
          target.socket.emit("ammoUpdate", { ammo: target.ammo, reloading: false });
        }, RESPAWN_TIME);
      }
    }
  });

  socket.on("reload", () => {
    if (player.hp <= 0 || player.reloading || player.ammo === 12) return;
    player.reloading = true;
    socket.emit("reloadStarted");
    setTimeout(() => {
      if (players.get(player.id) !== player || !player.reloading) return;
      player.ammo = 12;
      player.reloading = false;
      socket.emit("ammoUpdate", { ammo: player.ammo, reloading: false });
    }, RELOAD_TIME);
  });

  socket.on("disconnect", () => {
    players.delete(socket.id);
    socket.broadcast.emit("playerLeft", socket.id);
    console.log("Player left:", socket.id);
  });
});

server.listen(PORT, () => {
  console.log(`Neon Frontline is live at http://localhost:${PORT}`);
});
