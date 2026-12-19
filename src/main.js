let pc;
let app;

const canvas = document.getElementById("game-canvas");

const $ = (id) => document.getElementById(id);
const ui = {
  loading: $("loading-message"),
  start: $("start-screen"),
  pause: $("pause-screen"),
  end: $("end-screen"),
  homeSelect: $("home-select"),
  awaySelect: $("away-select"),
  homeName: $("home-name"),
  awayName: $("away-name"),
  homeScore: $("home-score"),
  awayScore: $("away-score"),
  clock: $("match-clock"),
  half: $("half-label"),
  announcement: $("announcement"),
  state: $("match-state"),
  player: $("controlled-player"),
  role: $("player-role"),
  stamina: $("stamina-bar"),
  minimap: $("minimap"),
  finalResult: $("final-result"),
  finalTeams: $("final-teams")
};

const FIELD = { width: 68, length: 105, halfW: 34, halfL: 52.5 };
const MATCH_SECONDS = 360;
const keys = Object.create(null);
const teams = [[], []];
let selectedPlayer = null;
let possession = null;
let possessionTime = 0;
let active = false;
let paused = false;
let appStarted = false;
let ended = false;
let elapsed = 0;
let homeScore = 0;
let awayScore = 0;
let announcementUntil = 0;
let currentHome = "El Salvador";
let currentAway = "Argentina";
let lastTouchTeam = 0;

const ball = { x: 0, y: 0.38, z: 0, vx: 0, vy: 0, vz: 0 };
let ballEntity;
let camera;
let homeMaterial;
let awayMaterial;
let keeperHomeMaterial;
let keeperAwayMaterial;
let whiteMaterial;
let darkMaterial;
let skinMaterial;
let ballMaterial;

function material(r, g, b, roughness = 0.8) {
  const m = new pc.StandardMaterial();
  m.diffuse.set(r, g, b);
  m.shininess = Math.max(5, (1 - roughness) * 100);
  m.update();
  return m;
}

let turfMaterial;
let lightTurfMaterial;
let lineMaterial;
let standMaterial;
let standSeatMaterial;
let goalMaterial;
let homeShortsMaterial;
let awayShortsMaterial;
let hairMaterial;
let shoeMaterial;
let darkPanelMaterial;

function initializeMaterials() {
  turfMaterial = material(0.055, 0.29, 0.105);
  lightTurfMaterial = material(0.065, 0.34, 0.12);
  lineMaterial = material(0.92, 0.96, 0.91);
  standMaterial = material(0.105, 0.15, 0.16);
  standSeatMaterial = material(0.18, 0.25, 0.23);
  goalMaterial = material(0.93, 0.95, 0.9);
  homeShortsMaterial = material(0.035, 0.09, 0.19);
  awayShortsMaterial = material(0.17, 0.075, 0.035);
  skinMaterial = material(0.72, 0.49, 0.34);
  hairMaterial = material(0.075, 0.055, 0.035);
  shoeMaterial = material(0.025, 0.03, 0.035);
  ballMaterial = material(0.94, 0.95, 0.88);
  darkPanelMaterial = material(0.07, 0.08, 0.075);
}

function addShape(type, parent, x, y, z, sx, sy, sz, mat) {
  const entity = new pc.Entity();
  entity.addComponent("render", { type: type });
  if (parent) parent.addChild(entity);
  else app.root.addChild(entity);
  entity.setLocalPosition(x, y, z);
  entity.setLocalScale(sx, sy, sz);
  if (mat) entity.render.material = mat;
  return entity;
}

function addBox(x, y, z, sx, sy, sz, mat, parent = null) {
  return addShape("box", parent, x, y, z, sx, sy, sz, mat);
}

function addSegment(x1, z1, x2, z2, mat = lineMaterial, thickness = 0.13) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const segment = addBox((x1 + x2) / 2, 0.075, (z1 + z2) / 2, thickness, 0.035, length, mat);
  segment.setEulerAngles(0, Math.atan2(dx, dz) * 180 / Math.PI, 0);
  return segment;
}

function addCircle(cx, cz, radius, segments = 40) {
  for (let i = 0; i < segments; i++) {
    const a1 = (i / segments) * Math.PI * 2;
    const a2 = ((i + 1) / segments) * Math.PI * 2;
    addSegment(cx + Math.cos(a1) * radius, cz + Math.sin(a1) * radius,
      cx + Math.cos(a2) * radius, cz + Math.sin(a2) * radius, lineMaterial, 0.11);
  }
}

function buildStadium() {
  const pitch = addShape("plane", null, 0, 0, 0, FIELD.width, 1, FIELD.length, turfMaterial);
  pitch.setPosition(0, 0, 0);

  // Alternate mowing stripes.
  for (let i = 0; i < 10; i++) {
    const z = -FIELD.halfL + (i + 0.5) * (FIELD.length / 10);
    addBox(0, 0.025, z, FIELD.width, 0.025, FIELD.length / 10, i % 2 ? turfMaterial : lightTurfMaterial);
  }

  const left = -FIELD.halfW;
  const right = FIELD.halfW;
  const near = FIELD.halfL;
  const far = -FIELD.halfL;
  addSegment(left, near, right, near);
  addSegment(left, far, right, far);
  addSegment(left, near, left, far);
  addSegment(right, near, right, far);
  addSegment(left, 0, right, 0);
  addCircle(0, 0, 9.15);
  addShape("cylinder", null, 0, 0.085, 0, 0.16, 0.025, 0.16, lineMaterial);

  // Penalty and goal areas.
  [-1, 1].forEach((side) => {
    const goalZ = side * 52.5;
    const boxZ = side * 41.5;
    const smallZ = side * 47.0;
    addSegment(-20.16, goalZ, 20.16, goalZ);
    addSegment(-20.16, goalZ, -20.16, boxZ);
    addSegment(20.16, goalZ, 20.16, boxZ);
    addSegment(-20.16, boxZ, 20.16, boxZ);
    addSegment(-9.16, goalZ, 9.16, goalZ);
    addSegment(-9.16, goalZ, -9.16, smallZ);
    addSegment(9.16, goalZ, 9.16, smallZ);
    addSegment(-9.16, smallZ, 9.16, smallZ);
    addShape("cylinder", null, 0, 0.085, side * 41.5, 0.17, 0.025, 0.17, lineMaterial);
  });

  // Simple original stadium structure.
  addBox(-40.5, 3.1, 0, 5.5, 6.2, 119, standMaterial);
  addBox(40.5, 3.1, 0, 5.5, 6.2, 119, standMaterial);
  addBox(0, 3.1, -59.3, 87, 6.2, 5, standMaterial);
  addBox(0, 3.1, 59.3, 87, 6.2, 5, standMaterial);
  addBox(-40.5, 6.35, 0, 5.8, 0.28, 119, standSeatMaterial);
  addBox(40.5, 6.35, 0, 5.8, 0.28, 119, standSeatMaterial);
  addBox(0, 6.35, -59.3, 87, 0.28, 5.2, standSeatMaterial);
  addBox(0, 6.35, 59.3, 87, 0.28, 5.2, standSeatMaterial);

  // Goals at both ends with posts, crossbars and a simple rear net frame.
  [-1, 1].forEach((side) => {
    const z = side * 52.9;
    addBox(-3.66, 1.22, z, 0.19, 2.44, 0.19, goalMaterial);
    addBox(3.66, 1.22, z, 0.19, 2.44, 0.19, goalMaterial);
    addBox(0, 2.44, z, 7.5, 0.18, 0.18, goalMaterial);
    addBox(0, 1.15, z + side * 2.3, 7.25, 0.08, 0.08, goalMaterial);
    addBox(-3.66, 1.15, z + side * 2.3, 0.08, 2.3, 0.08, goalMaterial);
    addBox(3.66, 1.15, z + side * 2.3, 0.08, 2.3, 0.08, goalMaterial);
  });

  // A few soft floodlight poles to give the arena depth.
  [-1, 1].forEach((side) => {
    [-1, 1].forEach((end) => {
      const pole = addBox(side * 44, 11, end * 48, 0.42, 22, 0.42, standSeatMaterial);
      addBox(side * 44, 22.2, end * 48, 4.3, 0.45, 1.2, goalMaterial);
    });
  });
}

function makePlayer(team, number, x, z, goalkeeper = false) {
  const root = new pc.Entity("player-" + team + "-" + number);
  app.root.addChild(root);
  root.setPosition(x, 0, z);

  const shirt = goalkeeper ? (team === 0 ? keeperHomeMaterial : keeperAwayMaterial) : (team === 0 ? homeMaterial : awayMaterial);
  const shorts = team === 0 ? homeShortsMaterial : awayShortsMaterial;

  // Keep the prototype character to four meshes to reduce draw calls on low-power devices.
  const shirtMesh = addBox(0, 0.98, 0, 0.65, 0.94, 0.38, shirt, root);
  const shortsMesh = addBox(0, 0.48, 0, 0.59, 0.32, 0.36, shorts, root);
  addShape("sphere", root, 0, 1.62, 0, 0.39, 0.42, 0.39, skinMaterial);
  addShape("sphere", root, 0, 1.79, -0.025, 0.4, 0.19, 0.4, hairMaterial);

  const role = goalkeeper ? "goalkeeper" : (number <= 5 ? "defender" : number <= 9 ? "midfielder" : "forward");
  return {
    root: root,
    shirtMesh: shirtMesh,
    shortsMesh: shortsMesh,
    team: team,
    number: number,
    role: role,
    x: x,
    z: z,
    homeX: x,
    homeZ: z,
    energy: 100,
    goalkeeper: goalkeeper,
    speed: 0,
    pressureTime: 0,
    challengeCooldown: 0
  };
}

function buildPlayers() {
  homeMaterial = material(0.025, 0.38, 0.86);
  awayMaterial = material(0.82, 0.17, 0.075);
  keeperHomeMaterial = material(0.9, 0.73, 0.08);
  keeperAwayMaterial = material(0.3, 0.76, 0.35);

  // 4-4-2: every outfield player starts in their own half.
  // Team 0 defends +Z and attacks -Z; team 1 is mirrored.
  const formation = [
    [0, 47],
    [-21, 32], [-7, 34], [7, 34], [21, 32],
    [-20, 16], [-7, 16], [7, 16], [20, 16],
    [-10, 5], [10, 5]
  ];

  for (let i = 0; i < 11; i++) {
    const point = formation[i];
    teams[0].push(makePlayer(0, i + 1, point[0], point[1], i === 0));
    teams[1].push(makePlayer(1, i + 1, point[0], -point[1], i === 0));
  }
  selectedPlayer = teams[0][9];
}


const TEAM_KITS = {
  "El Salvador": { shirt: "#0757A5", shorts: "#F4F7FB", keeper: "#E7B52C" },
  "Argentina": { shirt: "#78C6E5", shorts: "#FFFFFF", keeper: "#183C70" },
  "Brasil": { shirt: "#F4D42D", shorts: "#24723B", keeper: "#2764A5" },
  "España": { shirt: "#C91E32", shorts: "#173D72", keeper: "#E7C451" },
  "Francia": { shirt: "#173B78", shorts: "#F4F5F7", keeper: "#E3A62D" },
  "México": { shirt: "#08764A", shorts: "#F5F5F1", keeper: "#D6B83E" },
  "Estados Unidos": { shirt: "#192F55", shorts: "#F4F5F7", keeper: "#D65A43" },
  "Canadá": { shirt: "#C51E36", shorts: "#FFFFFF", keeper: "#244B79" },
  "Japón": { shirt: "#17418A", shorts: "#FFFFFF", keeper: "#D94B58" },
  "Alemania": { shirt: "#F1F1ED", shorts: "#202329", keeper: "#D4A52C" },
  "Portugal": { shirt: "#B51F37", shorts: "#17543D", keeper: "#E8C13D" },
  "Marruecos": { shirt: "#C51F37", shorts: "#176547", keeper: "#E6C447" }
};

let teamMapColors = ["#0757A5", "#C51E37"];

function colorMaterial(hex) {
  const value = hex.replace("#", "");
  const red = parseInt(value.slice(0, 2), 16) / 255;
  const green = parseInt(value.slice(2, 4), 16) / 255;
  const blue = parseInt(value.slice(4, 6), 16) / 255;
  return material(red, green, blue);
}

function applyTeamKits() {
  const selectedKits = [
    TEAM_KITS[currentHome] || TEAM_KITS["El Salvador"],
    TEAM_KITS[currentAway] || TEAM_KITS["Argentina"]
  ];
  teamMapColors = selectedKits.map((kit) => kit.shirt);

  for (let teamIndex = 0; teamIndex < 2; teamIndex++) {
    const kit = selectedKits[teamIndex];
    const shirt = colorMaterial(kit.shirt);
    const shorts = colorMaterial(kit.shorts);
    const goalkeeper = colorMaterial(kit.keeper);
    for (const player of teams[teamIndex]) {
      player.shirtMesh.render.material = player.goalkeeper ? goalkeeper : shirt;
      player.shortsMesh.render.material = shorts;
    }
  }
}

function buildBall() {
  ballEntity = addShape("sphere", null, 0, 0.38, 0, 0.68, 0.68, 0.68, ballMaterial);
  // Small dark patches make the ball easier to see from the broadcast camera.
  addShape("sphere", ballEntity, 0, 0, 0.49, 0.3, 0.3, 0.08, darkPanelMaterial);
  addShape("sphere", ballEntity, -0.43, 0.1, -0.12, 0.22, 0.22, 0.08, darkPanelMaterial);
}

function buildScene() {
  app.scene.ambientLight = new pc.Color(0.48, 0.53, 0.49);
  const sun = new pc.Entity("sun");
  sun.addComponent("light", {
    type: "directional",
    color: new pc.Color(1, 0.96, 0.86),
    intensity: 1.25,
    castShadows: false
  });
  app.root.addChild(sun);
  sun.setEulerAngles(48, 28, 0);

  camera = new pc.Entity("broadcast-camera");
  camera.addComponent("camera", {
    clearColor: new pc.Color(0.36, 0.57, 0.61),
    fov: 53,
    nearClip: 0.1,
    farClip: 240
  });
  app.root.addChild(camera);
  camera.setPosition(0, 57, 76);
  camera.lookAt(0, 0, 0);

  buildStadium();
  buildPlayers();
  buildBall();
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function allPlayers() {
  return teams[0].concat(teams[1]);
}

function nearestPlayer(list, x, z) {
  let result = null;
  let best = Infinity;
  for (const p of list) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < best) {
      best = d;
      result = p;
    }
  }
  return { player: result, distance: best };
}

function movePlayerToward(p, targetX, targetZ, speed, dt) {
  const dx = targetX - p.x;
  const dz = targetZ - p.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.12) {
    p.speed = 0;
    return;
  }
  const step = Math.min(length, speed * dt);
  const nx = dx / length;
  const nz = dz / length;
  p.x += nx * step;
  p.z += nz * step;
  p.x = clamp(p.x, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
  p.z = clamp(p.z, -FIELD.halfL + 1.2, FIELD.halfL - 1.2);
  p.speed = speed;
  p.root.setPosition(p.x, 0, p.z);
  p.root.setEulerAngles(0, Math.atan2(nx, nz) * 180 / Math.PI, 0);
}

function givePossession(player, announcement = "") {
  if (!player) return false;

  const previous = possession;
  if (previous && previous !== player) {
    previous.challengeCooldown = 1.15;
    previous.pressureTime = 0;

    // Do not leave the dispossessed player intersecting the new ball carrier.
    const dx = previous.x - player.x;
    const dz = previous.z - player.z;
    const length = Math.hypot(dx, dz);
    if (length < 1.75) {
      const nx = length > 0.01 ? dx / length : (previous.team === 0 ? -1 : 1);
      const nz = length > 0.01 ? dz / length : 0;
      previous.x = clamp(player.x + nx * 1.85, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
      previous.z = clamp(player.z + nz * 1.85, -FIELD.halfL + 1.2, FIELD.halfL - 1.2);
      previous.root.setPosition(previous.x, 0, previous.z);
    }
  }

  possession = player;
  possessionTime = 0;
  player.pressureTime = 0;

  // Automatically hand user control to the teammate who wins or receives
  // possession. Opponent possession never changes the user's selected player.
  if (player.team === 0 && selectedPlayer !== player) {
    selectedPlayer = player;
    updatePlayerHud();
  }

  ball.x = player.x;
  ball.z = player.z + (player.goalkeeper ? -ownGoalSign(player.team) * 0.72 : attackDirection(player.team) * 0.95);
  ball.y = player.goalkeeper ? 1.25 : 0.38;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;

  if (announcement) announce(announcement);
  return true;
}

function updatePlayerCooldowns(dt) {
  for (const player of allPlayers()) {
    player.challengeCooldown = Math.max(0, (player.challengeCooldown || 0) - dt);
  }
}

function updateUser(dt) {
  if (!selectedPlayer) return;
  const p = selectedPlayer;
  let dx = 0;
  let dz = 0;
  if (keys.KeyA || keys.ArrowLeft) dx -= 1;
  if (keys.KeyD || keys.ArrowRight) dx += 1;
  if (keys.KeyW || keys.ArrowUp) dz -= 1;
  if (keys.KeyS || keys.ArrowDown) dz += 1;

  const length = Math.hypot(dx, dz);
  if (length > 0) {
    dx /= length;
    dz /= length;
    const sprinting = (keys.ShiftLeft || keys.ShiftRight) && p.energy > 2;
    const speed = sprinting ? 10.8 : 7.0;
    if (sprinting) p.energy = Math.max(0, p.energy - 20 * dt);
    else p.energy = Math.min(100, p.energy + 7 * dt);
    p.x = clamp(p.x + dx * speed * dt, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
    p.z = clamp(p.z + dz * speed * dt, -FIELD.halfL + 1.2, FIELD.halfL - 1.2);
    p.speed = speed;
    p.root.setPosition(p.x, 0, p.z);
    p.root.setEulerAngles(0, Math.atan2(dx, dz) * 180 / Math.PI, 0);
  } else {
    p.speed = 0;
    p.energy = Math.min(100, p.energy + 10 * dt);
  }
  ui.stamina.style.width = p.energy + "%";
}

function ownGoalSign(team) {
  return team === 0 ? 1 : -1;
}

function attackDirection(team) {
  return -ownGoalSign(team);
}

function isInsidePenaltyArea(team, x, z) {
  return Math.abs(x) <= 20.16 && (
    team === 0
      ? z >= 41.5 && z <= FIELD.halfL + 0.5
      : z <= -41.5 && z >= -FIELD.halfL - 0.5
  );
}

function updateComputerPlayers(dt) {
  for (let teamIndex = 0; teamIndex < 2; teamIndex++) {
    const squad = teams[teamIndex];
    const outfield = squad.filter((player) => !player.goalkeeper);
    const attacking = possession && possession.team === teamIndex;
    const defending = possession && possession.team !== teamIndex;
    const targetX = possession ? possession.x : ball.x;
    const targetZ = possession ? possession.z : ball.z;
    const ranked = outfield
      .filter((player) => player !== selectedPlayer && player.challengeCooldown <= 0)
      .map((player) => ({ player, distance: Math.hypot(player.x - targetX, player.z - targetZ) }))
      .sort((a, b) => a.distance - b.distance);
    const pressCount = defending && isInsidePenaltyArea(teamIndex, targetX, targetZ) ? 3 : (defending ? 2 : 1);
    const pressers = new Set(ranked.slice(0, pressCount).map((item) => item.player));
    const looseBallChaser = ranked.length ? ranked[0].player : null;
    const direction = attackDirection(teamIndex);
    const progress = clamp((ball.z * direction + FIELD.halfL) / FIELD.length, 0, 1);

    for (const p of squad) {
      if (p === selectedPlayer) continue;

      // Goalkeepers defend their own penalty area only. They never chase a ball
      // into midfield or use the hand-catch action outside their own box.
      if (p.goalkeeper) {
        const goalSign = ownGoalSign(teamIndex);
        const ballInOwnBox = isInsidePenaltyArea(teamIndex, ball.x, ball.z);
        const keeperX = clamp(ball.x * (ballInOwnBox ? 0.82 : 0.42), -6.6, 6.6);
        const depth = ballInOwnBox
          ? clamp(Math.abs(ball.z) - 2.2, 43.5, 49.0)
          : 47.8;
        const keeperZ = goalSign * depth;
        movePlayerToward(p, keeperX, keeperZ, ballInOwnBox ? 5.0 : 2.4, dt);
        continue;
      }

      let tx = p.homeX;
      let tz = p.homeZ;
      let speed = 3.2;

      if (attacking) {
        if (possession === p) {
          tx = clamp(-p.x * 0.12, -8, 8);
          tz = direction * 39;
          speed = 4.2;
        } else {
          const advance = p.role === "forward"
            ? 5 + progress * 8
            : p.role === "midfielder"
              ? progress * 5
              : progress * 1.5;
          tx = p.homeX * 0.72 + ball.x * 0.28;
          tz = p.homeZ + direction * advance;
          speed = p.role === "forward" ? 4.1 : 3.5;
        }
      } else if (defending) {
        if (pressers.has(p) && ranked[0] && ranked[0].player === p) {
          // Approach the carrier from a tackling distance instead of walking
          // into the same coordinates and stacking both player models.
          let awayX = p.x - targetX;
          let awayZ = p.z - targetZ;
          let awayLength = Math.hypot(awayX, awayZ);
          if (awayLength < 0.05) {
            awayX = p.team === 0 ? -1 : 1;
            awayZ = 0;
            awayLength = 1;
          }
          tx = targetX + (awayX / awayLength) * 1.25;
          tz = targetZ + (awayZ / awayLength) * 1.25;
          speed = 6.4;
        } else if (pressers.has(p)) {
          // The second presser blocks the nearby passing lane rather than
          // standing on top of the first defender.
          const lateral = p.x <= targetX ? -4.2 : 4.2;
          tx = clamp(targetX + lateral, -FIELD.halfW + 2, FIELD.halfW - 2);
          tz = targetZ - direction * 4.5;
          speed = 5.6;
        } else {
          const blockShiftX = clamp((ball.x - p.homeX) * 0.12, -3.5, 3.5);
          const blockShiftZ = direction * (p.role === "defender" ? 1.5 : 3.2);
          tx = p.homeX + blockShiftX;
          tz = p.homeZ + blockShiftZ;
          speed = 3.7;
        }
      } else {
        if (p === looseBallChaser) {
          tx = ball.x;
          tz = ball.z;
          speed = 5.8;
        } else {
          tx = p.homeX + clamp((ball.x - p.homeX) * 0.1, -3, 3);
          tz = p.homeZ + direction * (p.role === "midfielder" ? 1.2 : 0.4);
          speed = 3.0;
        }
      }

      movePlayerToward(p, tx, tz, speed, dt);
    }
  }
}

function attachBallToPlayer(p, dt) {
  const direction = attackDirection(p.team);
  ball.x = p.x;
  if (p.goalkeeper) {
    // A goalkeeper may hold the ball only after collecting it inside their own box.
    ball.z = p.z - ownGoalSign(p.team) * 0.72;
    ball.y = 1.25;
  } else {
    ball.z = p.z + direction * 0.95;
    ball.y = 0.38 + Math.max(0, Math.sin(elapsed * 13) * Math.min(0.07, p.speed * 0.006));
  }
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  possessionTime += dt;
}

function releaseBall(vx, vy, vz, team) {
  if (possession) possession.challengeCooldown = 0.3;
  possession = null;
  possessionTime = 0;
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
  lastTouchTeam = team;
}

function shootBall() {
  let p = possession;
  if (!p && selectedPlayer && distance(selectedPlayer, ball) < 2.25) {
    p = selectedPlayer;
    possession = p;
  }
  if (!p) {
    announce("ACÉRCATE AL BALÓN PARA DISPARAR");
    return;
  }
  const attackDirection = p.team === 0 ? -1 : 1;
  const aimX = clamp(-p.x * 0.12, -5, 5);
  releaseBall(aimX, 5.8, attackDirection * 29, p.team);
  announce("¡DISPARO!");
}

function passBall(through = false) {
  if (!possession || possession !== selectedPlayer) {
    announce("NECESITAS TENER EL BALÓN");
    return;
  }
  const teammates = teams[possession.team].filter((p) => p !== possession);
  const attackDirection = possession.team === 0 ? -1 : 1;
  let target = null;
  let targetScore = Infinity;
  for (const p of teammates) {
    const forward = (p.z - possession.z) * attackDirection;
    if (forward < -8) continue;
    const d = Math.hypot(p.x - possession.x, p.z - possession.z);
    const score = d - Math.max(0, forward) * 0.17;
    if (score < targetScore) {
      targetScore = score;
      target = p;
    }
  }
  if (!target) {
    target = nearestPlayer(teammates, possession.x, possession.z).player;
  }
  if (!target) return;
  const dx = target.x - possession.x;
  const dz = target.z - possession.z;
  const length = Math.max(1, Math.hypot(dx, dz));
  const speed = through ? 23 : 17;
  releaseBall((dx / length) * speed, through ? 1.2 : 0.55, (dz / length) * speed, possession.team);
  announce(through ? "PASE AL HUECO" : "PASE");
}

function switchPlayer() {
  const candidates = teams[0].filter((p) => !p.goalkeeper);
  const nearest = nearestPlayer(candidates, ball.x, ball.z).player;
  if (nearest) selectedPlayer = nearest;
  updatePlayerHud();
  announce("JUGADOR " + selectedPlayer.number);
}

function tackle() {
  if (!selectedPlayer) return;
  if (possession && possession.team !== selectedPlayer.team && distance(selectedPlayer, possession) < 2.6) {
    givePossession(selectedPlayer, "¡RECUPERACIÓN!");
    return;
  }
  if (!possession && distance(selectedPlayer, ball) < 2.2 && ball.y < 1.4) {
    givePossession(selectedPlayer, "¡BALÓN RECUPERADO!");
    return;
  }
  announce("PRESIONANDO");
}

function updatePossession(dt) {
  if (possession) {
    const carrier = possession;
    attachBallToPlayer(carrier, dt);

    if (carrier.goalkeeper) {
      // The keeper's hand possession is legal only inside their own penalty area.
      if (isInsidePenaltyArea(carrier.team, carrier.x, carrier.z) && possessionTime > 1.0) {
        // Prefer a short distribution to an available teammate instead of
        // launching a blind clearance that hands possession to the opponent.
        const outlets = teams[carrier.team].filter((player) => !player.goalkeeper);
        const target = nearestPlayer(
          outlets,
          carrier.x * 0.35,
          carrier.z - ownGoalSign(carrier.team) * 12
        ).player;
        if (target) {
          const dx = target.x - carrier.x;
          const dz = target.z - carrier.z;
          const length = Math.max(1, Math.hypot(dx, dz));
          releaseBall((dx / length) * 14, 3.0, (dz / length) * 14, carrier.team);
        } else {
          releaseBall(0, 3.0, attackDirection(carrier.team) * 14, carrier.team);
        }
        announce("EL PORTERO JUEGA CON UN COMPAÑERO");
      }
      return;
    }

    // AI tackles use a short cooldown so two nearby players cannot repeatedly
    // exchange possession on consecutive frames.
    const opposingTeam = teams[carrier.team === 0 ? 1 : 0]
      .filter((player) => !player.goalkeeper && player.challengeCooldown <= 0);
    const nearestDefender = nearestPlayer(opposingTeam, carrier.x, carrier.z);
    if (nearestDefender.player && nearestDefender.distance < 1.35) {
      carrier.pressureTime = (carrier.pressureTime || 0) + dt;
      if (carrier.pressureTime > 0.95) {
        givePossession(nearestDefender.player, "¡EL DEFENSOR RECUPERA EL BALÓN!");
        return;
      }
    } else {
      carrier.pressureTime = 0;
    }

    // AI-controlled outfield players from either team evaluate the goal and
    // available passing lanes. A shot is reserved for a close, central chance.
    if (possession !== selectedPlayer && possessionTime > 2.4) {
      const direction = attackDirection(carrier.team);
      const goalZ = direction * FIELD.halfL;
      const goalDistance = Math.abs(goalZ - carrier.z);
      const inShootingLane = goalDistance < 17.5 && Math.abs(carrier.x) < 17;
      const defendingPlayers = teams[carrier.team === 0 ? 1 : 0]
        .filter((player) => !player.goalkeeper);
      const nearestMarker = nearestPlayer(defendingPlayers, carrier.x, carrier.z);

      if (inShootingLane && nearestMarker.distance > 2.6 && possessionTime > 2.8) {
        const aimX = clamp(-carrier.x * 0.22, -3.2, 3.2);
        releaseBall(aimX, 4.2, direction * 22, carrier.team);
        announce("DISPARO DE LA IA");
      } else if (possessionTime > 3.8) {
        const mates = teams[carrier.team].filter((other) => other !== carrier && !other.goalkeeper);
        let target = null;
        let bestScore = Infinity;
        for (const mate of mates) {
          const forward = (mate.z - carrier.z) * direction;
          if (forward < 1.5) continue;
          const d = Math.hypot(mate.x - carrier.x, mate.z - carrier.z);
          const score = d - Math.min(forward, 12) * 0.25;
          if (score < bestScore) {
            bestScore = score;
            target = mate;
          }
        }
        if (target) {
          const dx = target.x - carrier.x;
          const dz = target.z - carrier.z;
          const len = Math.max(1, Math.hypot(dx, dz));
          releaseBall(dx / len * 14, 0.8, dz / len * 14, carrier.team);
          announce("PASE DE LA IA");
        }
      }
    }
    return;
  }

  // Keepers are considered for a catch only when the ball is inside their own box.
  const eligible = allPlayers().filter((player) =>
    player.challengeCooldown <= 0 &&
    (!player.goalkeeper || isInsidePenaltyArea(player.team, ball.x, ball.z))
  );
  const closest = nearestPlayer(eligible, ball.x, ball.z);
  if (closest.player && closest.distance < (closest.player.goalkeeper ? 2.0 : 1.45)
      && ball.y < (closest.player.goalkeeper ? 1.45 : 1.5)
      && Math.hypot(ball.vx, ball.vz) < 17) {
    const notice = closest.player.team === 0
      ? (closest.player === selectedPlayer ? "¡TIENES EL BALÓN!" : "BALÓN RECUPERADO")
      : "";
    givePossession(closest.player, notice);
  }
}

function updateBallPhysics(dt) {
  if (possession) return;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vy -= 9.8 * dt;

  const friction = Math.pow(0.986, dt * 60);
  ball.vx *= friction;
  ball.vz *= friction;

  if (ball.y < 0.36) {
    ball.y = 0.36;
    if (Math.abs(ball.vy) > 1.15) ball.vy = -ball.vy * 0.38;
    else ball.vy = 0;
    ball.vx *= 0.985;
    ball.vz *= 0.985;
  }
  if (Math.abs(ball.vx) < 0.035) ball.vx = 0;
  if (Math.abs(ball.vz) < 0.035) ball.vz = 0;

  // Goal detection: the ball must cross the goal line between the posts.
  if (Math.abs(ball.x) < 3.66 && ball.y < 2.45 && ball.z < -FIELD.halfL - 0.2) {
    scoreGoal(0);
    return;
  }
  if (Math.abs(ball.x) < 3.66 && ball.y < 2.45 && ball.z > FIELD.halfL + 0.2) {
    scoreGoal(1);
    return;
  }

  // Simplified restarts for the prototype.
  if (Math.abs(ball.x) > FIELD.halfW + 1.1 || Math.abs(ball.z) > FIELD.halfL + 3.2) {
    const wasTouchline = Math.abs(ball.x) > FIELD.halfW;
    announce(wasTouchline ? "SAQUE DE BANDA" : "SAQUE DE META");
    resetBallToCenter();
  }
}

function resetBallToCenter() {
  possession = null;
  possessionTime = 0;
  for (const player of allPlayers()) {
    player.challengeCooldown = 0;
    player.pressureTime = 0;
  }
  ball.x = 0;
  ball.y = 0.38;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

function resetKickoff() {
  for (const team of teams) {
    for (const p of team) {
      p.x = p.homeX;
      p.z = p.homeZ;
      p.root.setPosition(p.x, 0, p.z);
    }
  }
  selectedPlayer = teams[0][9];
  resetBallToCenter();
  updatePlayerHud();
}

function scoreGoal(teamScored) {
  if (teamScored === 0) homeScore++;
  else awayScore++;
  ui.homeScore.textContent = String(homeScore);
  ui.awayScore.textContent = String(awayScore);
  announce("¡¡¡ GOOOOOL !!!");
  ui.state.textContent = "¡GOL!";
  resetKickoff();
}

function announce(message) {
  ui.announcement.textContent = message;
  ui.announcement.classList.add("visible");
  announcementUntil = elapsed + 2.3;
}

function updatePlayerHud() {
  if (!selectedPlayer) return;
  ui.player.textContent = "JUGADOR " + String(selectedPlayer.number).padStart(2, "0");
  ui.role.textContent = selectedPlayer.role === "goalkeeper" ? "PORTERO"
    : selectedPlayer.role === "defender" ? "DEFENSA"
      : selectedPlayer.role === "midfielder" ? "MEDIOCAMPISTA" : "DELANTERO";
  ui.stamina.style.width = selectedPlayer.energy + "%";
}

function updateClock() {
  const minute = Math.min(90, Math.floor((elapsed / MATCH_SECONDS) * 90));
  const displayMinute = String(minute).padStart(2, "0");
  ui.clock.textContent = displayMinute + ":00";
  ui.half.textContent = minute < 45 ? "1.ª PARTE" : "2.ª PARTE";
  if (minute === 45 && ui.state.textContent !== "DESCANSO") {
    ui.state.textContent = "DESCANSO";
    announce("DESCANSO");
  }
}

function drawMinimap() {
  const map = ui.minimap;
  const ctx = map.getContext("2d");
  const w = map.width;
  const h = map.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(8, 33, 19, .88)";
  ctx.fillRect(0, 0, w, h);
  const margin = 10;
  const left = margin;
  const top = margin;
  const fieldW = w - margin * 2;
  const fieldH = h - margin * 2;
  ctx.strokeStyle = "rgba(242,250,241,.83)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(left, top, fieldW, fieldH);
  ctx.beginPath();
  ctx.moveTo(w / 2, top);
  ctx.lineTo(w / 2, h - margin);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(w / 2 - 20, top, 40, 12);
  ctx.strokeRect(w / 2 - 20, h - margin - 12, 40, 12);

  function point(x, z) {
    return {
      x: left + ((x + FIELD.halfW) / FIELD.width) * fieldW,
      y: top + ((z + FIELD.halfL) / FIELD.length) * fieldH
    };
  }
  for (const p of teams[0]) {
    const pos = point(p.x, p.z);
    ctx.fillStyle = p === selectedPlayer ? "#e7ff9a" : teamMapColors[0];
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, p === selectedPlayer ? 3.6 : 2.7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of teams[1]) {
    const pos = point(p.x, p.z);
    ctx.fillStyle = teamMapColors[1];
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }
  const b = point(ball.x, ball.z);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(b.x, b.y, 3.1, 0, Math.PI * 2);
  ctx.fill();
}

function finishMatch() {
  active = false;
  ended = true;
  ui.finalResult.textContent = homeScore + " — " + awayScore;
  ui.finalTeams.textContent = currentHome.toUpperCase() + " VS " + currentAway.toUpperCase();
  ui.end.classList.remove("hidden");
  ui.state.textContent = "FINAL";
}

function updateGame(dt) {
  if (!active || paused || ended) return;
  elapsed += dt;
  if (elapsed >= MATCH_SECONDS) {
    elapsed = MATCH_SECONDS;
    updateClock();
    finishMatch();
    return;
  }

  updatePlayerCooldowns(dt);
  updateUser(dt);
  updateComputerPlayers(dt);
  updatePossession(dt);
  updateBallPhysics(dt);

  ballEntity.setPosition(ball.x, ball.y, ball.z);
  ballEntity.rotate(dt * (ball.vz * 1.3), 0, dt * (ball.vx * 1.3));
  camera.lookAt(ball.x * 0.12, 0, ball.z * 0.08);

  updateClock();
  if (announcementUntil > 0 && elapsed > announcementUntil) {
    ui.announcement.classList.remove("visible");
    announcementUntil = 0;
    if (ui.state.textContent === "¡GOL!") ui.state.textContent = "PARTIDO EN JUEGO";
  }
  drawMinimap();
  updatePlayerHud();
}

function startMatch() {
  currentHome = ui.homeSelect.value;
  currentAway = ui.awaySelect.value;
  if (currentHome === currentAway) {
    ui.awaySelect.value = currentHome === "Argentina" ? "El Salvador" : "Argentina";
    currentAway = ui.awaySelect.value;
  }
  ui.homeName.textContent = currentHome.toUpperCase();
  ui.awayName.textContent = currentAway.toUpperCase();
  applyTeamKits();
  ui.homeScore.textContent = "0";
  ui.awayScore.textContent = "0";
  ui.state.textContent = "PARTIDO DE EXHIBICIÓN";
  ui.start.classList.add("hidden");
  ui.pause.classList.add("hidden");
  ui.end.classList.add("hidden");
  elapsed = 0;
  homeScore = 0;
  awayScore = 0;
  ended = false;
  paused = false;
  active = true;
  resetKickoff();
  announce("¡QUE COMIENCE EL PARTIDO!");
  if (!appStarted) {
    app.start();
    appStarted = true;
  } else {
    app.start();
  }
}

function togglePause(force) {
  if (!active || ended) return;
  paused = typeof force === "boolean" ? force : !paused;
  ui.pause.classList.toggle("hidden", !paused);
  $("pause-button").textContent = paused ? "▶" : "Ⅱ";
}

function goToMenu() {
  active = false;
  paused = false;
  ended = false;
  ui.pause.classList.add("hidden");
  ui.end.classList.add("hidden");
  ui.start.classList.remove("hidden");
}

function bindControls() {
  window.addEventListener("keydown", (event) => {
    const code = event.code;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) event.preventDefault();
    keys[code] = true;
    if (event.repeat) return;
    if (code === "Space") shootBall();
    if (code === "KeyX") passBall(false);
    if (code === "KeyC") passBall(true);
    if (code === "KeyQ") switchPlayer();
    if (code === "KeyE") tackle();
    if (code === "Escape") togglePause();
  });
  window.addEventListener("keyup", (event) => { keys[event.code] = false; });
  window.addEventListener("blur", () => {
    Object.keys(keys).forEach((key) => { keys[key] = false; });
  });

  document.querySelectorAll("[data-key]").forEach((button) => {
    const code = button.getAttribute("data-key");
    const down = (event) => { event.preventDefault(); keys[code] = true; };
    const up = (event) => { event.preventDefault(); keys[code] = false; };
    button.addEventListener("pointerdown", down);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
    button.addEventListener("pointerleave", up);
  });

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const action = button.getAttribute("data-action");
      if (action === "shoot") shootBall();
      if (action === "pass") passBall(false);
      if (action === "through") passBall(true);
      if (action === "switch") switchPlayer();
    });
  });

  $("start-button").addEventListener("click", startMatch);
  $("pause-button").addEventListener("click", () => togglePause());
  $("menu-button").addEventListener("click", goToMenu);
  $("resume-button").addEventListener("click", () => togglePause(false));
  $("restart-button").addEventListener("click", startMatch);
  $("play-again-button").addEventListener("click", startMatch);
  $("end-menu-button").addEventListener("click", goToMenu);
}

async function boot() {
  ui.loading.textContent = "DESCARGANDO MOTOR 3D...";
  try {
    // The minified ESM build is smaller to transfer than the unminified development build.
    pc = await import("https://cdn.jsdelivr.net/npm/playcanvas@2.24.2/build/playcanvas.min.mjs");
    ui.loading.textContent = "PREPARANDO EL ESTADIO...";

    app = new pc.Application(canvas);
    app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    app.setCanvasResolution(pc.RESOLUTION_AUTO);
    window.addEventListener("resize", () => app.resizeCanvas());

    initializeMaterials();
    buildScene();
    bindControls();
    app.on("update", (dt) => updateGame(Math.min(dt, 0.05)));
    drawMinimap();
    updatePlayerHud();
    ui.loading.classList.add("hidden");
  } catch (error) {
    console.error("GLOBAL FOOTBALL 26 could not initialize PlayCanvas:", error);
    ui.loading.textContent = "NO SE PUDO CARGAR EL MOTOR 3D. REVISA TU CONEXIÓN Y RECARGA.";
    ui.loading.classList.remove("hidden");
  }
}

boot();
