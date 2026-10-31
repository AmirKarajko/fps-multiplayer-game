class Player {
  constructor(scene, id, data, isLocal = false) {
    this.id = id;
    this.isLocal = isLocal;
    this.root = new BABYLON.TransformNode(`player-${id}`, scene);
    this.root.position.set(data.x || 0, 0, data.z || 0);
    this.material = new BABYLON.StandardMaterial(`player-material-${id}`, scene);
    this.material.diffuseColor = BABYLON.Color3.FromHexString(data.color || "#ff775f");
    this.material.emissiveColor = this.material.diffuseColor.scale(0.025);
    this.material.specularColor = new BABYLON.Color3(0.12, 0.15, 0.16);
    this.material.specularPower = 32;
    this.darkMaterial = new BABYLON.StandardMaterial(`player-dark-${id}`, scene);
    this.darkMaterial.diffuseColor = new BABYLON.Color3(0.075, 0.11, 0.13);
    this.darkMaterial.specularColor = new BABYLON.Color3(0.1, 0.13, 0.14);
    this.darkMaterial.specularPower = 24;

    this.torso = BABYLON.MeshBuilder.CreateBox(`torso-${id}`, { width: 0.78, height: 0.95, depth: 0.42 }, scene);
    this.torso.position.y = 1.05;
    this.torso.material = this.material;
    this.torso.parent = this.root;

    this.head = BABYLON.MeshBuilder.CreateSphere(`head-${id}`, { diameter: 0.43, segments: 12 }, scene);
    this.head.position.y = 1.78;
    this.head.material = this.darkMaterial;
    this.head.parent = this.root;

    this.legs = [];
    for (let side = -1; side <= 1; side += 2) {
      const leg = BABYLON.MeshBuilder.CreateBox(`leg-${id}-${side}`, { width: 0.3, height: 0.64, depth: 0.34 }, scene);
      leg.position.set(side * 0.2, 0.38, 0);
      leg.material = this.darkMaterial;
      leg.parent = this.root;
      this.legs.push(leg);

      const arm = BABYLON.MeshBuilder.CreateBox(`arm-${id}-${side}`, { width: 0.23, height: 0.72, depth: 0.29 }, scene);
      arm.position.set(side * 0.53, 1.08, 0.06);
      arm.material = this.material;
      arm.parent = this.root;
    }

    this.weaponParts = {};
    const addWeaponPart = (weapon, name, shape, position, material) => {
      const part = shape.type === "sphere"
        ? BABYLON.MeshBuilder.CreateSphere(`weapon-${id}-${name}`, shape.options, scene)
        : BABYLON.MeshBuilder.CreateBox(`weapon-${id}-${name}`, shape.options, scene);
      part.position.set(position.x, position.y, position.z);
      part.material = material;
      part.parent = this.root;
      if (!this.weaponParts[weapon]) this.weaponParts[weapon] = [];
      this.weaponParts[weapon].push(part);
    };
    addWeaponPart("rifle", "rifle", { type: "box", options: { width: 0.16, height: 0.18, depth: 0.8 } },
      { x: 0.23, y: 1.26, z: 0.42 }, this.darkMaterial);
    addWeaponPart("shotgun", "shotgun", { type: "box", options: { width: 0.19, height: 0.22, depth: 1.05 } },
      { x: 0.23, y: 1.26, z: 0.48 }, this.darkMaterial);
    addWeaponPart("shotgun", "shotgun-pump", { type: "box", options: { width: 0.2, height: 0.12, depth: 0.25 } },
      { x: 0.23, y: 1.15, z: 0.63 }, this.material);
    addWeaponPart("pistol", "pistol", { type: "box", options: { width: 0.16, height: 0.16, depth: 0.42 } },
      { x: 0.23, y: 1.25, z: 0.34 }, this.darkMaterial);
    addWeaponPart("knife", "knife", { type: "box", options: { width: 0.06, height: 0.06, depth: 0.62 } },
      { x: 0.23, y: 1.3, z: 0.37 }, this.material);
    addWeaponPart("grenade", "grenade", { type: "sphere", options: { diameter: 0.3, segments: 8 } },
      { x: 0.23, y: 1.3, z: 0.4 }, this.material);
    this.setWeapon(data.weapon || "rifle");
    this.root.setEnabled(!isLocal);
  }

  setPosition(x, z) {
    this.root.position.x = x;
    this.root.position.z = z;
  }

  setAlive(alive) {
    this.root.setEnabled(alive);
  }

  setRotation(yaw) {
    this.root.rotation.y = yaw;
  }

  setWeapon(weapon) {
    Object.entries(this.weaponParts).forEach(([name, parts]) => {
      parts.forEach((part) => part.setEnabled(name === weapon));
    });
  }

  dispose() {
    this.root.dispose(false, true);
    this.material.dispose();
    this.darkMaterial.dispose();
  }
}
