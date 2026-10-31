window.addEventListener("load", () => {
  const canvas = document.getElementById("renderCanvas");
  const touchDevice = window.matchMedia("(pointer: coarse)").matches ||
    (navigator.maxTouchPoints > 0 && window.innerWidth <= 900);
  if (touchDevice) document.body.classList.add("touch-device");
  const engine = new BABYLON.Engine(canvas, true, { stencil: true, antialias: true });
  const scene = new BABYLON.Scene(engine);
  scene.clearColor = new BABYLON.Color4(0.035, 0.055, 0.07, 1);
  scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.009;
  scene.fogColor = new BABYLON.Color3(0.035, 0.055, 0.07);
  scene.collisionsEnabled = false;

  const camera = new BABYLON.FreeCamera("fps-camera", new BABYLON.Vector3(0, 1.65, -12), scene);
  camera.minZ = 0.08;
  camera.fov = 1.05;
  camera.inertia = 0.12;
  camera.angularSensibility = 2500;
  camera.attachControl(canvas, true);
  if (touchDevice) camera.inputs.removeByType("FreeCameraTouchInput");

  const ambient = new BABYLON.HemisphericLight("arena-ambient", new BABYLON.Vector3(0, 1, 0), scene);
  ambient.intensity = 0.48;
  ambient.diffuse = new BABYLON.Color3(0.62, 0.78, 0.82);
  ambient.groundColor = new BABYLON.Color3(0.12, 0.16, 0.2);
  const keyLight = new BABYLON.PointLight("arena-key", new BABYLON.Vector3(0, 13, 0), scene);
  keyLight.intensity = 1.4;
  keyLight.range = 36;
  keyLight.diffuse = new BABYLON.Color3(0.35, 0.9, 0.82);

  const material = (name, color, emissive = 0) => {
    const result = new BABYLON.StandardMaterial(name, scene);
    result.diffuseColor = BABYLON.Color3.FromHexString(color);
    result.specularColor = new BABYLON.Color3(0.12, 0.16, 0.17);
    result.specularPower = 32;
    if (emissive) result.emissiveColor = result.diffuseColor.scale(emissive);
    return result;
  };
  const floorMaterial = material("arena-floor", "#17252a");
  const wallMaterial = material("arena-wall", "#243238");
  const coverMaterial = material("cover-material", "#35454a");
  const accentMaterial = material("accent-material", "#54f2d2", 0.18);
  const darkMaterial = material("dark-material", "#10191e");

  const ground = BABYLON.MeshBuilder.CreateGround("arena-ground", { width: 48, height: 48 }, scene);
  ground.material = floorMaterial;
  ground.receiveShadows = true;

  for (let i = -22; i <= 22; i += 2) {
    const major = i % 4 === 0;
    const color = major ? new BABYLON.Color3(0.12, 0.29, 0.29) : new BABYLON.Color3(0.075, 0.17, 0.18);
    const xLine = BABYLON.MeshBuilder.CreateLines(`grid-x-${i}`, {
      points: [new BABYLON.Vector3(i, 0.015, -22), new BABYLON.Vector3(i, 0.015, 22)]
    }, scene);
    xLine.color = color;
    const zLine = BABYLON.MeshBuilder.CreateLines(`grid-z-${i}`, {
      points: [new BABYLON.Vector3(-22, 0.015, i), new BABYLON.Vector3(22, 0.015, i)]
    }, scene);
    zLine.color = color;
  }

  const cover = [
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

  cover.forEach((item, index) => {
    const crate = BABYLON.MeshBuilder.CreateBox(`cover-${index}`, { width: item.w, height: item.h, depth: item.d }, scene);
    crate.position.set(item.x, item.h / 2, item.z);
    crate.material = coverMaterial;
    const trim = BABYLON.MeshBuilder.CreateBox(`cover-trim-${index}`, { width: item.w + 0.04, height: 0.07, depth: item.d + 0.04 }, scene);
    trim.position.set(item.x, item.h - 0.03, item.z);
    trim.material = index % 2 ? accentMaterial : darkMaterial;
    const face = BABYLON.MeshBuilder.CreateBox(`cover-face-${index}`, { width: Math.min(item.w * 0.64, 1.8), height: 0.08, depth: 0.025 }, scene);
    face.position.set(item.x, item.h * 0.56, item.z - item.d / 2 - 0.015);
    face.material = index % 2 ? darkMaterial : accentMaterial;
  });

  const wallDefs = [
    { x: 0, z: -24, w: 50, d: 2 },
    { x: 0, z: 24, w: 50, d: 2 },
    { x: -24, z: 0, w: 2, d: 50 },
    { x: 24, z: 0, w: 2, d: 50 }
  ];
  wallDefs.forEach((item, index) => {
    const wall = BABYLON.MeshBuilder.CreateBox(`perimeter-${index}`, { width: item.w, height: 5, depth: item.d }, scene);
    wall.position.set(item.x, 2.5, item.z);
    wall.material = wallMaterial;
    const strip = BABYLON.MeshBuilder.CreateBox(`perimeter-light-${index}`, { width: item.w || 0.08, height: 0.08, depth: item.d || 0.08 }, scene);
    strip.position.set(item.x, 4.1, item.z);
    strip.material = accentMaterial;
  });

  [-18, 18].forEach((x, index) => {
    const beacon = BABYLON.MeshBuilder.CreateCylinder(`beacon-${index}`, { height: 5.5, diameter: 0.48, tessellation: 8 }, scene);
    beacon.position.set(x, 2.75, index === 0 ? -18 : 18);
    beacon.material = darkMaterial;
    const cap = BABYLON.MeshBuilder.CreateSphere(`beacon-cap-${index}`, { diameter: 0.75, segments: 8 }, scene);
    cap.position.set(x, 5.6, index === 0 ? -18 : 18);
    cap.material = accentMaterial;
  });

  const viewWeapon = new BABYLON.TransformNode("view-weapon", scene);
  viewWeapon.parent = camera;
  viewWeapon.position.set(0.37, -0.34, 0.72);
  viewWeapon.rotation.set(-0.04, 0.02, -0.02);
  const gunBody = BABYLON.MeshBuilder.CreateBox("view-gun-body", { width: 0.16, height: 0.19, depth: 0.68 }, scene);
  gunBody.parent = viewWeapon;
  gunBody.position.set(0, 0, 0.1);
  gunBody.material = darkMaterial;
  const gunTop = BABYLON.MeshBuilder.CreateBox("view-gun-top", { width: 0.1, height: 0.075, depth: 0.48 }, scene);
  gunTop.parent = viewWeapon;
  gunTop.position.set(0, 0.12, 0.08);
  gunTop.material = accentMaterial;
  const gunGrip = BABYLON.MeshBuilder.CreateBox("view-gun-grip", { width: 0.11, height: 0.24, depth: 0.14 }, scene);
  gunGrip.parent = viewWeapon;
  gunGrip.position.set(0, -0.17, -0.12);
  gunGrip.rotation.x = -0.2;
  gunGrip.material = darkMaterial;

  const socket = io();
  const overlay = document.getElementById("startOverlay");
  const startButton = document.getElementById("startButton");
  const touchControls = document.getElementById("touchControls");
  const moveStick = document.getElementById("moveStick");
  const respawnNotice = document.getElementById("respawnNotice");
  const connectionDot = document.getElementById("connectionDot");
  const connectionText = document.getElementById("connectionText");
  const otherPlayers = new Map();
  const playerData = new Map();
  const keys = Object.create(null);
  let localId = null;
  let localAmmo = 12;
  let isDead = false;
  let isReloading = false;
  let mouseAimFallback = false;
  let touchPlaying = false;
  let touchMoveX = 0;
  let touchMoveY = 0;
  let aimPointerId = null;
  let aimLastX = 0;
  let aimLastY = 0;
  let lastShotAt = 0;
  let lastPositionAt = 0;
  let lastSentX = 0;
  let lastSentZ = 0;
  let moveClock = 0;
  let feedId = 0;

  const addPlayer = (id, data) => {
    playerData.set(id, { ...data, id });
    if (id === localId) {
      camera.position.set(data.x, 1.65, data.z);
      camera.rotation.y = data.yaw || 0;
      lastSentX = data.x;
      lastSentZ = data.z;
      return;
    }
    if (!otherPlayers.has(id)) otherPlayers.set(id, new Player(scene, id, data));
    const model = otherPlayers.get(id);
    model.setPosition(data.x, data.z);
    model.setRotation(data.yaw || 0);
    model.setAlive(data.hp > 0);
  };

  const updatePlayerCount = () => {
    document.getElementById("playerCount").textContent = String(Math.max(1, playerData.size));
  };

  const renderLeaderboard = () => {
    const rows = [...playerData.values()]
      .sort((a, b) => (b.kills || 0) - (a.kills || 0) || (a.deaths || 0) - (b.deaths || 0))
      .slice(0, 5);
    const container = document.getElementById("leaderboardRows");
    container.innerHTML = rows.length
      ? rows.map((item, index) => `<div class="leader-row"><span class="leader-rank">0${index + 1}</span><span class="leader-name${item.id === localId ? " self" : ""}">${escapeHtml(item.name || "Operator")}${item.id === localId ? " (YOU)" : ""}</span><span class="leader-score">${item.kills || 0}</span></div>`).join("")
      : '<div class="empty-leaderboard">Waiting for players...</div>';
  };

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  const updatePlayer = (data) => {
    if (!data || !data.id) return;
    const previous = playerData.get(data.id) || {};
    const merged = { ...previous, ...data };
    playerData.set(data.id, merged);
    if (data.id !== localId) addPlayer(data.id, merged);
    if (data.id === localId) {
      document.getElementById("killCount").textContent = String(merged.kills || 0);
      document.getElementById("deathCount").textContent = String(merged.deaths || 0);
      setHealth(merged.hp === undefined ? 100 : merged.hp);
    }
    updatePlayerCount();
    renderLeaderboard();
  };

  const setHealth = (health) => {
    const amount = Math.max(0, Math.min(100, health));
    document.getElementById("healthValue").textContent = String(amount);
    const bar = document.getElementById("healthBar");
    bar.style.width = `${amount}%`;
    bar.classList.toggle("low", amount <= 30);
  };

  const setAmmo = (amount) => {
    localAmmo = amount;
    document.getElementById("ammoValue").textContent = String(amount);
  };

  const isPlaying = () => document.pointerLockElement === canvas || mouseAimFallback || (touchDevice && touchPlaying);
  const updateTouchControls = () => touchControls.classList.toggle("active", touchDevice && touchPlaying && !isDead);

  const beginReload = () => {
    if (isDead || isReloading || localAmmo === 12 || !socket.connected) return;
    isReloading = true;
    document.getElementById("reloadLabel").classList.add("visible");
    socket.emit("reload");
  };

  const showFeed = (killerName, victimName, selfKill) => {
    const feed = document.getElementById("killFeed");
    const entry = document.createElement("div");
    entry.className = "kill-message";
    entry.innerHTML = `<span class="killer">${escapeHtml(killerName)}</span> <span>▸</span> <span class="victim">${escapeHtml(victimName)}</span>${selfKill ? " <span>◂ YOU</span>" : ""}`;
    feed.prepend(entry);
    while (feed.children.length > 4) feed.lastElementChild.remove();
    const thisFeedId = ++feedId;
    setTimeout(() => {
      if (thisFeedId <= feedId && entry.isConnected) entry.remove();
    }, 5000);
  };

  const makeTracer = (data) => {
    const points = [
      new BABYLON.Vector3(data.from.x, data.from.y, data.from.z),
      new BABYLON.Vector3(data.to.x, data.to.y, data.to.z)
    ];
    const tracer = BABYLON.MeshBuilder.CreateLines(`shot-${data.id || Date.now()}`, { points, updatable: false }, scene);
    tracer.color = data.hit ? new BABYLON.Color3(1, 0.48, 0.34) : new BABYLON.Color3(0.48, 1, 0.88);
    tracer.alpha = 0.86;
    setTimeout(() => tracer.dispose(), 115);
    if (data.shooterId === localId) {
      viewWeapon.position.z = 0.58;
      setTimeout(() => { viewWeapon.position.z = 0.72; }, 65);
    }
  };

  const fire = () => {
    if (!isPlaying() || isDead || isReloading) return;
    if (localAmmo <= 0) {
      beginReload();
      return;
    }
    const now = performance.now();
    if (now - lastShotAt < 175) return;
    lastShotAt = now;
    setAmmo(localAmmo - 1);
    const direction = camera.getDirection(BABYLON.Axis.Z).normalize();
    socket.emit("shoot", { direction: { x: direction.x, y: direction.y, z: direction.z } });
  };

  const requestPointerLock = () => {
    if (isDead) return;
    if (touchDevice) {
      touchPlaying = true;
      overlay.classList.add("hidden");
      updateTouchControls();
      return;
    }
    if (!canvas.requestPointerLock) {
      mouseAimFallback = true;
      overlay.classList.add("hidden");
      return;
    }
    const request = canvas.requestPointerLock();
    if (request && typeof request.catch === "function") {
      request.catch(() => {
        mouseAimFallback = true;
        overlay.classList.add("hidden");
      });
    }
    setTimeout(() => {
      if (document.pointerLockElement !== canvas && !isDead) {
        mouseAimFallback = true;
        overlay.classList.add("hidden");
      }
    }, 350);
  };

  startButton.addEventListener("click", requestPointerLock);
  canvas.addEventListener("mousedown", (event) => {
    if (event.button === 0) fire();
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  document.addEventListener("pointerlockchange", () => {
    const locked = document.pointerLockElement === canvas;
    if (locked) mouseAimFallback = false;
    overlay.classList.toggle("hidden", locked || mouseAimFallback);
    updateTouchControls();
    if (isDead) {
      overlay.classList.remove("hidden");
      startButton.disabled = true;
      startButton.querySelector("span").textContent = "RESPAWNING";
    } else {
      startButton.disabled = false;
      startButton.querySelector("span").textContent = localId ? "REDEPLOY TO ARENA" : "CONNECTING...";
    }
  });
  document.addEventListener("pointerlockerror", () => {
    if (isDead) return;
    mouseAimFallback = true;
    overlay.classList.add("hidden");
  });

  const resetMoveStick = () => {
    touchMoveX = 0;
    touchMoveY = 0;
    moveStick.style.setProperty("--stick-x", "0px");
    moveStick.style.setProperty("--stick-y", "0px");
  };
  const resetTouchInput = () => {
    resetMoveStick();
    keys.fire = false;
    keys.shift = false;
    document.getElementById("sprintButton").classList.remove("pressed");
  };
  let movePointerId = null;
  const updateMoveStick = (event) => {
    const bounds = moveStick.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const radius = bounds.width * 0.34;
    const dx = event.clientX - centerX;
    const dy = event.clientY - centerY;
    const distance = Math.min(Math.hypot(dx, dy), radius);
    const angle = Math.atan2(dy, dx);
    const stickX = Math.cos(angle) * distance;
    const stickY = Math.sin(angle) * distance;
    touchMoveX = stickX / radius;
    touchMoveY = stickY / radius;
    moveStick.style.setProperty("--stick-x", `${stickX}px`);
    moveStick.style.setProperty("--stick-y", `${stickY}px`);
  };
  moveStick.addEventListener("pointerdown", (event) => {
    if (!touchPlaying || isDead) return;
    event.preventDefault();
    movePointerId = event.pointerId;
    moveStick.setPointerCapture(event.pointerId);
    updateMoveStick(event);
  });
  moveStick.addEventListener("pointermove", (event) => {
    if (event.pointerId === movePointerId) updateMoveStick(event);
  });
  const endMove = (event) => {
    if (event.pointerId !== movePointerId) return;
    movePointerId = null;
    resetMoveStick();
  };
  moveStick.addEventListener("pointerup", endMove);
  moveStick.addEventListener("pointercancel", endMove);
  moveStick.addEventListener("lostpointercapture", endMove);

  canvas.addEventListener("pointerdown", (event) => {
    if (!touchDevice || !touchPlaying || isDead || event.pointerType !== "touch" || event.clientX < window.innerWidth * 0.42) return;
    event.preventDefault();
    aimPointerId = event.pointerId;
    aimLastX = event.clientX;
    aimLastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== aimPointerId) return;
    const dx = event.clientX - aimLastX;
    const dy = event.clientY - aimLastY;
    aimLastX = event.clientX;
    aimLastY = event.clientY;
    camera.rotation.y += dx * 0.006;
    camera.rotation.x = BABYLON.Scalar.Clamp(camera.rotation.x + dy * 0.006, -1.35, 1.35);
  });
  const endAim = (event) => {
    if (event.pointerId === aimPointerId) aimPointerId = null;
  };
  canvas.addEventListener("pointerup", endAim);
  canvas.addEventListener("pointercancel", endAim);
  canvas.addEventListener("lostpointercapture", endAim);

  document.getElementById("fireButton").addEventListener("pointerdown", (event) => {
    if (!touchPlaying || isDead) return;
    event.preventDefault();
    keys.fire = true;
    fire();
  });
  const releaseFire = () => { keys.fire = false; };
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((eventName) => {
    document.getElementById("fireButton").addEventListener(eventName, releaseFire);
  });
  document.getElementById("reloadButton").addEventListener("pointerdown", (event) => {
    if (!touchPlaying || isDead) return;
    event.preventDefault();
    beginReload();
  });
  const sprintButton = document.getElementById("sprintButton");
  sprintButton.addEventListener("pointerdown", (event) => {
    if (!touchPlaying || isDead) return;
    event.preventDefault();
    keys.shift = true;
    sprintButton.classList.add("pressed");
    sprintButton.setPointerCapture(event.pointerId);
  });
  const releaseSprint = () => {
    keys.shift = false;
    sprintButton.classList.remove("pressed");
  };
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((eventName) => {
    sprintButton.addEventListener(eventName, releaseSprint);
  });

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    keys[key] = true;
    if (["w", "a", "s", "d", " "].includes(key)) event.preventDefault();
    if (key === "r" && !event.repeat) beginReload();
    if (key === "escape") {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      else if (mouseAimFallback) {
        mouseAimFallback = false;
        overlay.classList.remove("hidden");
        startButton.disabled = false;
        startButton.querySelector("span").textContent = "REDEPLOY TO ARENA";
      }
    }
  });
  window.addEventListener("keyup", (event) => { keys[event.key.toLowerCase()] = false; });
  window.addEventListener("blur", () => { Object.keys(keys).forEach((key) => { keys[key] = false; }); resetTouchInput(); });

  socket.on("connect", () => {
    connectionDot.classList.add("connected");
    connectionText.textContent = "ONLINE";
  });
  socket.on("disconnect", () => {
    connectionDot.classList.remove("connected");
    connectionText.textContent = "RECONNECTING";
  });
  socket.on("gameState", (state) => {
    localId = state.id;
    playerData.clear();
    otherPlayers.forEach((player) => player.dispose());
    otherPlayers.clear();
    Object.entries(state.players).forEach(([id, data]) => addPlayer(id, data));
    const ownData = state.players[localId];
    if (ownData) {
      updatePlayer(ownData);
      setAmmo(ownData.ammo === undefined ? 12 : ownData.ammo);
      if (ownData.reloading) beginReload();
    }
    startButton.querySelector("span").textContent = "DEPLOY TO ARENA";
    startButton.disabled = false;
  });
  socket.on("playerConnected", (data) => {
    addPlayer(data.id, data);
    updatePlayer(data);
  });
  socket.on("playerUpdate", updatePlayer);
  socket.on("playerLeft", (id) => {
    const player = otherPlayers.get(id);
    if (player) player.dispose();
    otherPlayers.delete(id);
    playerData.delete(id);
    updatePlayerCount();
    renderLeaderboard();
  });
  socket.on("shotFired", makeTracer);
  socket.on("shotResult", (result) => {
    if (!result.hit) return;
    const marker = document.getElementById("hitMarker");
    marker.classList.add("active");
    setTimeout(() => marker.classList.remove("active"), 130);
  });
  socket.on("damageTaken", (data) => setHealth(data.hp));
  socket.on("ammoUpdate", (data) => {
    setAmmo(data.ammo);
    if (!data.reloading) {
      isReloading = false;
      document.getElementById("reloadLabel").classList.remove("visible");
    }
  });
  socket.on("reloadStarted", () => {
    isReloading = true;
    document.getElementById("reloadLabel").classList.add("visible");
  });
  socket.on("elimination", (data) => {
    showFeed(data.killerName, data.victimName, data.killerId === localId);
  });
  socket.on("playerDied", (data) => {
    isDead = true;
    mouseAimFallback = false;
    touchPlaying = false;
    resetTouchInput();
    updateTouchControls();
    isReloading = false;
    setHealth(0);
    respawnNotice.textContent = "ELIMINATED  /  RESPAWNING IN 3 SECONDS";
    document.exitPointerLock();
    overlay.classList.remove("hidden");
    startButton.disabled = true;
    startButton.querySelector("span").textContent = "RESPAWNING";
    setTimeout(() => { if (isDead) respawnNotice.textContent = "AWAITING REDEPLOYMENT"; }, data.respawnIn || 3000);
  });
  socket.on("playerRespawned", (data) => {
    if (data.id === localId) {
      isDead = false;
      camera.position.set(data.x, 1.65, data.z);
      setHealth(100);
      setAmmo(12);
      respawnNotice.textContent = "";
      startButton.disabled = false;
      startButton.querySelector("span").textContent = "REDEPLOY TO ARENA";
      overlay.classList.remove("hidden");
      updateTouchControls();
    } else {
      addPlayer(data.id, data);
    }
  });

  const collidesWithCover = (x, z) => cover.some((item) =>
    Math.abs(x - item.x) < item.w / 2 + 0.42 && Math.abs(z - item.z) < item.d / 2 + 0.42
  );

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    const now = performance.now();
    if (!isDead && isPlaying()) {
      const forward = camera.getDirection(BABYLON.Axis.Z);
      const right = camera.getDirection(BABYLON.Axis.X);
      forward.y = 0;
      right.y = 0;
      forward.normalize();
      right.normalize();
      let moveX = 0;
      let moveZ = 0;
      const forwardInput = (keys.w ? 1 : 0) - (keys.s ? 1 : 0) - touchMoveY;
      const strafeInput = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + touchMoveX;
      moveX += forward.x * forwardInput + right.x * strafeInput;
      moveZ += forward.z * forwardInput + right.z * strafeInput;
      if (keys.fire) fire();
      const magnitude = Math.hypot(moveX, moveZ);
      if (magnitude > 0) {
        const speed = keys.shift ? 9.5 : 6.4;
        const nextX = BABYLON.Scalar.Clamp(camera.position.x + (moveX / magnitude) * speed * dt, -21.4, 21.4);
        const nextZ = BABYLON.Scalar.Clamp(camera.position.z + (moveZ / magnitude) * speed * dt, -21.4, 21.4);
        if (!collidesWithCover(nextX, camera.position.z)) camera.position.x = nextX;
        if (!collidesWithCover(camera.position.x, nextZ)) camera.position.z = nextZ;
        moveClock += dt * (keys.shift ? 15 : 10);
        camera.position.y = 1.65 + Math.sin(moveClock) * 0.025;
      } else {
        camera.position.y += (1.65 - camera.position.y) * Math.min(dt * 8, 1);
      }

      if (now - lastPositionAt > 80) {
        lastPositionAt = now;
        const x = Number(camera.position.x.toFixed(3));
        const z = Number(camera.position.z.toFixed(3));
        if (Math.abs(x - lastSentX) > 0.01 || Math.abs(z - lastSentZ) > 0.01) {
          socket.emit("playerPosition", { x, z, yaw: camera.rotation.y });
          lastSentX = x;
          lastSentZ = z;
        }
      }
    }
  });

  engine.runRenderLoop(() => scene.render());
  window.addEventListener("resize", () => engine.resize());
});
