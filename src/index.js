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
const RESPAWN_TIME = 3000;
const WEAPONS = {
  rifle: { capacity: 30, interval: 115, reloadTime: 1350, range: SHOT_RANGE, damage: 22, headDamage: 40 },
  shotgun: { capacity: 8, interval: 650, reloadTime: 1550, range: 24, pellets: 7, damage: 14, headDamage: 18 },
  pistol: { capacity: 15, interval: 300, reloadTime: 1000, range: 55, damage: 32, headDamage: 48 },
  knife: { capacity: Infinity, interval: 550, range: 2.7, damage: 34, headDamage: 34 },
  grenade: { capacity: 3, interval: 700, radius: 6.5, damage: 90, fuseTime: 1300, throwRange: 10 }
};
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
  color: player.color,
  weapon: player.weapon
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

const initialAmmo = () => ({
  rifle: WEAPONS.rifle.capacity,
  shotgun: WEAPONS.shotgun.capacity,
  pistol: WEAPONS.pistol.capacity,
  knife: 0,
  grenade: WEAPONS.grenade.capacity
});

const sendAmmoUpdate = (player) => {
  player.socket.emit("ammoUpdate", {
    ammo: player.ammo[player.weapon],
    weapon: player.weapon,
    ammoByWeapon: player.ammo,
    reloading: player.reloading
  });
};

const damagePlayer = (attacker, target, damage) => {
  if (target.hp <= 0 || !players.has(target.id)) return;
  target.hp = Math.max(0, target.hp - damage);
  target.socket.emit("damageTaken", { hp: target.hp, attacker: attacker.id });
  io.emit("playerUpdate", publicPlayer(target));
  if (target.hp > 0) return;

  target.deaths += 1;
  attacker.kills += 1;
  io.emit("elimination", {
    killerId: attacker.id,
    killerName: attacker.name,
    victimId: target.id,
    victimName: target.name
  });
  io.emit("playerUpdate", publicPlayer(target));
  io.emit("playerUpdate", publicPlayer(attacker));
  target.socket.emit("playerDied", { respawnIn: RESPAWN_TIME });
  setTimeout(() => {
    if (players.get(target.id) !== target) return;
    const nextSpawn = findSpawn();
    target.x = nextSpawn.x;
    target.z = nextSpawn.z;
    target.hp = 100;
    target.ammo = initialAmmo();
    target.weapon = "rifle";
    target.reloading = false;
    target.reloadToken += 1;
    io.emit("playerRespawned", { ...publicPlayer(target), id: target.id });
    sendAmmoUpdate(target);
  }, RESPAWN_TIME);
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

const traceShot = (origin, direction, range, shooterId) => {
  let target = null;
  let targetHit = null;
  let targetIsHeadshot = false;
  for (const candidate of players.values()) {
    if (candidate.id === shooterId || candidate.hp <= 0) continue;
    const bodyHit = raySphereHit(origin, direction, { x: candidate.x, y: 1.02, z: candidate.z }, 0.62, range);
    const headHit = raySphereHit(origin, direction, { x: candidate.x, y: 1.78, z: candidate.z }, 0.27, range);
    let candidateHit = bodyHit;
    let headshot = false;
    if (headHit && (!bodyHit || headHit.distance < bodyHit.distance)) {
      candidateHit = headHit;
      headshot = true;
    }
    if (!candidateHit) continue;
    const blocked = COVER.some((box) => {
      const distance = rayBoxDistance(origin, direction, box, candidateHit.distance);
      return distance !== null && distance < candidateHit.distance - 0.04;
    });
    if (!blocked && (!targetHit || candidateHit.distance < targetHit.distance)) {
      target = candidate;
      targetHit = candidateHit;
      targetIsHeadshot = headshot;
    }
  }
  return { target, targetHit, targetIsHeadshot };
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
    ammo: initialAmmo(),
    weapon: "rifle",
    reloading: false,
    reloadToken: 0,
    lastShotAt: 0,
    lastPositionAt: Date.now(),
    color: COLORS[players.size % COLORS.length]
  };
  players.set(socket.id, player);

  const snapshot = {};
  for (const current of players.values()) snapshot[current.id] = publicPlayer(current);
  snapshot[player.id] = {
    ...publicPlayer(player),
    ammo: player.ammo[player.weapon],
    ammoByWeapon: player.ammo,
    reloading: player.reloading
  };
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

  socket.on("selectWeapon", (weapon) => {
    if (!Object.prototype.hasOwnProperty.call(WEAPONS, weapon) || player.hp <= 0) return;
    if (player.weapon === weapon) return;
    player.weapon = weapon;
    player.reloading = false;
    player.reloadToken += 1;
    socket.emit("weaponUpdate", {
      weapon: player.weapon,
      ammo: player.ammo[player.weapon],
      ammoByWeapon: player.ammo,
      reloading: player.reloading
    });
    socket.broadcast.emit("playerUpdate", publicPlayer(player));
  });

  socket.on("shoot", (data) => {
    const weapon = WEAPONS[player.weapon];
    if (player.hp <= 0 || player.reloading ||
      (player.weapon !== "knife" && player.weapon !== "grenade" && player.ammo[player.weapon] <= 0)) return;
    const now = Date.now();
    if (now - player.lastShotAt < weapon.interval) return;
    if (!data || !data.direction) return;
    const direction = data.direction;
    if (!Number.isFinite(direction.x) || !Number.isFinite(direction.y) || !Number.isFinite(direction.z)) return;
    const magnitude = Math.hypot(direction.x, direction.y, direction.z);
    if (magnitude < 0.9 || magnitude > 1.1) return;

    player.lastShotAt = now;
    if (player.weapon !== "knife" && player.weapon !== "grenade") player.ammo[player.weapon] -= 1;
    sendAmmoUpdate(player);

    const normalized = {
      x: direction.x / magnitude,
      y: direction.y / magnitude,
      z: direction.z / magnitude
    };
    const origin = { x: player.x, y: 1.65, z: player.z };
    const hits = new Map();
    if (player.weapon === "knife") {
      const horizontalMagnitude = Math.hypot(normalized.x, normalized.z);
      if (horizontalMagnitude > 1e-6) {
        const facingX = normalized.x / horizontalMagnitude;
        const facingZ = normalized.z / horizontalMagnitude;
        let closestDistance = weapon.range;
        for (const candidate of players.values()) {
          if (candidate.id === player.id || candidate.hp <= 0) continue;
          const dx = candidate.x - player.x;
          const dz = candidate.z - player.z;
          const distance = Math.hypot(dx, dz);
          if (distance > closestDistance || distance < 1e-6) continue;
          const forward = dx * facingX + dz * facingZ;
          const lateral = Math.abs(dx * facingZ - dz * facingX);
          if (forward <= 0 || lateral > 0.55 + distance * 0.18) continue;
          const directionToTarget = { x: dx / distance, y: 0, z: dz / distance };
          const meleeOrigin = { x: player.x, y: 1.02, z: player.z };
          const blocked = COVER.some((box) => {
            const obstacleDistance = rayBoxDistance(meleeOrigin, directionToTarget, box, distance);
            return obstacleDistance !== null && obstacleDistance < distance - 0.25;
          });
          if (!blocked) {
            closestDistance = distance;
            hits.clear();
            hits.set(candidate, weapon.damage);
          }
        }
      }
    } else if (player.weapon !== "grenade") {
      const pelletCount = weapon.pellets || 1;
      for (let pellet = 0; pellet < pelletCount; pellet += 1) {
        const spread = player.weapon === "shotgun" && pellet > 0 ? 0.07 : 0;
        const pelletDirection = {
          x: normalized.x + (Math.random() - 0.5) * spread,
          y: normalized.y + (Math.random() - 0.5) * spread,
          z: normalized.z + (Math.random() - 0.5) * spread
        };
        const pelletMagnitude = Math.hypot(pelletDirection.x, pelletDirection.y, pelletDirection.z);
        pelletDirection.x /= pelletMagnitude;
        pelletDirection.y /= pelletMagnitude;
        pelletDirection.z /= pelletMagnitude;
        const hit = traceShot(origin, pelletDirection, weapon.range, player.id);
        if (hit.target) {
          const damage = hit.targetIsHeadshot ? weapon.headDamage : weapon.damage;
          hits.set(hit.target, (hits.get(hit.target) || 0) + damage);
        }
      }
    }

    if (player.weapon === "grenade") {
      const to = {
        x: Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, player.x + normalized.x * weapon.throwRange)),
        y: Math.max(0.35, origin.y + normalized.y * weapon.throwRange),
        z: Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, player.z + normalized.z * weapon.throwRange))
      };
      const grenadeId = `${socket.id}-${now}`;
      io.emit("grenadeThrown", {
        id: grenadeId,
        shooterId: player.id,
        from: origin,
        to,
        fuseTime: weapon.fuseTime
      });
      setTimeout(() => {
        if (!players.has(player.id)) return;
        io.emit("grenadeExploded", { id: grenadeId, position: to, radius: weapon.radius });
        for (const target of players.values()) {
          if (target.hp <= 0) continue;
          const distance = Math.hypot(target.x - to.x, 1.1 - to.y, target.z - to.z);
          if (distance > weapon.radius) continue;
          const damage = Math.round(weapon.damage * (1 - 0.7 * distance / weapon.radius));
          damagePlayer(player, target, damage);
        }
      }, weapon.fuseTime);
    } else {
      let end = {
        x: origin.x + normalized.x * weapon.range,
        y: origin.y + normalized.y * weapon.range,
        z: origin.z + normalized.z * weapon.range
      };
      const firstHit = traceShot(origin, normalized, weapon.range, player.id);
      if (firstHit.targetHit) end = firstHit.targetHit.point;
      io.emit("shotFired", {
        id: `${socket.id}-${now}`,
        shooterId: player.id,
        weapon: player.weapon,
        from: origin,
        to: end,
        hit: hits.size > 0
      });
      socket.emit("shotResult", { hit: hits.size > 0 });
    }
    hits.forEach((damage, target) => damagePlayer(player, target, damage));
  });

  socket.on("reload", () => {
    const weapon = WEAPONS[player.weapon];
    if (!weapon.reloadTime || player.hp <= 0 || player.reloading ||
      player.ammo[player.weapon] === weapon.capacity) return;
    player.reloading = true;
    const reloadToken = ++player.reloadToken;
    socket.emit("reloadStarted");
    setTimeout(() => {
      if (players.get(player.id) !== player || !player.reloading || player.reloadToken !== reloadToken) return;
      player.ammo[player.weapon] = weapon.capacity;
      player.reloading = false;
      sendAmmoUpdate(player);
    }, weapon.reloadTime);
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
