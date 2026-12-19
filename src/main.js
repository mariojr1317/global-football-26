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


const matchAudio = {
  stadium: new Audio("./assets/audio/stadium.mp3"),
  chants: new Audio("./assets/audio/crowd-chant.mp3"),
  goal: new Audio("./assets/audio/goal.mp3"),
  whistle: new Audio("./assets/audio/referee-whistle.mp3"),
  volume: 0.55,
  muted: false,
  started: false
};
matchAudio.stadium.loop = true;
matchAudio.chants.loop = true;
matchAudio.stadium.preload = "auto";
matchAudio.chants.preload = "auto";
matchAudio.goal.preload = "auto";
matchAudio.whistle.preload = "auto";

function applyAudioVolume() {
  const factor = matchAudio.muted ? 0 : matchAudio.volume;
  matchAudio.stadium.volume = factor * 0.48;
  matchAudio.chants.volume = factor * 0.22;
  matchAudio.goal.volume = factor * 0.82;
  matchAudio.whistle.volume = factor * 0.72;
  const muteButton = $("audio-mute");
  if (muteButton) {
    muteButton.textContent = matchAudio.muted ? "SONIDO: OFF" : "SONIDO: ON";
    muteButton.setAttribute("aria-pressed", String(matchAudio.muted));
  }
}

function startMatchAudio() {
  applyAudioVolume();
  matchAudio.started = true;
  for (const track of [matchAudio.stadium, matchAudio.chants]) {
    if (track.paused) track.play().catch(() => {});
  }
}

function pauseMatchAudio() {
  matchAudio.stadium.pause();
  matchAudio.chants.pause();
}

function stopMatchAudio() {
  pauseMatchAudio();
  matchAudio.started = false;
}

function playMatchSound(name) {
  const sound = matchAudio[name];
  if (!sound || matchAudio.muted || matchAudio.volume <= 0) return;
  sound.pause();
  sound.currentTime = 0;
  sound.play().catch(() => {});
}

function bindAudioControls() {
  const volume = $("audio-volume");
  const mute = $("audio-mute");
  if (volume) volume.addEventListener("input", () => {
    matchAudio.volume = Number(volume.value) / 100;
    applyAudioVolume();
  });
  if (mute) mute.addEventListener("click", () => {
    matchAudio.muted = !matchAudio.muted;
    applyAudioVolume();
    if (!matchAudio.muted && matchAudio.started) startMatchAudio();
  });
  applyAudioVolume();
}

const FIELD = { width: 68, length: 105, halfW: 34, halfL: 52.5 };
const BALL_AIR_FRICTION = 0.998;
const BALL_GROUND_FRICTION = 0.998;
const BALL_EFFECTIVE_DRAG = 0.24;
let matchDurationSeconds = 360;
let cameraView = "broadcast";
const cameraSettings = {height:1,zoom:1,areaTurn:0.5};
let cameraTarget={x:0,y:0,z:0};
let cameraPosition={x:0,y:112,z:104};
let cameraInitialized=false;
let foulCooldown = 0;
let penaltyKickActive = false;
let penaltyDoubleTouchKicker = null;
let restart = null;
let matchDiscipline = [{yellow:0,red:0},{yellow:0,red:0}];
let officials = [];
let centerOfficial = null;
let crowdMembers = [];
let crowdMaterials = [];
let crowdPulseUntil = 0;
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
let worldCupState = null;
let currentTournamentFixture = null;

const ball = { x: 0, y: 0.38, z: 0, vx: 0, vy: 0, vz: 0 };
let ballEntity;
let camera;
let cameraFrame = null;
let stadiumLookShader = null;
let visibleSunDisc = null;
let visibleSunGlow = null;
let homeMaterial;
let awayMaterial;
let keeperHomeMaterial;
let keeperAwayMaterial;
let whiteMaterial;
let darkMaterial;
let skinMaterial;
let ballMaterial;

function material(r, g, b, roughness = 0.8, metalness = 0) {
  const m = new pc.StandardMaterial();
  m.diffuse.set(r, g, b);
  // Use PlayCanvas' physically based metalness/gloss workflow.
  m.useMetalness = true;
  m.metalness = metalness;
  m.gloss = clamp(1 - roughness, 0.04, 0.96);
  m.shininess = Math.max(5, (1 - roughness) * 100);
  m.useSkybox = true;
  m.update();
  return m;
}

let turfMaterial;
let lightTurfMaterial;
let lineMaterial;
let pitchEdgeMaterial;
let adBoardMaterial;
let roofDetailMaterial;
let sockMaterial;
let netMaterial;
let standMaterial;
let standSeatMaterial;
let goalMaterial;
let homeShortsMaterial;
let awayShortsMaterial;
let hairMaterial;
let shoeMaterial;
let darkPanelMaterial;
let refereeMaterial;
let flagMaterial;
let yellowCardMaterial;
let redCardMaterial;

function initializeMaterials() {
  turfMaterial = material(0.035, 0.235, 0.075, 0.96);
  lightTurfMaterial = material(0.055, 0.29, 0.09, 0.96);
  lineMaterial = material(0.96, 0.98, 0.94, 0.58);
  standMaterial = material(0.055, 0.085, 0.095, 0.92);
  standSeatMaterial = material(0.12, 0.19, 0.18, 0.82);
  goalMaterial = material(0.82, 0.85, 0.84, 0.3, 0.58);
  pitchEdgeMaterial = material(0.025, 0.12, 0.055, 0.98);
  adBoardMaterial = material(0.025, 0.22, 0.17, 0.58);
  roofDetailMaterial = material(0.075, 0.11, 0.12, 0.86);
  sockMaterial = material(0.075, 0.09, 0.095, 0.9);
  netMaterial = material(0.66, 0.75, 0.72, 0.8);
  homeShortsMaterial = material(0.035, 0.09, 0.19);
  awayShortsMaterial = material(0.17, 0.075, 0.035);
  skinMaterial = material(0.72, 0.49, 0.34);
  hairMaterial = material(0.075, 0.055, 0.035);
  shoeMaterial = material(0.025, 0.03, 0.035);
  ballMaterial = material(0.94, 0.95, 0.88, 0.34);
  darkPanelMaterial = material(0.07, 0.08, 0.075);
  refereeMaterial = material(0.035, 0.045, 0.04);
  darkMaterial = material(0.035,0.045,0.04);
  flagMaterial = material(0.95, 0.14, 0.08);
  yellowCardMaterial = material(1, 0.82, 0.05);
  redCardMaterial = material(0.88, 0.035, 0.025);
}

function loadPitchTexture() {
  // Lightweight 2K seamless sports-turf image, CC0 source.
  const grass = new pc.Asset("sports-turf-2k", "texture", {
    url: "https://cdn.meshy.ai/landing-assets/textures/grass/sports-turf/sports-turf-2k.jpg"
  }, { mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR });
  app.assets.add(grass);
  grass.once("load", () => {
    turfMaterial.diffuseMap = grass.resource;
    turfMaterial.diffuseMapTiling.set(15, 23);
    turfMaterial.diffuseMapOffset.set(0, 0);
    turfMaterial.update();
  });
  grass.once("error", () => {
    console.warn("No se pudo cargar la textura del césped; se mantiene el césped procedural.");
  });
  app.assets.load(grass);
}

function addShape(type, parent, x, y, z, sx, sy, sz, mat, castShadows = false) {
  const entity = new pc.Entity();
  entity.addComponent("render", { type: type });
  if (parent) parent.addChild(entity);
  else app.root.addChild(entity);
  entity.setLocalPosition(x, y, z);
  entity.setLocalScale(sx, sy, sz);
  if (mat) entity.render.material = mat;
  // Only selected silhouettes cast shadows; all visible surfaces can receive them.
  entity.render.castShadows = castShadows;
  entity.render.receiveShadows = true;
  return entity;
}

function addBox(x, y, z, sx, sy, sz, mat, parent = null, castShadows = false) {
  return addShape("box", parent, x, y, z, sx, sy, sz, mat, castShadows);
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

  // A darker apron and narrower mowing lanes make the pitch read more naturally.
  addBox(0, -0.045, 0, FIELD.width + 3.2, 0.08, FIELD.length + 3.2, pitchEdgeMaterial);
  // The full pitch uses one seamless grass texture; no opaque stripe meshes cover it.
  // Subtle technical-area and perimeter markings.
  addSegment(-FIELD.halfW-1.3, FIELD.halfL+1.2, FIELD.halfW+1.3, FIELD.halfL+1.2, lineMaterial, 0.08);
  addSegment(-FIELD.halfW-1.3, -FIELD.halfL-1.2, FIELD.halfW+1.3, -FIELD.halfL-1.2, lineMaterial, 0.08);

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

  // Large oval arena: three curved seating tiers made from low-poly segments.
  const addOvalRing = (radiusX, radiusZ, y, height, radialWidth, mat, segments = 48) => {
    for (let i = 0; i < segments; i++) {
      const a1 = (i / segments) * Math.PI * 2;
      const a2 = ((i + 1) / segments) * Math.PI * 2;
      const x1 = Math.cos(a1) * radiusX;
      const z1 = Math.sin(a1) * radiusZ;
      const x2 = Math.cos(a2) * radiusX;
      const z2 = Math.sin(a2) * radiusZ;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const length = Math.hypot(dx, dz);
      const segment = addBox((x1+x2)/2, y, (z1+z2)/2,
        radialWidth, height, length + 0.42, mat);
      segment.setEulerAngles(0, Math.atan2(dx, dz) * 180 / Math.PI, 0);
    }
  };
  // Stands begin farther from the touchlines and stay low so the camera
  // never sees a wall of seats covering the pitch.
  addOvalRing(49.0, 64.0, 1.65, 1.9, 4.0, standMaterial);
  addOvalRing(53.0, 68.0, 3.65, 1.9, 4.0, standSeatMaterial);
  addOvalRing(57.0, 72.0, 5.65, 1.8, 4.0, standMaterial);
  // Open-air upper rim: no opaque roof fascia or vertical ribs in the sightline.

  // Goals at both ends with posts, crossbars and a simple rear net frame.
  [-1, 1].forEach((side) => {
    const z = side * 52.9;
    addBox(-3.66, 1.22, z, 0.19, 2.44, 0.19, goalMaterial, null, true);
    addBox(3.66, 1.22, z, 0.19, 2.44, 0.19, goalMaterial, null, true);
    addBox(0, 2.44, z, 7.5, 0.18, 0.18, goalMaterial, null, true);
    addBox(0, 1.15, z + side * 2.3, 7.25, 0.08, 0.08, goalMaterial);
    addBox(-3.66, 1.15, z + side * 2.3, 0.08, 2.3, 0.08, goalMaterial);
    addBox(3.66, 1.15, z + side * 2.3, 0.08, 2.3, 0.08, goalMaterial);
  });

  // Pitch-side LED-style advertising boards, kept as a small number of meshes.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = -43 + i * 17.2;
      addBox(side * 35.05, 0.82, z, 0.34, 1.42, 15.8, adBoardMaterial);
      addBox(side * 35.05, 1.57, z, 0.38, 0.055, 15.8, goalMaterial);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = -23 + i * 23;
      addBox(x, 0.82, side * 53.65, 20.8, 1.42, 0.34, adBoardMaterial);
      addBox(x, 1.57, side * 53.65, 20.8, 0.055, 0.38, goalMaterial);
    }
  }

  // More defined goal nets: a few thin, low-cost mesh bars behind each goal.
  [-1, 1].forEach((side) => {
    const backZ = side * 55.15;
    for (let i = 0; i <= 4; i++) {
      const x = -3.55 + i * 1.775;
      addBox(x, 1.18, backZ, 0.035, 2.25, 0.035, netMaterial);
    }
    for (let i = 0; i < 3; i++) {
      addBox(0, 0.42 + i * 0.76, backZ, 7.1, 0.035, 0.035, netMaterial);
    }
  });

  // Compact floodlight pylons are placed outside the camera's main sightline.
  [-1, 1].forEach((side) => {
    [-1, 1].forEach((end) => {
      const x = side * 62;
      const z = end * 77;
      addBox(x, 7.8, z, 0.45, 15.6, 0.45, roofDetailMaterial);
      addBox(x, 15.9, z, 6.0, 0.35, 1.4, goalMaterial);
    });
  });
}

function makePlayer(team, number, x, z, goalkeeper = false) {
  const root = new pc.Entity("player-" + team + "-" + number);
  app.root.addChild(root);
  root.setPosition(x, 0, z);

  const shirt = goalkeeper ? (team === 0 ? keeperHomeMaterial : keeperAwayMaterial) : (team === 0 ? homeMaterial : awayMaterial);
  const shorts = team === 0 ? homeShortsMaterial : awayShortsMaterial;

  // Anatomía más natural: torso redondeado, cuello, cabeza, mangas,
  // pantalón corto, piernas separadas y botines. Se mantiene low-poly
  // para que los 22 futbolistas funcionen en Chromebook.
  const shirtMesh = addShape("capsule", root, 0, 1.12, 0, 0.49, 0.72, 0.34, shirt);
  const shortsMesh = addShape("capsule", root, 0, 0.57, 0, 0.48, 0.36, 0.32, shorts);
  addShape("cylinder", root, 0, 1.53, 0, 0.17, 0.18, 0.17, skinMaterial);
  addShape("sphere", root, 0, 1.78, 0, 0.255, 0.29, 0.25, skinMaterial);
  addShape("sphere", root, 0, 1.91, -0.025, 0.265, 0.15, 0.26, hairMaterial);

  // Brazos ligeramente separados del torso, con manos visibles.
  for (const side of [-1, 1]) {
    const arm = addShape("capsule", root, side * 0.39, 1.08, 0, 0.16, 0.48, 0.16, shirt);
    arm.setLocalEulerAngles(0, 0, side * -7);
    addShape("sphere", root, side * 0.43, 0.78, 0, 0.105, 0.11, 0.105, skinMaterial);

    // Muslos, medias y botines en piezas separadas para evitar la silueta de bloque.
    addShape("capsule", root, side * 0.155, 0.34, 0, 0.17, 0.43, 0.17, shorts);
    addShape("capsule", root, side * 0.16, 0.105, 0, 0.105, 0.31, 0.11, sockMaterial);
    addShape("box", root, side * 0.16, 0.045, -0.105, 0.17, 0.09, 0.31, shoeMaterial);
  }

  // Cuello de camiseta y pequeñas franjas frontales para dar lectura de uniforme.
  addBox(0, 1.43, 0.315, 0.18, 0.055, 0.025, shorts, root);
  addBox(-0.19, 1.13, 0.337, 0.035, 0.43, 0.018, lineMaterial, root);
  addBox(0.19, 1.13, 0.337, 0.035, 0.43, 0.018, lineMaterial, root);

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
    aiVx: 0,
    aiVz: 0,
    pressureTime: 0,
    challengeCooldown: 0,
    aiTackleCooldown: 0,
    yellowCards: 0,
    sentOff: false,
    injuredUntil: 0,
    injuryLabel: ""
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


// Official 2026 World Cup field: 48 qualified teams and the final 12-group draw.
const WORLD_CUP_GROUPS = {
  A: ["México", "Sudáfrica", "Corea del Sur", "Chequia"],
  B: ["Canadá", "Bosnia y Herzegovina", "Catar", "Suiza"],
  C: ["Brasil", "Marruecos", "Haití", "Escocia"],
  D: ["Estados Unidos", "Paraguay", "Australia", "Turquía"],
  E: ["Alemania", "Curazao", "Costa de Marfil", "Ecuador"],
  F: ["Países Bajos", "Japón", "Suecia", "Túnez"],
  G: ["Bélgica", "Egipto", "Irán", "Nueva Zelanda"],
  H: ["España", "Cabo Verde", "Arabia Saudita", "Uruguay"],
  I: ["Francia", "Senegal", "Irak", "Noruega"],
  J: ["Argentina", "Argelia", "Austria", "Jordania"],
  K: ["Portugal", "RD Congo", "Uzbekistán", "Colombia"],
  L: ["Inglaterra", "Croacia", "Ghana", "Panamá"]
};
const WORLD_CUP_FLAGS = {
  "México":"🇲🇽","Sudáfrica":"🇿🇦","Corea del Sur":"🇰🇷","Chequia":"🇨🇿",
  "Canadá":"🇨🇦","Bosnia y Herzegovina":"🇧🇦","Catar":"🇶🇦","Suiza":"🇨🇭",
  "Brasil":"🇧🇷","Marruecos":"🇲🇦","Haití":"🇭🇹","Escocia":"🏴",
  "Estados Unidos":"🇺🇸","Paraguay":"🇵🇾","Australia":"🇦🇺","Turquía":"🇹🇷",
  "Alemania":"🇩🇪","Curazao":"🇨🇼","Costa de Marfil":"🇨🇮","Ecuador":"🇪🇨",
  "Países Bajos":"🇳🇱","Japón":"🇯🇵","Suecia":"🇸🇪","Túnez":"🇹🇳",
  "Bélgica":"🇧🇪","Egipto":"🇪🇬","Irán":"🇮🇷","Nueva Zelanda":"🇳🇿",
  "España":"🇪🇸","Cabo Verde":"🇨🇻","Arabia Saudita":"🇸🇦","Uruguay":"🇺🇾",
  "Francia":"🇫🇷","Senegal":"🇸🇳","Irak":"🇮🇶","Noruega":"🇳🇴",
  "Argentina":"🇦🇷","Argelia":"🇩🇿","Austria":"🇦🇹","Jordania":"🇯🇴",
  "Portugal":"🇵🇹","RD Congo":"🇨🇩","Uzbekistán":"🇺🇿","Colombia":"🇨🇴",
  "Inglaterra":"🏴","Croacia":"🇭🇷","Ghana":"🇬🇭","Panamá":"🇵🇦"
};
const WORLD_CUP_TEAMS = Object.values(WORLD_CUP_GROUPS).flat();

function populateWorldCupSelector() {
  const select = $("worldcup-team-select");
  select.innerHTML = WORLD_CUP_TEAMS.slice().sort((a,b) => a.localeCompare(b,"es"))
    .map(team => '<option value="' + team + '">' + (WORLD_CUP_FLAGS[team] || "🌐") + ' ' + team + '</option>').join("");
  select.value = "Argentina";
}
function setStartMode(mode) {
  const quick = mode === "quick";
  $("quick-mode-button").classList.toggle("active", quick);
  $("worldcup-mode-button").classList.toggle("active", !quick);
  $("quick-match-setup").classList.toggle("hidden", !quick);
  $("worldcup-setup").classList.toggle("hidden", quick);
}
function getTournamentTeamKit(name) {
  if (TEAM_KITS[name]) return TEAM_KITS[name];
  const palette = ["#D22630","#1761A0","#F2C735","#177245","#F0F0EB","#762D91","#E06A2B","#1B284F","#39A6A3","#B51E3A","#8B9B35","#4B6CB7"];
  const index = Math.max(0, WORLD_CUP_TEAMS.indexOf(name));
  return {shirt:palette[index % palette.length],shorts:index % 3 === 0 ? "#F4F4F0" : "#202A35",keeper:"#E5B83D"};
}
function createGroupFixtures() {
  const rounds = [[[0,1],[2,3]],[[0,2],[1,3]],[[0,3],[1,2]]];
  const fixtures = [];
  Object.keys(WORLD_CUP_GROUPS).forEach(group => {
    rounds.forEach((pairs, day) => pairs.forEach((pair, i) => {
      fixtures.push({
        id:"G" + group + "-" + (day + 1) + "-" + (i + 1), stage:"GROUPS", group:group,
        matchday:day + 1, home:WORLD_CUP_GROUPS[group][pair[0]], away:WORLD_CUP_GROUPS[group][pair[1]],
        played:false, homeGoals:null, awayGoals:null, winner:null
      });
    }));
  });
  return fixtures;
}
function scoreTournamentFixture(fixture, homeGoals, awayGoals, knockout) {
  fixture.homeGoals = homeGoals;
  fixture.awayGoals = awayGoals;
  fixture.played = true;
  fixture.winner = null;
  fixture.penalties = null;
  if (!knockout) return;
  if (homeGoals === awayGoals) {
    let hp = 3 + Math.floor(Math.random() * 3);
    let ap = 3 + Math.floor(Math.random() * 3);
    while (hp === ap) { hp = 3 + Math.floor(Math.random() * 3); ap = 3 + Math.floor(Math.random() * 3); }
    fixture.penalties = [hp,ap];
    fixture.winner = hp > ap ? fixture.home : fixture.away;
  } else fixture.winner = homeGoals > awayGoals ? fixture.home : fixture.away;
}
function simulateTournamentFixture(fixture) {
  if (!fixture.played) scoreTournamentFixture(fixture,Math.floor(Math.random()*4),Math.floor(Math.random()*4),fixture.stage !== "GROUPS");
}
function tournamentScoreLabel(fixture) {
  if (!fixture.played) return "POR JUGAR";
  const score = fixture.homeGoals + "–" + fixture.awayGoals;
  return fixture.penalties ? score + " (P " + fixture.penalties[0] + "–" + fixture.penalties[1] + ")" : score;
}
function compareTournamentStats(a,b) {
  return b.points-a.points || b.gd-a.gd || b.gf-a.gf || b.wins-a.wins || a.name.localeCompare(b.name,"es");
}
function getGroupStandings(group) {
  const table = WORLD_CUP_GROUPS[group].map(name => ({
    name:name,group:group,played:0,wins:0,draws:0,losses:0,gf:0,ga:0,gd:0,points:0
  }));
  const byName = new Map(table.map(row => [row.name,row]));
  worldCupState.groupFixtures.filter(f => f.group === group && f.played).forEach(f => {
    const h = byName.get(f.home), a = byName.get(f.away);
    h.played++; a.played++; h.gf += f.homeGoals; h.ga += f.awayGoals; a.gf += f.awayGoals; a.ga += f.homeGoals;
    if (f.homeGoals > f.awayGoals) { h.wins++; h.points += 3; a.losses++; }
    else if (f.homeGoals < f.awayGoals) { a.wins++; a.points += 3; h.losses++; }
    else { h.draws++; a.draws++; h.points++; a.points++; }
  });
  table.forEach(row => row.gd = row.gf-row.ga);
  return table.sort(compareTournamentStats);
}
function getQualifiedWorldCupTeams() {
  const winners=[], runners=[], thirds=[];
  Object.keys(WORLD_CUP_GROUPS).forEach(group => {
    const table = getGroupStandings(group);
    winners.push(table[0]); runners.push(table[1]); thirds.push(table[2]);
  });
  winners.sort(compareTournamentStats); runners.sort(compareTournamentStats); thirds.sort(compareTournamentStats);
  return {winners:winners,runners:runners,bestThirds:thirds.slice(0,8)};
}
function pairAcrossGroups(left,right) {
  function search(index,available,pairs) {
    if (index === left.length) return pairs;
    for (let i=0;i<available.length;i++) {
      if (left[index].group === available[i].group) continue;
      const next=available.slice(), opponent=next.splice(i,1)[0];
      const result=search(index+1,next,pairs.concat([[left[index],opponent]]));
      if (result) return result;
    }
    return null;
  }
  return search(0,right.slice(),[]);
}
function pairRunnerUps(pool) {
  function search(rest) {
    if (!rest.length) return [];
    const first=rest[0];
    for (let i=1;i<rest.length;i++) {
      if (first.group===rest[i].group) continue;
      const next=rest.slice(1); const second=next.splice(i-1,1)[0];
      const tail=search(next);
      if (tail) return [[first,second]].concat(tail);
    }
    return null;
  }
  return search(pool.slice());
}
function makeKnockoutFixture(home,away,stage,index) {
  return {id:stage+"-"+index,stage:stage,home:home.name || home,away:away.name || away,played:false,homeGoals:null,awayGoals:null,winner:null,penalties:null};
}
function createRoundOf32() {
  const q=getQualifiedWorldCupTeams();
  const a=pairAcrossGroups(q.winners.slice(0,8),q.bestThirds) || q.winners.slice(0,8).map((x,i)=>[x,q.bestThirds[i]]);
  const b=pairAcrossGroups(q.winners.slice(8),q.runners.slice(0,4)) || q.winners.slice(8).map((x,i)=>[x,q.runners[i]]);
  const c=pairRunnerUps(q.runners.slice(4)) || q.runners.slice(4).reduce((out,x,i,list)=>{if(i%2===0)out.push([x,list[i+1]]);return out;},[]);
  return a.concat(b,c).map((pair,i)=>makeKnockoutFixture(pair[0],pair[1],"R32",i+1));
}
function simulateNonUserFixtures(fixtures) {
  fixtures.forEach(f => {
    if (!f.played && f.home!==worldCupState.team && f.away!==worldCupState.team) simulateTournamentFixture(f);
  });
}
function createNextKnockoutRound(previous,stage) {
  const winners=previous.map(f=>f.winner), next=[];
  for(let i=0;i<winners.length;i+=2) if(winners[i] && winners[i+1]) next.push(makeKnockoutFixture(winners[i],winners[i+1],stage,next.length+1));
  return next;
}
function makePodiumFixtures() {
  const semis=worldCupState.knockoutRounds[3];
  const winners=semis.map(f=>f.winner);
  const losers=semis.map(f=>f.winner===f.home?f.away:f.home);
  worldCupState.thirdPlaceFixture=makeKnockoutFixture(losers[0],losers[1],"THIRD",1);
  worldCupState.finalFixture=makeKnockoutFixture(winners[0],winners[1],"FINAL",1);
  worldCupState.stage="PODIUM";
}
function finishWorldCup() {
  const f=worldCupState.finalFixture;
  worldCupState.champion=f.winner;
  worldCupState.runnerUp=f.winner===f.home?f.away:f.home;
  worldCupState.third=worldCupState.thirdPlaceFixture.winner;
  worldCupState.currentFixture=null;
  renderWorldCupDashboard();
}
function handleWorldCupProgress() {
  if (!worldCupState) return;
  if (worldCupState.stage==="GROUPS") {
    const next=worldCupState.groupFixtures.find(f=>!f.played&&(f.home===worldCupState.team||f.away===worldCupState.team));
    if (next) { worldCupState.currentFixture=next; renderWorldCupDashboard(); return; }
    const q=getQualifiedWorldCupTeams();
    worldCupState.qualified=q.winners.concat(q.runners,q.bestThirds).map(row=>row.name);
    worldCupState.eliminatedInGroups=!worldCupState.qualified.includes(worldCupState.team);
    worldCupState.knockoutRounds=[createRoundOf32()];
    worldCupState.roundIndex=0;
    worldCupState.stage="KNOCKOUT";
  }
  while(worldCupState.stage==="KNOCKOUT") {
    const round=worldCupState.knockoutRounds[worldCupState.roundIndex];
    if(!round || !round.length) break;
    simulateNonUserFixtures(round);
    const pending=round.find(f=>!f.played&&(f.home===worldCupState.team||f.away===worldCupState.team));
    if(pending) { worldCupState.currentFixture=pending; renderWorldCupDashboard(); return; }
    round.filter(f=>!f.played).forEach(simulateTournamentFixture);
    if(worldCupState.roundIndex===3) { makePodiumFixtures(); continue; }
    const nextStage=["R16","QF","SF"][worldCupState.roundIndex];
    worldCupState.roundIndex++;
    worldCupState.knockoutRounds.push(createNextKnockoutRound(round,nextStage));
  }
  if(worldCupState.stage==="PODIUM") {
    const medal=[worldCupState.thirdPlaceFixture,worldCupState.finalFixture];
    simulateNonUserFixtures(medal);
    const pending=medal.find(f=>!f.played&&(f.home===worldCupState.team||f.away===worldCupState.team));
    if(pending) { worldCupState.currentFixture=pending; renderWorldCupDashboard(); return; }
    medal.filter(f=>!f.played).forEach(simulateTournamentFixture);
    finishWorldCup();
  }
}
function completeWorldCupUserMatch(fixture,homeGoals,awayGoals) {
  const fixtureHomeGoals = currentHome === fixture.home ? homeGoals : awayGoals;
  const fixtureAwayGoals = currentHome === fixture.home ? awayGoals : homeGoals;
  scoreTournamentFixture(fixture,fixtureHomeGoals,fixtureAwayGoals,fixture.stage!=="GROUPS");
  worldCupState.lastResult=fixture.home+" "+fixtureHomeGoals+"–"+fixtureAwayGoals+" "+fixture.away;
  worldCupState.currentFixture=null;
  currentTournamentFixture=null;
  handleWorldCupProgress();
}
function renderWorldCupGroup(group) {
  const rows=getGroupStandings(group).map((r,i)=>'<tr class="'+(r.name===worldCupState.team?'user-team':'')+'"><td>'+ (i+1) +'</td><td class="wc-country">'+(WORLD_CUP_FLAGS[r.name]||"🌐")+' '+r.name+'</td><td>'+r.played+'</td><td>'+r.wins+'</td><td>'+r.draws+'</td><td>'+r.losses+'</td><td>'+r.gf+'</td><td>'+r.ga+'</td><td>'+ (r.gd>0?"+":"") +r.gd+'</td><td class="wc-points">'+r.points+'</td></tr>').join("");
  const games=worldCupState.groupFixtures.filter(f=>f.group===group).map(f=>'<div class="wc-fixture"><span>J'+f.matchday+'</span><b>'+(WORLD_CUP_FLAGS[f.home]||"")+' '+f.home+'</b><strong>'+tournamentScoreLabel(f)+'</strong><b>'+(WORLD_CUP_FLAGS[f.away]||"")+' '+f.away+'</b></div>').join("");
  return '<div class="wc-section-head"><h3>GRUPO '+group+'</h3><label>VER GRUPO <select id="wc-group-filter">'+Object.keys(WORLD_CUP_GROUPS).map(g=>'<option value="'+g+'" '+(g===group?'selected':'')+'>Grupo '+g+'</option>').join("")+'</select></label></div><div class="wc-table-wrap"><table class="wc-table"><thead><tr><th>#</th><th>SELECCIÓN</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>PTS</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="wc-fixture-list">'+games+'</div><p class="wc-legend">PJ: partidos · GF/GC: goles a favor/en contra · DG: diferencia de goles · PTS: puntos. Desempates: puntos, DG, GF y victorias.</p>';
}
function renderKnockoutContent() {
  const names=["RONDA DE 32","OCTAVOS","CUARTOS","SEMIFINALES"];
  let html='<div class="wc-knockout-status">32 selecciones clasificadas · eliminación directa</div>';
  worldCupState.knockoutRounds.forEach((round,index)=>{
    html+='<section class="wc-round"><h3>'+names[index]+'</h3><div class="wc-bracket-list">';
    round.forEach(f=>{
      html+='<div class="wc-bracket-match '+((f.home===worldCupState.team||f.away===worldCupState.team)?'user-match':'')+'"><div><span>'+(WORLD_CUP_FLAGS[f.home]||"")+' '+f.home+'</span><b>'+(f.played?f.homeGoals:"–")+'</b></div><div><span>'+(WORLD_CUP_FLAGS[f.away]||"")+' '+f.away+'</span><b>'+(f.played?f.awayGoals:"–")+'</b></div>'+(f.penalties?'<small>Penales '+f.penalties[0]+'–'+f.penalties[1]+'</small>':'')+'</div>';
    });
    html+='</div></section>';
  });
  if(worldCupState.thirdPlaceFixture && worldCupState.finalFixture) {
    [worldCupState.thirdPlaceFixture,worldCupState.finalFixture].forEach((f)=>{
      const title=f.stage==="THIRD"?"PARTIDO POR EL TERCER LUGAR":"FINAL";
      html+='<section class="wc-round"><h3>'+title+'</h3><div class="wc-bracket-match '+((f.home===worldCupState.team||f.away===worldCupState.team)?'user-match':'')+'"><div><span>'+(WORLD_CUP_FLAGS[f.home]||"")+' '+f.home+'</span><b>'+(f.played?f.homeGoals:"–")+'</b></div><div><span>'+(WORLD_CUP_FLAGS[f.away]||"")+' '+f.away+'</span><b>'+(f.played?f.awayGoals:"–")+'</b></div>'+(f.penalties?'<small>Penales '+f.penalties[0]+'–'+f.penalties[1]+'</small>':'')+'</div></section>';
    });
  }
  return html;
}
function renderWorldCupDashboard() {
  const screen=$("tournament-screen"), content=$("wc-content"), button=$("wc-next-match");
  if(!worldCupState) return;
  $("wc-country").textContent=(WORLD_CUP_FLAGS[worldCupState.team]||"🌐")+" "+worldCupState.team.toUpperCase();
  $("wc-last-result").textContent=worldCupState.lastResult?"ÚLTIMO RESULTADO: "+worldCupState.lastResult:"TU CAMINO HACIA LA COPA";
  if(worldCupState.champion) {
    $("wc-stage").textContent="TORNEO FINALIZADO";
    content.innerHTML='<div class="wc-champion"><div class="wc-trophy">🏆</div><p>CAMPEÓN DEL MUNDO</p><h2>'+(WORLD_CUP_FLAGS[worldCupState.champion]||"🌐")+' '+worldCupState.champion+'</h2><div class="wc-podium"><span>🥈 '+worldCupState.runnerUp+'</span><span>🥉 '+worldCupState.third+'</span></div><p class="wc-result-note">'+(worldCupState.eliminatedInGroups?worldCupState.team+" quedó eliminado en la fase de grupos.":worldCupState.team===worldCupState.champion?"¡Has ganado el Mundial!":worldCupState.team+" terminó su participación en el torneo.")+'</p></div>';
    button.disabled=true; button.textContent="TORNEO FINALIZADO"; screen.classList.remove("hidden"); return;
  }
  if(worldCupState.stage==="GROUPS") {
    $("wc-stage").textContent="FASE DE GRUPOS";
    const group=worldCupState.groupFilter;
    const completed=worldCupState.groupFixtures.filter(f=>f.played&&(f.home===worldCupState.team||f.away===worldCupState.team)).length;
    const f=worldCupState.currentFixture;
    content.innerHTML='<div class="wc-next-match"><div><small>PRÓXIMO PARTIDO · JORNADA '+(f?f.matchday:3)+'</small><strong>'+(f?(WORLD_CUP_FLAGS[f.home]||"")+' '+f.home+' <i>VS</i> '+(WORLD_CUP_FLAGS[f.away]||"")+' '+f.away:'Clasificando...')+'</strong><span>Partidos jugados por tu selección: '+completed+'/3</span></div></div><div class="wc-progress"><span style="width:'+((completed/3)*100)+'%"></span></div>'+renderWorldCupGroup(group);
    button.disabled=!f; button.textContent=f?"JUGAR PARTIDO "+(completed+1)+" DE 3":"CALCULANDO...";
    $("wc-group-filter").addEventListener("change",e=>{worldCupState.groupFilter=e.target.value;renderWorldCupDashboard();});
  } else {
    const f=worldCupState.currentFixture;
    $("wc-stage").textContent=worldCupState.stage==="PODIUM"?(f&&f.stage==="THIRD"?"TERCER LUGAR":"FINAL"):["RONDA DE 32","OCTAVOS DE FINAL","CUARTOS DE FINAL","SEMIFINALES"][worldCupState.roundIndex];
    const label=f?(f.stage==="THIRD"?"PARTIDO POR EL TERCER LUGAR":f.stage==="FINAL"?"GRAN FINAL":"ELIMINACIÓN DIRECTA"):"FASE ELIMINATORIA";
    content.innerHTML='<div class="wc-next-match"><div><small>'+label+'</small><strong>'+(f?(WORLD_CUP_FLAGS[f.home]||"")+' '+f.home+' <i>VS</i> '+(WORLD_CUP_FLAGS[f.away]||"")+' '+f.away:'Procesando resultados')+'</strong><span>Los empates se resuelven en tanda de penales.</span></div></div>'+renderKnockoutContent();
    button.disabled=!f; button.textContent=f?(f.stage==="FINAL"?"JUGAR LA FINAL":f.stage==="THIRD"?"JUGAR POR EL TERCER LUGAR":"JUGAR ELIMINATORIA"):"PROCESANDO...";
  }
  screen.classList.remove("hidden");
}
function startWorldCup() {
  const team=$("worldcup-team-select").value;
  worldCupState={team:team,stage:"GROUPS",groupFixtures:createGroupFixtures(),groupFilter:Object.keys(WORLD_CUP_GROUPS).find(g=>WORLD_CUP_GROUPS[g].includes(team)),knockoutRounds:[],roundIndex:0,currentFixture:null,lastResult:"",champion:null,runnerUp:null,third:null,eliminatedInGroups:false};
  currentTournamentFixture=null;
  worldCupState.groupFixtures.forEach(f=>{if(f.home!==team&&f.away!==team)simulateTournamentFixture(f);});
  $("start-screen").classList.add("hidden");
  $("tournament-screen").classList.remove("hidden");
  if(!appStarted){app.start();appStarted=true;}else app.start();
  handleWorldCupProgress();
}
function playNextTournamentMatch() {
  if(!worldCupState||!worldCupState.currentFixture||worldCupState.champion) return;
  currentTournamentFixture=worldCupState.currentFixture;
  // The user's chosen nation is always the home-side controlled team in the 3D match.
  const home = currentTournamentFixture.home === worldCupState.team
    ? currentTournamentFixture.home : currentTournamentFixture.away;
  const away = home === currentTournamentFixture.home
    ? currentTournamentFixture.away : currentTournamentFixture.home;
  startMatch(home,away,true);
}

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
    getTournamentTeamKit(currentHome) || TEAM_KITS["El Salvador"],
    getTournamentTeamKit(currentAway) || TEAM_KITS["Argentina"]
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


function loadStadiumEnvironment() {
  // 1K Poly Haven HDRI: a real midday sky with a bright sun and cloud light.
  // The asset is optional; if it cannot load, the lightweight sky fallback remains.
  try {
    if (!pc.EnvLighting || !pc.EnvLighting.generateSkyboxCubemap) return;
    const hdri = new pc.Asset("stadium-day-hdri", "texture", {
      url: "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr"
    }, {
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR
    });
    app.assets.add(hdri);
    hdri.once("load", () => {
      try {
        const texture = hdri.resource;
        const skybox = pc.EnvLighting.generateSkyboxCubemap(texture);
        const lighting = pc.EnvLighting.generateLightingSource(texture);
        const envAtlas = pc.EnvLighting.generateAtlas(lighting);
        lighting.destroy();
        app.scene.skybox = skybox;
        app.scene.envAtlas = envAtlas;
        app.scene.skyboxIntensity = 0.9;
        app.scene.skyboxMip = 0;
        if (visibleSunDisc) visibleSunDisc.enabled = false;
        if (visibleSunGlow) visibleSunGlow.enabled = false;
      } catch (error) {
        console.warn("No se pudo preparar el cielo HDR; se conserva la iluminación base.", error);
      }
    });
    hdri.once("error", () => console.warn("No se pudo descargar el cielo HDR; se conserva el cielo de respaldo."));
    app.assets.load(hdri);
  } catch (error) {
    console.warn("El entorno HDR no está disponible en este dispositivo.", error);
  }
}

function installStadiumShaders() {
  // One lightweight compose pass: cinematic contrast, natural grass color
  // and a very soft edge vignette. No blur or multi-pass sampling.
  try {
    if (!pc.CameraFrame || !pc.CameraFrameEffect || !pc.COMPOSESLOT_LDR) {
      console.warn("CameraFrame no disponible; se mantiene el renderizado estándar.");
      return;
    }
    cameraFrame = new pc.CameraFrame(app, camera.camera);
    cameraFrame.rendering.toneMapping = pc.TONEMAP_ACES;
    cameraFrame.rendering.gammaCorrection = pc.GAMMA_SRGB;
    const glsl = `
      vec3 applyStadiumLook(vec3 color, vec2 uv) {
        vec3 graded = clamp((color - vec3(0.5)) * 1.055 + vec3(0.5), 0.0, 1.0);
        graded *= vec3(1.018, 1.032, 0.992);
        float edge = smoothstep(0.30, 0.82, length(uv - vec2(0.5)));
        float vignette = 1.0 - edge * 0.13;
        return clamp(graded * vignette, 0.0, 1.0);
      }
    `;
    const wgsl = `
      fn applyStadiumLook(color: vec3f, uv: vec2f) -> vec3f {
        var graded = clamp((color - vec3f(0.5, 0.5, 0.5)) * 1.055 + vec3f(0.5, 0.5, 0.5),
          vec3f(0.0, 0.0, 0.0), vec3f(1.0, 1.0, 1.0));
        graded *= vec3f(1.018, 1.032, 0.992);
        let edge = smoothstep(0.30, 0.82, length(uv - vec2f(0.5, 0.5)));
        let vignette = 1.0 - edge * 0.13;
        return clamp(graded * vignette, vec3f(0.0, 0.0, 0.0), vec3f(1.0, 1.0, 1.0));
      }
    `;
    stadiumLookShader = new pc.CameraFrameEffect(app.graphicsDevice, "stadiumLook", {
      slot: pc.COMPOSESLOT_LDR,
      glsl,
      wgsl
    });
    cameraFrame.addEffect(stadiumLookShader);
    cameraFrame.update();
  } catch (error) {
    cameraFrame = null;
    stadiumLookShader = null;
    console.warn("No se pudo activar el shader cinematográfico; el juego seguirá con gráficos estándar.", error);
  }
}

function buildScene() {
  // Natural daylight: a bright sky fill plus a warm directional sun.
  app.scene.ambientLight = new pc.Color(0.48, 0.55, 0.62);
  const sun = new pc.Entity("sun");
  sun.addComponent("light", {
    type: "directional",
    color: new pc.Color(1.0, 0.91, 0.76),
    intensity: 1.75,
    castShadows: true,
    shadowResolution: 1024,
    shadowType: pc.SHADOW_PCF3,
    normalOffsetBias: 0.035,
    shadowBias: 0.0008
  });
  app.root.addChild(sun);
  sun.setEulerAngles(48, 28, 0);

  camera = new pc.Entity("broadcast-camera");
  camera.addComponent("camera", {
    clearColor: new pc.Color(0.42, 0.66, 0.82),
    fov: 58,
    nearClip: 0.1,
    farClip: 260
  });
  app.root.addChild(camera);
  camera.setPosition(0, 145, 0);
  camera.lookAt(0, 0, 0);

  // A visible sun disc is attached to the camera so it stays in the sky
  // without affecting gameplay or requiring a heavy skybox.
  const sunDiscMaterial = new pc.StandardMaterial();
  sunDiscMaterial.diffuse.set(1.0, 0.78, 0.38);
  sunDiscMaterial.emissive.set(1.0, 0.62, 0.22);
  sunDiscMaterial.emissiveIntensity = 2.0;
  sunDiscMaterial.useLighting = false;
  sunDiscMaterial.update();
  const sunDisc = visibleSunDisc = new pc.Entity("visible-sun-disc");
  sunDisc.addComponent("render", { type: "sphere" });
  sunDisc.render.material = sunDiscMaterial;
  sunDisc.render.castShadows = false;
  sunDisc.setLocalPosition(-72, 54, -190);
  sunDisc.setLocalScale(8, 8, 8);
  camera.addChild(sunDisc);

  const sunGlowMaterial = new pc.StandardMaterial();
  sunGlowMaterial.diffuse.set(1.0, 0.72, 0.35);
  sunGlowMaterial.emissive.set(1.0, 0.48, 0.12);
  sunGlowMaterial.emissiveIntensity = 0.7;
  sunGlowMaterial.opacity = 0.16;
  sunGlowMaterial.blendType = pc.BLEND_ADDITIVE;
  sunGlowMaterial.depthWrite = false;
  sunGlowMaterial.useLighting = false;
  sunGlowMaterial.update();
  const sunGlow = visibleSunGlow = new pc.Entity("visible-sun-glow");
  sunGlow.addComponent("render", { type: "sphere" });
  sunGlow.render.material = sunGlowMaterial;
  sunGlow.render.castShadows = false;
  sunGlow.setLocalPosition(-72, 54, -190);
  sunGlow.setLocalScale(15, 15, 15);
  camera.addChild(sunGlow);

  installStadiumShaders();
  loadStadiumEnvironment();
  applyCameraView();

  loadPitchTexture();
  buildStadium();
  buildCrowd();
  buildPlayers();
  buildOfficials();
  buildCoaches();
  buildBall();

  // Only footballers cast dynamic shadows; the pitch and scenery receive them.
  for (const player of allPlayers()) {
    player.root.forEach((child) => {
      if (child.render) child.render.castShadows = true;
    });
  }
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

function buildCrowd() {
  crowdMembers = [];
  crowdMaterials = [
    material(0.62,0.12,0.1), material(0.08,0.2,0.58),
    material(0.82,0.76,0.62), material(0.08,0.42,0.22),
    material(0.72,0.72,0.7), material(0.68,0.29,0.08),
    material(0.28,0.12,0.48), material(0.055,0.06,0.07)
  ];
  let index = 0;
  // Two continuous spectator tiers follow the oval shape of the stadium.
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      const rx = 47.0 + row * 3.0;
      const rz = 62.0 + row * 3.2;
      const x = Math.cos(angle) * rx;
      const z = Math.sin(angle) * rz;
      const y = row === 0 ? 2.75 : 4.65;
      const entity = addShape("sphere", null, x, y, z, 0.29, 0.38, 0.27,
        crowdMaterials[index % crowdMaterials.length]);
      crowdMembers.push({entity,x,y,z,phase:index*1.71,amplitude:0.035+(index%4)*0.014});
      index++;
    }
  }
}
function makeOfficial(name,x,z,assistant=false) {
  const root=new pc.Entity(name);
  app.root.addChild(root);
  root.setPosition(x,0,z);
  addBox(0,0.98,0,0.58,0.9,0.34,refereeMaterial,root);
  addBox(0,0.48,0,0.54,0.28,0.32,darkMaterial,root);
  addShape("sphere",root,0,1.62,0,0.34,0.38,0.34,skinMaterial);
  addShape("sphere",root,0,1.79,-0.02,0.35,0.15,0.35,hairMaterial);
  const flag=assistant ? addBox(0.43,1.12,0.02,0.09,0.32,0.06,flagMaterial,root) : null;
  return {root,x,z,assistant,flag};
}


function buildCoaches() {
  const suit = material(0.045, 0.065, 0.075, 0.72);
  const shirt = material(0.82, 0.84, 0.78, 0.78);
  const clipboard = material(0.42, 0.25, 0.11, 0.7);
  for (const side of [-1, 1]) {
    const root = new pc.Entity(side < 0 ? "coach-home" : "coach-away");
    app.root.addChild(root);
    root.setPosition(side * 38.0, 0, 0);
    addBox(0, 1.02, 0, 0.72, 0.98, 0.4, suit, root);
    addBox(0, 1.06, 0.215, 0.22, 0.56, 0.035, shirt, root);
    addShape("sphere", root, 0, 1.78, 0, 0.32, 0.34, 0.31, skinMaterial);
    addShape("sphere", root, 0, 1.94, -0.02, 0.33, 0.14, 0.32, hairMaterial);
    addBox(-0.48, 1.0, 0.18, 0.28, 0.4, 0.06, clipboard, root);
    root.setEulerAngles(0, side < 0 ? 90 : -90, 0);
    // A low bench behind each technical area marks the coaching zone.
    addBox(side * 38.0, 0.38, 2.1, 2.6, 0.35, 0.72, standSeatMaterial);
    addBox(side * 38.0, 0.62, 2.1, 2.6, 0.08, 0.72, roofDetailMaterial);
  }
}

function buildOfficials() {
  centerOfficial=makeOfficial("referee-main",0,0,false);
  officials=[centerOfficial,makeOfficial("assistant-referee-left",-FIELD.halfW-1,0,true),
    makeOfficial("assistant-referee-right",FIELD.halfW+1,0,true)];
  centerOfficial.yellowCard=addBox(-0.43,1.22,0.02,0.13,0.22,0.045,yellowCardMaterial,centerOfficial.root);
  centerOfficial.redCard=addBox(-0.43,1.22,0.02,0.13,0.22,0.045,redCardMaterial,centerOfficial.root);
  centerOfficial.yellowCard.enabled=false;
  centerOfficial.redCard.enabled=false;
  centerOfficial.cardUntil=0;
}

function moveOfficialTo(official,x,z,speed,dt) {
  const dx=x-official.x, dz=z-official.z;
  const length=Math.hypot(dx,dz);
  if(length>0.08) {
    const step=Math.min(length,speed*dt);
    official.x+=dx/length*step;
    official.z+=dz/length*step;
    official.root.setPosition(official.x,0,official.z);
    official.root.setEulerAngles(0,Math.atan2(dx,dz)*180/Math.PI,0);
  }
}

function updateOfficials(dt) {
  if(!officials.length) return;
  const target=possession || ball;
  const dx=centerOfficial.x-target.x, dz=centerOfficial.z-target.z;
  const length=Math.hypot(dx,dz)||1;
  const desiredX=clamp(target.x+dx/length*3.8,-FIELD.halfW+2,FIELD.halfW-2);
  const desiredZ=clamp(target.z+dz/length*3.8,-FIELD.halfL+2,FIELD.halfL-2);
  moveOfficialTo(centerOfficial,desiredX,desiredZ,7.0,dt);
  moveOfficialTo(officials[1],-FIELD.halfW-1.0,clamp(ball.z-3,-FIELD.halfL+2,FIELD.halfL-2),7.5,dt);
  moveOfficialTo(officials[2],FIELD.halfW+1.0,clamp(ball.z+3,-FIELD.halfL+2,FIELD.halfL-2),7.5,dt);
  if(centerOfficial.cardUntil && elapsed>centerOfficial.cardUntil) {
    centerOfficial.yellowCard.enabled=false;
    centerOfficial.redCard.enabled=false;
    centerOfficial.cardUntil=0;
  }
}

function updateCrowd(dt) {
  const cheering=elapsed<crowdPulseUntil;
  for(const spectator of crowdMembers) {
    const amplitude=spectator.amplitude*(cheering?4.5:1);
    const y=spectator.y+Math.sin(elapsed*(cheering?8.5:3.2)+spectator.phase)*amplitude;
    spectator.entity.setPosition(spectator.x,y,spectator.z);
  }
}

function updateCardSummary() {
  const home=$("home-card-count"), away=$("away-card-count");
  if(home) home.textContent="🟨 "+matchDiscipline[0].yellow+"  🟥 "+matchDiscipline[0].red;
  if(away) away.textContent="🟨 "+matchDiscipline[1].yellow+"  🟥 "+matchDiscipline[1].red;
}

function checkMinimumPlayers() {
  if(!active || ended) return false;
  for(let team=0;team<2;team++) {
    const remaining=teams[team].filter(p=>!p.sentOff).length;
    if(remaining<7) {
      if(team===0) awayScore=Math.max(awayScore,3);
      else homeScore=Math.max(homeScore,3);
      ui.homeScore.textContent=String(homeScore);
      ui.awayScore.textContent=String(awayScore);
      ui.state.textContent="PARTIDO ABANDONADO";
      announce("PARTIDO ABANDONADO: UN EQUIPO TIENE MENOS DE 7 JUGADORES");
      finishMatch();
      return true;
    }
  }
  return false;
}

function issueCard(player,type,notify=true) {
  if(!player || player.sentOff) return;
  if(type==="red") {
    matchDiscipline[player.team].red++;
    player.sentOff=true;
    player.root.enabled=false;
    if(centerOfficial) {
      centerOfficial.redCard.enabled=true;
      centerOfficial.yellowCard.enabled=false;
      centerOfficial.cardUntil=elapsed+1.8;
    }
    if(notify) announce("¡TARJETA ROJA! JUGADOR "+player.number+" EXPULSADO");
  } else {
    player.yellowCards=(player.yellowCards||0)+1;
    matchDiscipline[player.team].yellow++;
    if(centerOfficial) {
      centerOfficial.yellowCard.enabled=true;
      centerOfficial.redCard.enabled=false;
      centerOfficial.cardUntil=elapsed+1.8;
    }
    if(player.yellowCards>=2) {
      matchDiscipline[player.team].red++;
      player.sentOff=true;
      player.root.enabled=false;
      if(notify) announce("¡SEGUNDA AMARILLA! JUGADOR "+player.number+" EXPULSADO");
    } else {
      if(notify) announce("¡TARJETA AMARILLA! JUGADOR "+player.number);
    }
  }
  if(player===selectedPlayer && player.sentOff) {
    const options=teams[0].filter(p=>!p.sentOff && !p.goalkeeper);
    selectedPlayer=nearestPlayer(options,ball.x,ball.z).player || teams[0].find(p=>!p.sentOff);
    updatePlayerHud();
  }
  updateCardSummary();
  checkMinimumPlayers();
}

function awardFoul(attackingTeam,fouledPlayer,x,z,offender,cardType=null) {
  const defendingTeam=1-attackingTeam;
  const penalty=isInsidePenaltyArea(defendingTeam,x,z);
  let cardText="";
  if(offender && cardType) {
    cardText=cardType==="red"?" · TARJETA ROJA":
      (offender.yellowCards>0?" · SEGUNDA AMARILLA Y ROJA":" · TARJETA AMARILLA");
  }
  const message=penalty?"¡PENAL! FALTA DENTRO DEL ÁREA":"¡FALTA! TIRO LIBRE";
  setRestart(penalty?"penalty":"free-kick",attackingTeam,x,z,message+cardText);
  if(offender && cardType) issueCard(offender,cardType,false);
  crowdPulseUntil=elapsed+1.6;
}

function setRestart(type,team,x,z,message,options={}) {
  if (type !== "kickoff") playMatchSound("whistle");
  const direction=attackDirection(team);
  let spotX=clamp(x,-FIELD.halfW+0.6,FIELD.halfW-0.6);
  let spotZ=clamp(z,-FIELD.halfL+0.6,FIELD.halfL-0.6);
  if(type==="penalty") { spotX=0; spotZ=direction*41.5; }
  if(type==="goal-kick") { spotX=clamp(x,-8,8); spotZ=ownGoalSign(team)*46.2; }
  if(type==="corner") { spotX=(x<0?-1:1)*33.25; spotZ=ownGoalSign(1-team)*51.4; }
  if(type==="throw-in") { spotX=(x<0?-1:1)*34.25; spotZ=clamp(z,-FIELD.halfL+1,FIELD.halfL-1); }

  const takers=teams[team].filter(p=>!p.sentOff && !p.goalkeeper);
  const taker=nearestPlayer(takers,spotX,spotZ).player || teams[team].find(p=>!p.sentOff);
  const timedRestart = team===0 && (type==="throw-in" || type==="goal-kick");
  restart={type,team,x:spotX,z:spotZ,taker,remaining:timedRestart?5.0:(team===1?0.95:0.25),
    countdownShown:timedRestart?5:null,direct:options.direct!==false};
  possession=null;
  possessionTime=0;
  penaltyKickActive=type==="penalty";
  ball.x=spotX; ball.y=0.38; ball.z=spotZ;
  ball.vx=0; ball.vy=0; ball.vz=0;
  if(taker) {
    taker.x=clamp(spotX+(type==="throw-in"?(x<0?1.1:-1.1):0),-FIELD.halfW+0.8,FIELD.halfW-0.8);
    taker.z=clamp(spotZ,-FIELD.halfL+0.8,FIELD.halfL-0.8);
    taker.root.setPosition(taker.x,0,taker.z);
    if(team===0) { selectedPlayer=taker; updatePlayerHud(); }
  }
  if(selectedPlayer && selectedPlayer.sentOff) {
    selectedPlayer=teams[0].find(p=>!p.sentOff && !p.goalkeeper) || teams[0].find(p=>!p.sentOff);
    updatePlayerHud();
  }
  ui.state.textContent=type==="penalty"?"PENAL":type==="throw-in"?"SAQUE DE BANDA":type==="corner"?"SAQUE DE ESQUINA":type==="goal-kick"?"SAQUE DE META":"TIRO LIBRE";
  const controlsHint=type==="penalty"?" · ESPACIO: LANZAR":(type==="throw-in"||type==="corner"||type==="goal-kick")?" · X: REANUDAR":" · ESPACIO: DISPARO / X: PASE";
  announce(message+(team===0?controlsHint:""));
}

function isOffsidePosition(attackingTeam,receiver) {
  if(!receiver || receiver.sentOff) return false;
  const direction=attackDirection(attackingTeam);
  const receiverProgress=receiver.z*direction;
  const ballProgress=ball.z*direction;
  if(receiverProgress<=0 || receiverProgress<=ballProgress+0.55) return false;
  const defenders=teams[1-attackingTeam].filter(p=>!p.sentOff)
    .map(p=>p.z*direction).sort((a,b)=>b-a);
  const secondLast=defenders.length>1?defenders[1]:-FIELD.halfL;
  return receiverProgress>secondLast+0.55;
}

function callOffside(attackingTeam,receiver) {
  const defendingTeam=1-attackingTeam;
  const x=receiver?receiver.x:ball.x, z=receiver?receiver.z:ball.z;
  setRestart("free-kick",defendingTeam,x,z,"¡FUERA DE JUEGO! TIRO LIBRE INDIRECTO",{direct:false});
}

function chooseRestartReceiver(team,taker,type) {
  const mates=teams[team].filter(p=>p!==taker && !p.sentOff && !p.goalkeeper);
  if(!mates.length) return null;
  const direction=attackDirection(team);
  let best=null,bestScore=Infinity;
  for(const mate of mates) {
    const d=Math.hypot(mate.x-taker.x,mate.z-taker.z);
    const forward=(mate.z-taker.z)*direction;
    let score=d-Math.max(0,forward)*0.22;
    if(type==="corner") score=Math.hypot(mate.x,mate.z-direction*43)*0.8+d*0.15;
    if(type==="goal-kick") score=d-Math.max(0,forward)*0.42;
    if(score<bestScore) {bestScore=score;best=mate;}
  }
  return best;
}

function takeRestart(action="pass") {
  if(!restart) return false;
  const r=restart, team=r.team, taker=r.taker;
  const direction=attackDirection(team);
  const shouldShoot=r.type==="penalty" ||
    (r.type==="free-kick" && r.direct && action==="shoot" && Math.abs(direction*FIELD.halfL-r.z)<31);
  if(shouldShoot && taker) {
    const speed=r.type==="penalty"?29:26;
    const targetX=r.type==="penalty"?0:clamp(-taker.x*0.12,-4.5,4.5);
    const targetZ=direction*FIELD.halfL;
    const length=Math.max(1,Math.hypot(targetX-taker.x,targetZ-taker.z));
    restart=null; penaltyKickActive=false;
    releaseBall((targetX-taker.x)/length*speed,5.2,(targetZ-taker.z)/length*speed,team);
    if(r.type==="penalty") penaltyDoubleTouchKicker=taker;
    announce(r.type==="penalty"?"¡LANZAMIENTO DE PENAL!":"¡TIRO LIBRE DIRECTO!");
    return true;
  }
  const receiver=chooseRestartReceiver(team,taker,r.type);
  const tx=receiver?receiver.x:(taker?taker.x:0);
  const tz=receiver?receiver.z:(taker?taker.z+direction*12:direction*12);
  const dx=tx-(taker?taker.x:ball.x), dz=tz-(taker?taker.z:ball.z);
  const length=Math.max(1,Math.hypot(dx,dz));
  let speed=17,vy=1.0;
  if(r.type==="throw-in") {speed=12.5;vy=3.4;}
  else if(r.type==="corner") {speed=17.5;vy=5.8;}
  else if(r.type==="goal-kick") {speed=19.5;vy=4.8;}
  else if(r.type==="free-kick") {speed=15.5;vy=2.6;}
  restart=null; penaltyKickActive=false;
  releaseBall(dx/length*speed,vy,dz/length*speed,team);
  announce(r.type==="throw-in"?"SAQUE DE BANDA":r.type==="corner"?"SAQUE DE ESQUINA":r.type==="goal-kick"?"SAQUE DE META":"JUGADA A BALÓN PARADO");
  return true;
}

function updateRestart(dt) {
  if(!restart) return;
  restart.remaining-=dt;
  if(restart.team===0 && (restart.type==="throw-in" || restart.type==="goal-kick")) {
    const seconds=Math.max(0,Math.ceil(restart.remaining));
    if(seconds===0) {
      const expired=restart;
      if(expired.type==="throw-in") {
        setRestart("throw-in",1,expired.x,expired.z,"¡SE AGOTÓ EL TIEMPO! SAQUE DE BANDA PARA EL RIVAL");
      } else {
        setRestart("corner",1,expired.x,FIELD.halfL,"¡SE AGOTÓ EL TIEMPO! CÓRNER PARA EL RIVAL");
      }
      return;
    }
    if(seconds!==restart.countdownShown) {
      restart.countdownShown=seconds;
      announce("REANUDACIÓN: "+seconds);
    }
  }
  if(restart && restart.team===1 && restart.remaining<=0) {
    const goalDistance=Math.abs(attackDirection(1)*FIELD.halfL-restart.z);
    const action=restart.type==="penalty" ||
      (restart.type==="free-kick" && restart.direct && goalDistance<26) ? "shoot":"pass";
    takeRestart(action);
  }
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

// Measure how close an opponent is to the straight passing lane. Only
// defenders between the passer and receiver can intercept this pass.
function assessPassLane(from, to, defenders, blockRadius = 1.85) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSquared = dx * dx + dz * dz;
  let closest = Infinity;
  let blocker = null;

  if (lengthSquared < 0.01) return { blocked: true, closest: 0, blocker: null };

  for (const defender of defenders) {
    const projection = ((defender.x - from.x) * dx + (defender.z - from.z) * dz) / lengthSquared;
    if (projection < 0.05 || projection > 0.97) continue;
    const nearestX = from.x + dx * projection;
    const nearestZ = from.z + dz * projection;
    const laneDistance = Math.hypot(defender.x - nearestX, defender.z - nearestZ);
    if (laneDistance < closest) {
      closest = laneDistance;
      blocker = defender;
    }
  }

  return { blocked: closest < blockRadius, closest, blocker };
}

// A marked receiver does not stand still waiting for a pass. They look for
// a new pocket of space with a clear lane back to the ball carrier.
function findRivalSupportRun(player, carrier, defenders, teammates) {
  if (!carrier || player === carrier) return null;

  const marker = nearestPlayer(defenders, player.x, player.z);
  const currentLane = assessPassLane(carrier, player, defenders);
  const isMarked = marker.distance < 6.8 || currentLane.blocked;

  if (!isMarked) {
    player.aiRunTarget = null;
    return null;
  }

  // Keep a chosen run briefly to stop the player oscillating between options.
  if (player.aiRunTarget && elapsed < player.aiRunUntil) {
    const lane = assessPassLane(carrier, player.aiRunTarget, defenders, 1.7);
    if (!lane.blocked) return player.aiRunTarget;
  }

  const direction = attackDirection(1);
  const options = [
    [-11, 9], [11, 9], [-9, 3], [9, 3],
    [-13, -2], [13, -2], [0, 12], [0, -5]
  ];
  let best = null;
  let bestScore = -Infinity;

  for (const [offsetX, offsetZ] of options) {
    const candidate = {
      x: clamp(player.x + offsetX, -FIELD.halfW + 3, FIELD.halfW - 3),
      z: clamp(player.z + offsetZ * direction, -FIELD.halfL + 4, FIELD.halfL - 4)
    };
    const lane = assessPassLane(carrier, candidate, defenders, 1.9);
    const nearestOpponent = nearestPlayer(defenders, candidate.x, candidate.z);
    const nearestMate = nearestPlayer(
      teammates.filter((mate) => mate !== player && mate !== carrier),
      candidate.x,
      candidate.z
    );
    const runDistance = Math.hypot(candidate.x - player.x, candidate.z - player.z);
    const carrierDistance = Math.hypot(candidate.x - carrier.x, candidate.z - carrier.z);
    const forwardRun = (candidate.z - player.z) * direction;

    let score = Math.min(nearestOpponent.distance, 13) * 1.25;
    score += lane.blocked ? -11 : 8 + Math.min(lane.closest, 8) * 0.35;
    score += Math.min(nearestMate.distance, 10) * 0.28;
    score += Math.min(forwardRun, 12) * 0.22;
    score -= carrierDistance * 0.16;
    score -= runDistance * 0.12;

    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (best) {
    player.aiRunTarget = best;
    player.aiRunUntil = elapsed + 1.25;
  }
  return best;
}

function findRivalDribbleTarget(carrier, defenders) {
  if (carrier.aiDribbleTarget && elapsed < carrier.aiDribbleUntil) {
    const retained = carrier.aiDribbleTarget;
    const lane = assessPassLane(carrier, retained, defenders, 1.65);
    const pressureAtTarget = nearestPlayer(defenders, retained.x, retained.z).distance;
    if (!lane.blocked && pressureAtTarget > 2.3) return retained;
  }

  const direction = attackDirection(1);
  const options = [
    [0, 6], [0, 10], [0, 14],
    [-5, 7], [5, 7], [-8, 10], [8, 10],
    [-10, 4], [10, 4], [-4, 15], [4, 15],
    [-7, -2], [7, -2]
  ];
  let best = null;
  let bestScore = -Infinity;

  for (const [side, forward] of options) {
    const candidate = {
      x: clamp(carrier.x + side, -FIELD.halfW + 2.5, FIELD.halfW - 2.5),
      z: clamp(carrier.z + direction * forward, -FIELD.halfL + 3, FIELD.halfL - 3)
    };
    const lane = assessPassLane(carrier, candidate, defenders, 1.7);
    const nearestOpponent = nearestPlayer(defenders, candidate.x, candidate.z);
    const progress = (candidate.z - carrier.z) * direction;
    const centerBonus = 4 - Math.abs(candidate.x) * 0.06;
    let score = Math.min(nearestOpponent.distance, 14) * 1.25;
    score += lane.blocked ? -14 : 7 + Math.min(lane.closest, 8) * 0.3;
    score += progress * 0.62 + centerBonus;
    score -= Math.abs(side) * 0.12;

    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (best) {
    carrier.aiDribbleTarget = best;
    carrier.aiDribbleUntil = elapsed + 0.55;
  }
  return best;
}

function chooseRivalShotTarget(carrier, defenders) {
  const direction = attackDirection(1);
  const goalZ = direction * FIELD.halfL;
  const distanceToGoal = Math.abs(goalZ - carrier.z);
  if (distanceToGoal > 24 || Math.abs(carrier.x) > 20) return null;

  const targets = [-2.8, 0, 2.8];
  let best = null;
  let bestScore = -Infinity;

  for (const x of targets) {
    const point = { x, z: goalZ };
    const lane = assessPassLane(carrier, point, defenders, 2.0);
    if (lane.blocked) continue;
    const keeper = teams[0][0];
    const keeperDistance = keeper ? Math.hypot(keeper.x - x, keeper.z - goalZ) : 10;
    const score = Math.min(lane.closest, 12) * 0.9
      + Math.min(keeperDistance, 10) * 0.6
      - Math.abs(x - carrier.x) * 0.08;
    if (score > bestScore) {
      bestScore = score;
      best = point;
    }
  }
  return best;
}

function movePlayerToward(p, targetX, targetZ, speed, dt) {
  const dx = targetX - p.x;
  const dz = targetZ - p.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.12 || dt <= 0) {
    p.speed = 0;
    p.aiVx = 0;
    p.aiVz = 0;
    return;
  }
  const oldX = p.x;
  const oldZ = p.z;
  const injuryFactor = p.injuredUntil > elapsed ? 0.58 : 1;
  const step = Math.min(length, speed * injuryFactor * dt);
  const nx = dx / length;
  const nz = dz / length;
  p.x += nx * step;
  p.z += nz * step;
  p.x = clamp(p.x, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
  p.z = clamp(p.z, -FIELD.halfL + 1.2, FIELD.halfL - 1.2);
  p.aiVx = (p.x - oldX) / dt;
  p.aiVz = (p.z - oldZ) / dt;
  p.speed = speed;
  p.root.setPosition(p.x, 0, p.z);
  p.root.setEulerAngles(0, Math.atan2(nx, nz) * 180 / Math.PI, 0);
}

function givePossession(player, announcement = "") {
  if (!player || player.sentOff || restart) return false;
  lastTouchTeam=player.team;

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

function injurePlayer(player, chance = 0.12) {
  if (!player || player.sentOff || player.injuredUntil > elapsed || Math.random() > chance) return false;
  const duration = 24 + Math.random() * 26;
  player.injuredUntil = elapsed + duration;
  player.injuryLabel = duration > 38 ? "molestia muscular" : "golpe";
  if (player === selectedPlayer) updatePlayerHud();
  announce("¡JUGADOR " + player.number + " LESIONADO! " + player.injuryLabel.toUpperCase());
  return true;
}

function updatePlayerCooldowns(dt) {
  for (const player of allPlayers()) {
    player.challengeCooldown = Math.max(0, (player.challengeCooldown || 0) - dt);
    player.aiTackleCooldown = Math.max(0, (player.aiTackleCooldown || 0) - dt);
    if (player.injuredUntil && elapsed >= player.injuredUntil) {
      player.injuredUntil = 0;
      player.injuryLabel = "";
      if (player === selectedPlayer) updatePlayerHud();
      if (Math.random() < 0.25) announce("JUGADOR " + player.number + " SE RECUPERÓ");
    }
  }
}

function updateUser(dt) {
  if(restart) return;
  if (!selectedPlayer || selectedPlayer.sentOff) {
    selectedPlayer=teams[0].find(p=>!p.sentOff && !p.goalkeeper) || teams[0].find(p=>!p.sentOff);
    if(!selectedPlayer) return;
    updatePlayerHud();
  }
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
    const injuryFactor = p.injuredUntil > elapsed ? 0.58 : 1;
    const speed = (sprinting ? 10.8 : 7.0) * injuryFactor;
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

function applyCameraView(dt = 0.05) {
if (!camera) return;
const player = selectedPlayer || teams[0].find((p) => !p.goalkeeper) || null;
const bx = ball.x + ball.vx * 0.42, bz = ball.z + ball.vz * 0.42;
const speed = Math.hypot(ball.vx, ball.vz);
const deadZone = cameraView === "cooperative" ? 5.8 : 3.8;
const desiredTarget = {x:0,y:1.1,z:0};
if (cameraView === "pro" && player) {
 const direction = attackDirection(player.team);
 desiredTarget.x = player.x + ball.vx * 0.12;
 desiredTarget.z = player.z + direction * 13;
} else {
 const dx = bx-cameraTarget.x, dz = bz-cameraTarget.z;
 desiredTarget.x = Math.abs(dx)>deadZone ? cameraTarget.x+dx*0.42 : cameraTarget.x;
 desiredTarget.z = Math.abs(dz)>deadZone ? cameraTarget.z+dz*0.42 : cameraTarget.z;
 desiredTarget.x = clamp(desiredTarget.x,-FIELD.halfW+8,FIELD.halfW-8);
 desiredTarget.z = clamp(desiredTarget.z,-FIELD.halfL+13,FIELD.halfL-13);
}
const turnFactor=0.35+cameraSettings.areaTurn*1.3;
if(Math.abs(bz)>30) desiredTarget.z += clamp((bz-cameraTarget.z)*0.08*turnFactor,-5,5);
const baseHeight=cameraView==="cooperative"?84:cameraView==="pro"?35:cameraView==="dynamic"?36:68;
const height=baseHeight*cameraSettings.height, zoom=cameraSettings.zoom;
let desiredPosition;
if(cameraView==="pro" && player) {
 const direction=attackDirection(player.team);
 desiredPosition={x:player.x,y:height,z:player.z-direction*22*zoom};
} else if(cameraView==="dynamic") {
 desiredPosition={x:desiredTarget.x,y:height,z:desiredTarget.z+37*zoom};
} else {
 desiredPosition={x:desiredTarget.x+(cameraView==="cooperative"?112:88)*zoom,y:height,z:desiredTarget.z};
}
desiredPosition.y=Math.max(24,desiredPosition.y);
desiredPosition.x=clamp(desiredPosition.x,-FIELD.halfW-120,FIELD.halfW+120);
desiredPosition.z=clamp(desiredPosition.z,-FIELD.halfL-36,FIELD.halfL+36);
const alpha=cameraInitialized?1-Math.exp(-Math.max(0.001,dt)*(speed>13?2.1:3.2)):1;
cameraTarget.x+=(desiredTarget.x-cameraTarget.x)*alpha;
cameraTarget.y+=(desiredTarget.y-cameraTarget.y)*alpha;
cameraTarget.z+=(desiredTarget.z-cameraTarget.z)*alpha;
cameraPosition.x+=(desiredPosition.x-cameraPosition.x)*alpha;
cameraPosition.y+=(desiredPosition.y-cameraPosition.y)*alpha;
cameraPosition.z+=(desiredPosition.z-cameraPosition.z)*alpha;
camera.setPosition(cameraPosition.x,cameraPosition.y,cameraPosition.z);
camera.lookAt(cameraTarget.x,cameraTarget.y,cameraTarget.z);
camera.camera.fov=clamp(51/zoom,36,68);
cameraInitialized=true;
}
function updateComputerPlayers(dt) {
  // Home support players are controlled by a separate routine. The rival
  // squad has its own independent AI below and never reads selectedPlayer.
  updateHomeSupportAI(dt);
  updateRivalTeamAI(dt);
}

function updateHomeSupportAI(dt) {
  if(restart) return;
  const teamIndex = 0;
  const squad = teams[teamIndex];
  const outfield = squad.filter((player) => !player.goalkeeper && !player.sentOff);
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
    if (p.sentOff || p === selectedPlayer) continue;
    if (p.goalkeeper) {
      const goalSign = ownGoalSign(teamIndex);
      const ballInOwnBox = isInsidePenaltyArea(teamIndex, ball.x, ball.z);
      const keeperX = clamp(ball.x * (ballInOwnBox ? 0.82 : 0.42), -6.6, 6.6);
      const depth = ballInOwnBox
        ? clamp(Math.abs(ball.z) - 2.2, 43.5, 49.0)
        : 47.8;
      movePlayerToward(p, keeperX, goalSign * depth, ballInOwnBox ? 5.0 : 2.4, dt);
      continue;
    }

    let tx = p.homeX;
    let tz = p.homeZ;
    let speed = 3.2;

    if (attacking) {
      const advance = p.role === "forward" ? 5 + progress * 8
        : p.role === "midfielder" ? progress * 5 : progress * 1.5;
      tx = p.homeX * 0.72 + ball.x * 0.28;
      tz = p.homeZ + direction * advance;
      speed = p.role === "forward" ? 4.1 : 3.5;
    } else if (defending) {
      if (pressers.has(p) && ranked[0] && ranked[0].player === p) {
        let awayX = p.x - targetX;
        let awayZ = p.z - targetZ;
        let awayLength = Math.hypot(awayX, awayZ);
        if (awayLength < 0.05) {
          awayX = -1;
          awayZ = 0;
          awayLength = 1;
        }
        tx = targetX + awayX / awayLength * 1.25;
        tz = targetZ + awayZ / awayLength * 1.25;
        speed = 6.4;
      } else if (pressers.has(p)) {
        const lateral = p.x <= targetX ? -4.2 : 4.2;
        tx = clamp(targetX + lateral, -FIELD.halfW + 2, FIELD.halfW - 2);
        tz = targetZ - direction * 4.5;
        speed = 5.6;
      } else {
        tx = p.homeX + clamp((ball.x - p.homeX) * 0.12, -3.5, 3.5);
        tz = p.homeZ + direction * (p.role === "defender" ? 1.5 : 3.2);
        speed = 3.7;
      }
    } else if (p === looseBallChaser) {
      tx = ball.x;
      tz = ball.z;
      speed = 5.8;
    } else {
      tx = p.homeX + clamp((ball.x - p.homeX) * 0.1, -3, 3);
      tz = p.homeZ + direction * (p.role === "midfielder" ? 1.2 : 0.4);
      speed = 3.0;
    }
    movePlayerToward(p, tx, tz, speed, dt);
  }
}

function updateRivalTeamAI(dt) {
  if(restart) return;
  // Hold the defensive line during a penalty so the awarded kick is playable.
  if (penaltyKickActive) return;
  // This routine intentionally has no selectedPlayer, keyboard, or user-input
  // dependencies. All 11 rival players act from their own formation, roles,
  // ball position, possession, and the positions of both squads.
  const squad = teams[1];
  const outfield = squad.filter((player) => !player.goalkeeper && !player.sentOff);
  const rivalCarrier = possession && possession.team === 1 ? possession : null;
  const attacking = Boolean(rivalCarrier);
  const defending = Boolean(possession && possession.team === 0);
  const targetX = possession ? possession.x : ball.x;
  const targetZ = possession ? possession.z : ball.z;
  const ranked = outfield
    .filter((player) => player !== rivalCarrier && player.challengeCooldown <= 0)
    .map((player) => ({
      player,
      distance: Math.hypot(player.x - targetX, player.z - targetZ)
    }))
    .sort((a, b) => a.distance - b.distance);
  const defendingOwnBox = defending && isInsidePenaltyArea(1, targetX, targetZ);
  const pressCount = defendingOwnBox ? 5 : (defending ? 3 : 1);
  const pressers = new Set(ranked.slice(0, pressCount).map((item) => item.player));
  const looseBallChaser = ranked.length ? ranked[0].player : null;
  const direction = attackDirection(1);
  const progress = clamp((ball.z * direction + FIELD.halfL) / FIELD.length, 0, 1);

  for (const player of squad) {
    if(player.sentOff) continue;
    if (player.goalkeeper) {
      const ballInOwnBox = isInsidePenaltyArea(1, ball.x, ball.z);
      const keeperX = clamp(ball.x * (ballInOwnBox ? 0.88 : 0.38), -6.6, 6.6);
      const depth = ballInOwnBox
        ? clamp(Math.abs(ball.z) - 2.0, 43.5, 49.0)
        : 47.8;
      movePlayerToward(player, keeperX, -depth, ballInOwnBox ? 5.4 : 2.5, dt);
      continue;
    }

    let tx = player.homeX;
    let tz = player.homeZ;
    let speed = 3.4;

    if (attacking) {
      if (player === rivalCarrier) {
        const dribbleTarget = findRivalDribbleTarget(
          player,
          teams[0].filter((opponent) => !opponent.goalkeeper && !opponent.sentOff)
        );
        if (dribbleTarget) {
          tx = dribbleTarget.x;
          tz = dribbleTarget.z;
        } else {
          tx = clamp(-player.x * 0.12, -8, 8);
          tz = clamp(player.z + direction * 6, -FIELD.halfL + 4, FIELD.halfL - 4);
        }
        speed = 5.2;
      } else {
        const advance = player.role === "forward" ? 8 + progress * 10
          : player.role === "midfielder" ? 2 + progress * 6 : progress * 2;
        const laneShift = player.number % 2 === 0 ? 3.5 : -3.5;
        tx = clamp(player.homeX * 0.62 + rivalCarrier.x * 0.38 + laneShift, -30, 30);
        tz = clamp(player.homeZ + direction * advance, -FIELD.halfL + 3, FIELD.halfL - 3);

        const supportRun = findRivalSupportRun(
          player,
          rivalCarrier,
          teams[0].filter((opponent) => !opponent.goalkeeper),
          outfield
        );
        if (supportRun) {
          tx = supportRun.x;
          tz = supportRun.z;
          speed = 5.4;
        } else {
          speed = player.role === "forward" ? 4.7 : 3.9;
        }
      }
    } else if (defending) {
      if (pressers.has(player) && ranked[0] && ranked[0].player === player) {
        let awayX = player.x - targetX;
        let awayZ = player.z - targetZ;
        let length = Math.hypot(awayX, awayZ);
        if (length < 0.05) {
          awayX = player.number % 2 === 0 ? -1 : 1;
          awayZ = 0;
          length = 1;
        }
        // The first defender closes down the ball carrier directly instead
        // of stopping at a safe distance. Sprint hard to create real tackles.
        tx = targetX + awayX / length * 0.18;
        tz = targetZ + awayZ / length * 0.18;
        speed = length > 3.2 ? 10.4 : 8.6;
      } else if (pressers.has(player)) {
        const laneSide = player.number % 2 === 0 ? -1 : 1;
        tx = clamp(targetX + laneSide * (4.0 + player.number % 3), -FIELD.halfW + 2, FIELD.halfW - 2);
        tz = targetZ - direction * (3.5 + player.number % 2);
        speed = Math.hypot(player.x - tx, player.z - tz) > 4.5 ? 8.8 : 7.2;
      } else {
        const compactShift = clamp((ball.x - player.homeX) * 0.16, -4.5, 4.5);
        tx = player.homeX + compactShift;
        tz = player.homeZ + direction * (player.role === "defender" ? 2.0 : 3.8);
        speed = player.role === "defender" ? 4.1 : 3.8;
      }
    } else if (player === looseBallChaser) {
      tx = ball.x;
      tz = ball.z;
      speed = 10.0;
    } else {
      const supportShift = clamp((ball.x - player.homeX) * 0.12, -3.5, 3.5);
      tx = player.homeX + supportShift;
      tz = player.homeZ + direction * (player.role === "midfielder" ? 1.5 : 0.5);
      speed = 3.2;
    }

    movePlayerToward(player, tx, tz, speed, dt);
  }
}

function estimatePassArrivalTime(distance, initialSpeed) {
  const ratio = distance * BALL_EFFECTIVE_DRAG / initialSpeed;
  if (ratio >= 0.88) return 2.2;
  return clamp(-Math.log(1 - ratio) / BALL_EFFECTIVE_DRAG, 0.18, 2.2);
}

function updateRivalPossessionDecision(carrier, dt) {
  if (!carrier || carrier.team !== 1 || possession !== carrier || possessionTime < 0.45) return;

  const direction = attackDirection(1);
  const goalDistance = Math.abs(direction * FIELD.halfL - carrier.z);
  const opponents = teams[0].filter((p) => !p.sentOff);
  const nearestOpponent = nearestPlayer(opponents.filter((p) => !p.goalkeeper), carrier.x, carrier.z);
  const shotTarget = chooseRivalShotTarget(carrier, opponents);
  const shootingRange = goalDistance < 22 && Math.abs(carrier.x) < 19;

  // Attack first: take a real shooting opportunity instead of searching for
  // another pass whenever the carrier is already in a dangerous area.
  if (shotTarget && shootingRange && possessionTime > 0.8
      && nearestOpponent.distance > 1.9) {
    const shotSpeed = 28;
    const dz = shotTarget.z - carrier.z;
    const shotVX = dz !== 0 ? (shotTarget.x - carrier.x) / dz * shotSpeed : 0;
    releaseBall(shotVX, 5.1, direction * shotSpeed, 1);
    announce("DISPARO COLOCADO DE LA IA RIVAL");
    return;
  }

  const pressured = nearestOpponent.distance < 4.4;
  const passSpeed = 20.5;
  const mates = teams[1].filter((player) => player !== carrier && !player.goalkeeper && !player.sentOff);
  let target = null;
  let targetPoint = null;
  let bestScore = -Infinity;

  for (const mate of mates) {
    // Predict where the actual player will be when the pass arrives.
    // Do not aim at a distant waypoint or at the teammate's old location.
    const currentDistance = Math.hypot(mate.x - carrier.x, mate.z - carrier.z);
    if (currentDistance < 5 || currentDistance > 36) continue;

    const arrivalTime = estimatePassArrivalTime(currentDistance, passSpeed);
    const predicted = {
      x: clamp(mate.x + (mate.aiVx || 0) * arrivalTime * 0.82, -FIELD.halfW + 2, FIELD.halfW - 2),
      z: clamp(mate.z + (mate.aiVz || 0) * arrivalTime * 0.82, -FIELD.halfL + 2, FIELD.halfL - 2)
    };

    const forward = (predicted.z - carrier.z) * direction;
    const distanceToTarget = Math.hypot(predicted.x - carrier.x, predicted.z - carrier.z);
    if (distanceToTarget < 5 || distanceToTarget > 36) continue;

    // Check the whole path and the space where the receiver will control it.
    const lane = assessPassLane(carrier, predicted, opponents, 1.85);
    if (lane.blocked) continue;

    const spaceAtReception = nearestPlayer(opponents, predicted.x, predicted.z).distance;
    if (spaceAtReception < 3.6) continue;

    const forwardValue = clamp(forward, -8, 18) * 0.42;
    const openLaneValue = Math.min(lane.closest, 12) * 0.55;
    const receptionSpaceValue = Math.min(spaceAtReception, 14) * 0.78;
    const distancePenalty = distanceToTarget * 0.28;
    const backwardPenalty = forward < -4 ? 5 : 0;
    const score = forwardValue + openLaneValue + receptionSpaceValue
      - distancePenalty - backwardPenalty;

    if (score > bestScore) {
      bestScore = score;
      target = mate;
      targetPoint = predicted;
    }
  }

  // Passing is a tactical alternative, not the default action. Prefer to
  // carry forward when the dribbling lane is open; pass when under pressure
  // or when a teammate offers a clearly better forward option.
  const dribbleTarget = findRivalDribbleTarget(carrier, opponents);
  const dribbleSpace = dribbleTarget
    ? nearestPlayer(opponents, dribbleTarget.x, dribbleTarget.z).distance
    : 0;
  const safeToDrive = Boolean(dribbleTarget) && dribbleSpace > 3.8
    && nearestOpponent.distance > 3.9;
  const clearForwardOption = Boolean(targetPoint)
    && (targetPoint.z - carrier.z) * direction > 8
    && nearestPlayer(opponents, targetPoint.x, targetPoint.z).distance > 7.0
    && Math.hypot(targetPoint.x - carrier.x, targetPoint.z - carrier.z) < 25;
  const needsRelief = nearestOpponent.distance < 3.2
    || (pressured && possessionTime > 1.8)
    || !safeToDrive;
  const shouldPass = Boolean(target && targetPoint)
    && (needsRelief || clearForwardOption)
    && possessionTime > (pressured ? 1.0 : 2.1);

  if (shouldPass) {
    if(isOffsidePosition(1,target)) { callOffside(1,target); return; }
    const dx = targetPoint.x - carrier.x;
    const dz = targetPoint.z - carrier.z;
    const length = Math.max(1, Math.hypot(dx, dz));
    releaseBall(dx / length * passSpeed, 0.9, dz / length * passSpeed, 1);
    announce("PASE A UN COMPAÑERO");
    return;
  }

  // Otherwise continue the attack with the ball at the feet.
  // updateRivalTeamAI already moves the carrier along the selected free lane.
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
  penaltyDoubleTouchKicker = null;
  possession = null;
  possessionTime = 0;
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
  lastTouchTeam = team;
}

function shootBall() {
  if(restart && restart.team===0) { takeRestart("shoot"); return; }
  // Player input can only affect the user's team. Rival shots are decided by
  // updateRivalPossessionDecision() without keyboard or button input.
  if (possession && possession.team !== 0) {
    announce("EL RIVAL TIENE EL BALÓN");
    return;
  }
  let p = possession;
  if (!p && selectedPlayer && distance(selectedPlayer, ball) < 2.25) {
    p = selectedPlayer;
    possession = p;
  }
  if (!p || p.team !== 0) {
    announce("ACÉRCATE AL BALÓN PARA DISPARAR");
    return;
  }
  const direction = attackDirection(0);
  const aimX = clamp(-p.x * 0.12, -5, 5);
  releaseBall(aimX, 5.8, direction * 29, 0);
  penaltyKickActive = false;
  announce("¡DISPARO!");
}

function passBall(through = false) {
  if(restart && restart.team===0) { takeRestart("pass"); return; }
  if (!possession || possession !== selectedPlayer || possession.team !== 0) {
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
  if(isOffsidePosition(0,target)) { callOffside(0,target); return; }
  const dx = target.x - possession.x;
  const dz = target.z - possession.z;
  const length = Math.max(1, Math.hypot(dx, dz));
  const speed = through ? 23 : 17;
  releaseBall((dx / length) * speed, through ? 1.2 : 0.55, (dz / length) * speed, possession.team);
  penaltyKickActive = false;
  announce(through ? "PASE AL HUECO" : "PASE");
}

function switchPlayer() {
  const candidates = teams[0].filter((p) => !p.goalkeeper);
  const nearest = nearestPlayer(candidates, ball.x, ball.z).player;
  if (nearest) selectedPlayer = nearest;
  updatePlayerHud();
  announce("JUGADOR " + selectedPlayer.number);
}

function tackle(commitFoul = false) {
  if (!selectedPlayer || selectedPlayer.sentOff || restart) return;
  if (foulCooldown > 0) { announce("ESPERA PARA VOLVER A ENTRAR"); return; }
  const opponentCarrier = possession && possession.team !== 0 ? possession : null;
  if (opponentCarrier && distance(selectedPlayer, opponentCarrier) < (commitFoul ? 3.8 : 2.6)) {
    foulCooldown = commitFoul ? 1.6 : 0.7;
    const foulChance=commitFoul?0.34:0.055;
    if(Math.random()<foulChance) {
      if (commitFoul) injurePlayer(opponentCarrier, 0.22);
      const roll=Math.random();
      const cardType=commitFoul?(roll<0.055?"red":roll<0.64?"yellow":null):(roll<0.16?"yellow":null);
      awardFoul(1,opponentCarrier,opponentCarrier.x,opponentCarrier.z,selectedPlayer,cardType);
      return;
    }
    if (commitFoul) injurePlayer(opponentCarrier, 0.09);
    givePossession(selectedPlayer, commitFoul ? "¡ENTRADA FUERTE, BALÓN RECUPERADO!" : "¡RECUPERACIÓN!");
    return;
  }
  if (!possession && distance(selectedPlayer, ball) < 2.2 && ball.y < 1.4) {
    givePossession(selectedPlayer, "¡BALÓN RECUPERADO!");
    return;
  }
  announce(commitFoul ? "ENTRADA AGRESIVA: ACÉRCATE AL RIVAL" : "PRESIONANDO");
}

function attemptRivalTackle(carrier, nearestDefender) {
  if (penaltyKickActive || restart) return false;
  const defender = nearestDefender && nearestDefender.player;
  const distanceToCarrier = nearestDefender ? nearestDefender.distance : Infinity;

  // A tackle must make actual contact with the carrier. Being merely nearby
  // (the previous 2.65m radius) is not enough to award possession or a foul.
  const CONTACT_DISTANCE = 1.25;
  if (!defender || defender.sentOff || defender.aiTackleCooldown > 0
      || distanceToCarrier > CONTACT_DISTANCE) return false;

  const ballDistance = Math.hypot(defender.x - ball.x, defender.z - ball.z);
  if (ballDistance > 1.8) return false;

  const insideRivalPenaltyArea = isInsidePenaltyArea(1, carrier.x, carrier.z);
  defender.aiTackleCooldown = insideRivalPenaltyArea ? 0.82 : 1.0;
  defender.energy = Math.max(0, (defender.energy || 100) - 3);

  // Fouls are only possible after the defender has reached genuine contact.
  const foulChance = insideRivalPenaltyArea ? 0.24 : 0.09;
  if (Math.random() < foulChance) {
    injurePlayer(carrier, 0.2);
    carrier.pressureTime = 0;
    const roll = Math.random();
    const cardType = roll < 0.025 ? "red" : roll < 0.36 ? "yellow" : null;
    awardFoul(0, carrier, carrier.x, carrier.z, defender, cardType);
    return true;
  }

  const cleanTackleChance = distanceToCarrier < 0.82 ? 0.62 : 0.38;
  if (Math.random() < cleanTackleChance) {
    injurePlayer(carrier, 0.045);
    givePossession(defender, "¡ENTRADA AGRESIVA! EL RIVAL RECUPERA EL BALÓN");
  } else {
    announce("¡EL RIVAL SE LANZA A LA ENTRADA!");
  }
  return true;
}

function updatePossession(dt) {
  if(restart) return;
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
      .filter((player) => !player.goalkeeper && !player.sentOff && player.challengeCooldown <= 0);
    const nearestDefender = nearestPlayer(opposingTeam, carrier.x, carrier.z);
    if (carrier.team === 0) {
      // Team 1 now performs timed, aggressive tackle attempts instead of
      // waiting next to the attacker for a passive possession switch.
      if (nearestDefender.player && attemptRivalTackle(carrier, nearestDefender)) return;
      carrier.pressureTime = 0;
    } else if (nearestDefender.player && nearestDefender.distance < 1.35) {
      carrier.pressureTime = (carrier.pressureTime || 0) + dt;
      if (carrier.pressureTime > 2.5) {
        givePossession(nearestDefender.player, "¡EL DEFENSOR RECUPERA EL BALÓN!");
        return;
      }
    } else {
      carrier.pressureTime = 0;
    }

    if (carrier.team === 1) updateRivalPossessionDecision(carrier, dt);
    return;
  }

  // Keepers are considered for a catch only when the ball is inside their own box.
  const eligible = allPlayers().filter((player) =>
    !player.sentOff && player.challengeCooldown <= 0 &&
    (!player.goalkeeper || isInsidePenaltyArea(player.team, ball.x, ball.z))
  );
  const closest = nearestPlayer(eligible, ball.x, ball.z);
  if (closest.player && closest.distance < (closest.player.goalkeeper ? 2.0 : 2.15)
      && ball.y < (closest.player.goalkeeper ? 1.45 : 1.65)
      && Math.hypot(ball.vx, ball.vz) < (closest.player.goalkeeper ? 17 : 23)) {
    if(penaltyDoubleTouchKicker) {
      const kicker=penaltyDoubleTouchKicker;
      penaltyDoubleTouchKicker=null;
      if(closest.player===kicker) {
        setRestart("free-kick",1-kicker.team,ball.x,ball.z,
          "SEGUNDO TOQUE DEL LANZADOR EN EL PENAL · TIRO LIBRE INDIRECTO",{direct:false});
        return;
      }
    }
    const notice = closest.player.team === 0
      ? (closest.player === selectedPlayer ? "¡TIENES EL BALÓN!" : "BALÓN RECUPERADO")
      : "";
    givePossession(closest.player, notice);
  }
}

function updateBallPhysics(dt) {
  if (possession || restart) return;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vy -= 9.8 * dt;

  const friction = Math.pow(BALL_AIR_FRICTION, dt * 60);
  ball.vx *= friction;
  ball.vz *= friction;

  if (ball.y < 0.36) {
    ball.y = 0.36;
    if (Math.abs(ball.vy) > 1.15) ball.vy = -ball.vy * 0.38;
    else ball.vy = 0;
    const groundFriction = Math.pow(BALL_GROUND_FRICTION, dt * 60);
    ball.vx *= groundFriction;
    ball.vz *= groundFriction;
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

  // Laws-based restarts: throw-ins, corners and goal kicks.
  if (Math.abs(ball.x) > FIELD.halfW + 0.25) {
    const sideX=Math.sign(ball.x)||1;
    setRestart("throw-in",1-lastTouchTeam,sideX*FIELD.halfW,clamp(ball.z,-FIELD.halfL,FIELD.halfL),
      "SAQUE DE BANDA PARA "+(lastTouchTeam===0?currentAway:currentHome).toUpperCase());
    return;
  }
  if (Math.abs(ball.z) > FIELD.halfL + 0.25) {
    const defendingTeam=ball.z>0?0:1;
    const attackingTeam=1-defendingTeam;
    if(lastTouchTeam===defendingTeam) {
      setRestart("corner",attackingTeam,ball.x,Math.sign(ball.z)*FIELD.halfL,
        "SAQUE DE ESQUINA PARA "+(attackingTeam===0?currentHome:currentAway).toUpperCase());
    } else {
      setRestart("goal-kick",defendingTeam,clamp(ball.x,-8,8),Math.sign(ball.z)*FIELD.halfL,
        "SAQUE DE META PARA "+(defendingTeam===0?currentHome:currentAway).toUpperCase());
    }
    return;
  }
}

function resetBallToCenter() {
  penaltyKickActive = false;
  penaltyDoubleTouchKicker = null;
  restart=null;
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
      if(p.sentOff) { p.root.enabled=false; continue; }
      p.root.enabled=true;
      p.x = p.homeX;
      p.z = p.homeZ;
      p.root.setPosition(p.x, 0, p.z);
    }
  }
  selectedPlayer = teams[0].find(p=>p.number===10 && !p.sentOff) ||
    teams[0].find(p=>!p.sentOff && !p.goalkeeper) || teams[0].find(p=>!p.sentOff);
  resetBallToCenter();
  updatePlayerHud();
}

function scoreGoal(teamScored) {
  playMatchSound("goal");
  if (teamScored === 0) homeScore++;
  else awayScore++;
  ui.homeScore.textContent = String(homeScore);
  ui.awayScore.textContent = String(awayScore);
  announce("¡¡¡ GOOOOOL !!!");
  crowdPulseUntil=elapsed+4.2;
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
  ui.role.textContent = selectedPlayer.injuredUntil > elapsed
    ? "LESIONADO · " + selectedPlayer.injuryLabel.toUpperCase()
    : selectedPlayer.role === "goalkeeper" ? "PORTERO"
      : selectedPlayer.role === "defender" ? "DEFENSA"
        : selectedPlayer.role === "midfielder" ? "MEDIOCAMPISTA" : "DELANTERO";
  ui.stamina.style.width = selectedPlayer.energy + "%";
}

function updateClock() {
  const minute = Math.min(90, Math.floor((elapsed / matchDurationSeconds) * 90));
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
    if(p.sentOff) continue;
    const pos = point(p.x, p.z);
    ctx.fillStyle = p === selectedPlayer ? "#e7ff9a" : teamMapColors[0];
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, p === selectedPlayer ? 3.6 : 2.7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of teams[1]) {
    if(p.sentOff) continue;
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
  ui.state.textContent = "FINAL";
  if (worldCupState && currentTournamentFixture) {
    completeWorldCupUserMatch(currentTournamentFixture, homeScore, awayScore);
    ui.end.classList.add("hidden");
    $("tournament-screen").classList.remove("hidden");
    return;
  }
  ui.end.classList.remove("hidden");
}

function cycleCameraView() {
  const views = ["broadcast", "cooperative", "pro", "dynamic"];
  cameraView = views[(views.indexOf(cameraView) + 1) % views.length];
  cameraInitialized = false;
  const select = $("camera-view");
  if (select) select.value = cameraView;
  applyCameraView();
  announce("CÁMARA: " + (select?.selectedOptions[0]?.textContent || cameraView.toUpperCase()));
}

function updateGame(dt) {
  if (!active || paused || ended) return;
  elapsed += dt;
  foulCooldown = Math.max(0, foulCooldown - dt);
  if (elapsed >= matchDurationSeconds) {
    elapsed = matchDurationSeconds;
    updateClock();
    finishMatch();
    return;
  }

  updatePlayerCooldowns(dt);
  if(restart) {
    updateRestart(dt);
    updateOfficials(dt);
    updateCrowd(dt);
    ballEntity.setPosition(ball.x,ball.y,ball.z);
    applyCameraView(dt);
    updateClock();
    drawMinimap();
    updatePlayerHud();
    return;
  }
  updateUser(dt);
  updateComputerPlayers(dt);
  updatePossession(dt);
  updateBallPhysics(dt);
  updateOfficials(dt);
  updateCrowd(dt);

  ballEntity.setPosition(ball.x, ball.y, ball.z);
  ballEntity.rotate(dt * (ball.vz * 1.3), 0, dt * (ball.vx * 1.3));
  applyCameraView(dt);

  updateClock();
  if (announcementUntil > 0 && elapsed > announcementUntil) {
    ui.announcement.classList.remove("visible");
    announcementUntil = 0;
    if (ui.state.textContent === "¡GOL!") ui.state.textContent = "PARTIDO EN JUEGO";
  }
  drawMinimap();
  updatePlayerHud();
}

function startMatch(homeOverride = null, awayOverride = null, tournamentMatch = false) {
  startMatchAudio();
  if (tournamentMatch) {
    currentHome = homeOverride;
    currentAway = awayOverride;
  } else if (currentTournamentFixture && worldCupState) {
    currentHome = currentTournamentFixture.home;
    currentAway = currentTournamentFixture.away;
  } else {
    currentHome = ui.homeSelect.value;
    currentAway = ui.awaySelect.value;
  }
  if (currentHome === currentAway) {
    ui.awaySelect.value = currentHome === "Argentina" ? "El Salvador" : "Argentina";
    currentAway = ui.awaySelect.value;
  }
  ui.homeName.textContent = currentHome.toUpperCase();
  ui.awayName.textContent = currentAway.toUpperCase();
  applyTeamKits();
  ui.homeScore.textContent = "0";
  ui.awayScore.textContent = "0";
  ui.state.textContent = currentTournamentFixture && worldCupState
    ? (currentTournamentFixture.stage === "GROUPS"
      ? "MUNDIAL 2026 · FASE DE GRUPOS" : "MUNDIAL 2026 · ELIMINACIÓN DIRECTA")
    : "PARTIDO DE EXHIBICIÓN";
  ui.start.classList.add("hidden");
  $("tournament-screen").classList.add("hidden");
  ui.pause.classList.add("hidden");
  ui.end.classList.add("hidden");
  const durationChoice = $("match-duration");
  if (durationChoice) matchDurationSeconds = Number(durationChoice.value) || 360;
  elapsed = 0;
  homeScore = 0;
  awayScore = 0;
  matchDiscipline=[{yellow:0,red:0},{yellow:0,red:0}];
  penaltyDoubleTouchKicker=null;
  for(const p of allPlayers()) { p.yellowCards=0; p.sentOff=false; p.root.enabled=true; p.injuredUntil=0; p.injuryLabel=""; }
  updateCardSummary();
  restart=null;
  penaltyKickActive=false;
  crowdPulseUntil=0;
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
  if (paused) pauseMatchAudio(); else if (matchAudio.started) startMatchAudio();
}

function goToMenu() {
  stopMatchAudio();
  active = false;
  paused = false;
  ended = false;
  worldCupState = null;
  currentTournamentFixture = null;
  $("tournament-screen").classList.add("hidden");
  ui.pause.classList.add("hidden");
  ui.end.classList.add("hidden");
  ui.start.classList.remove("hidden");
  setStartMode("quick");
}

function bindControls() {
  bindAudioControls();
  window.addEventListener("keydown", (event) => {
    const code = event.code;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) event.preventDefault();
    keys[code] = true;
    if (event.repeat) return;
    if (code === "Space") shootBall();
    if (code === "KeyX") passBall(false);
    if (code === "KeyC") passBall(true);
    if (code === "KeyQ") switchPlayer();
    if (code === "KeyE") tackle(false);
    if (code === "KeyF") tackle(true);
    if (code === "KeyV") cycleCameraView();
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
      if (action === "tackle") tackle(false);
      if (action === "foul") tackle(true);
    });
  });

  const cameraSelect = $("camera-view");
  if (cameraSelect) cameraSelect.addEventListener("change", () => { cameraView = cameraSelect.value; cameraInitialized = false; applyCameraView(); });
  [["camera-height","height"],["camera-zoom","zoom"],["camera-area-turn","areaTurn"]].forEach(([id,key]) => { const control=$(id); if(control) control.addEventListener("input",()=>{cameraSettings[key]=Number(control.value)/100;cameraInitialized=false;applyCameraView();}); });
  $("quick-mode-button").addEventListener("click", () => setStartMode("quick"));
  $("worldcup-mode-button").addEventListener("click", () => setStartMode("worldcup"));
  $("worldcup-start-button").addEventListener("click", startWorldCup);
  $("wc-next-match").addEventListener("click", playNextTournamentMatch);
  $("wc-menu-button").addEventListener("click", goToMenu);
  $("start-button").addEventListener("click", () => {
    worldCupState = null;
    currentTournamentFixture = null;
    startMatch();
  });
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
    // Cap device pixel ratio to keep rendering smooth on school Chromebooks.
    app.graphicsDevice.maxPixelRatio = Math.min(window.devicePixelRatio || 1, 1.35);
    window.addEventListener("resize", () => app.resizeCanvas());

    initializeMaterials();
    buildScene();
    populateWorldCupSelector();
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
