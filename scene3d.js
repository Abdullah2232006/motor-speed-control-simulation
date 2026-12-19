import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ============================================================================
// Breadboard geometry constants (1 unit = ~2 hole pitches scaled for clarity)
// ============================================================================
const PITCH = 0.44;
const COLS = 30;
const BOARD_TOP_Y = 0.42;
const BOARD_THICKNESS = 0.42;
const BOARD_LEN = 32.8 * PITCH; // extra margin on left/right for labels
const BOARD_WID = 20.6 * PITCH; // rails + a-e + trench + f-j + rails

// Row Z positions (negative Z = top/back of board, positive Z = bottom/front)
const ROW_ORDER_Z = {
  'top-': -8.1 * PITCH,
  'top+': -7.1 * PITCH,
  'a': -4.9 * PITCH,
  'b': -3.9 * PITCH,
  'c': -2.9 * PITCH,
  'd': -1.9 * PITCH,
  'e': -0.9 * PITCH,
  'f': 0.9 * PITCH,
  'g': 1.9 * PITCH,
  'h': 2.9 * PITCH,
  'i': 3.9 * PITCH,
  'j': 4.9 * PITCH,
  'bot+': 7.1 * PITCH,
  'bot-': 8.1 * PITCH,
};

const ALL_ROWS = Object.keys(ROW_ORDER_Z);
const STRIP_ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
const RAIL_ROWS = ['top-', 'top+', 'bot+', 'bot-'];

// Resistor / band color lookup
const BAND_COLORS = {
  black: '#1e1e1e',
  brown: '#7a441e',
  red: '#d62828',
  orange: '#f77f00',
  yellow: '#f4c430',
  green: '#2a9d4f',
  blue: '#2366c8',
  violet: '#7b3fb2',
  purple: '#7b3fb2',
  gray: '#808892',
  grey: '#808892',
  white: '#f4f4f0',
  gold: '#d4a63a',
  silver: '#bfc5cc',
};

const NET_PULSE_COLORS = {
  NET_12V_AC: 0xff5252,
  NET_BAT_POS: 0xff9f1c,
  NET_GND: 0x64748b,
  NET_R1_RV1: 0xf59e0b,
  NET_PUT_ANODE: 0x10b981,
  NET_PUT_GATE: 0x06b6d4,
  NET_Q1C_Q2B: 0x8b5cf6,
  NET_PUT_CATHODE: 0x3b82f6,
  NET_SCR_GATE: 0xfacc15,
  NET_SCR_ANODE: 0xef4444,
};

function resolveColorHex(val, fallback = '#3b82f6') {
  if (!val) return fallback;
  if (typeof val === 'number') return val;
  const s = String(val).trim();
  if (s.startsWith('#') || s.startsWith('0x')) return s;
  return BAND_COLORS[s.toLowerCase()] || s || fallback;
}

function getHoleX(col) {
  return (col - (COLS + 1) / 2) * PITCH;
}

function getHoleZ(row) {
  const key = String(row).toLowerCase();
  if (ROW_ORDER_Z[key] !== undefined) return ROW_ORDER_Z[key];
  // Tolerate minor alternate spellings like top_pos / bot_neg
  if (key === 'top_pos' || key === 'top_plus') return ROW_ORDER_Z['top+'];
  if (key === 'top_neg' || key === 'top_minus') return ROW_ORDER_Z['top-'];
  if (key === 'bot_pos' || key === 'bot_plus') return ROW_ORDER_Z['bot+'];
  if (key === 'bot_neg' || key === 'bot_minus') return ROW_ORDER_Z['bot-'];
  return 0;
}

export function holeToWorld(col, row, yOffset = 0) {
  return new THREE.Vector3(getHoleX(col), BOARD_TOP_Y + yOffset, getHoleZ(row));
}

function toSet(val) {
  if (!val) return new Set();
  if (val instanceof Set) return val;
  if (Array.isArray(val)) return new Set(val);
  return new Set(Object.keys(val).filter((k) => Boolean(val[k])));
}

function normalizeAnchor(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) return new THREE.Vector3(raw[0], raw[1] ?? 0, raw[2] ?? 0);
  return new THREE.Vector3(raw.x ?? 0, raw.y ?? 0, raw.z ?? 0);
}

// ============================================================================
// Canvas texture generators
// ============================================================================
function createWorkbenchTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dde4ec';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle matte grain
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * c.width;
    const y = Math.random() * c.height;
    const a = 0.015 + Math.random() * 0.02;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(80,95,115,${a})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Faint ESD mat cutting grid
  ctx.strokeStyle = 'rgba(100,118,140,0.08)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let i = 0; i <= c.width; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, c.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(c.width, i);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(100,118,140,0.14)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= c.width; i += step * 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, c.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(c.width, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBreadboardTopTexture() {
  const W = 2048;
  const H = Math.round((W * BOARD_WID) / BOARD_LEN);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Ivory matte ABS base
  ctx.fillStyle = '#f6f5ef';
  ctx.fillRect(0, 0, W, H);

  // Subtle plastic micro-noise
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(150,145,130,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Helper: world (x, z) -> canvas (px, py)
  const toPx = (wx, wz) => ({
    x: ((wx + BOARD_LEN / 2) / BOARD_LEN) * W,
    y: ((wz + BOARD_WID / 2) / BOARD_WID) * H,
  });

  // Subtle tinted rail bands
  const drawRailBand = (zCenter, halfH) => {
    const p1 = toPx(-BOARD_LEN / 2, zCenter - halfH);
    const p2 = toPx(BOARD_LEN / 2, zCenter + halfH);
    ctx.fillStyle = '#efeee6';
    ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
  };
  drawRailBand(-7.6 * PITCH, 1.5 * PITCH);
  drawRailBand(7.6 * PITCH, 1.5 * PITCH);

  // Thin molded separation seams between rails and main strip
  const drawSeam = (z) => {
    const p1 = toPx(-BOARD_LEN / 2, z);
    const p2 = toPx(BOARD_LEN / 2, z);
    ctx.strokeStyle = 'rgba(120,118,108,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  };
  drawSeam(-6.15 * PITCH);
  drawSeam(6.15 * PITCH);

  // Center DIP trench shadow hint
  const t1 = toPx(-BOARD_LEN / 2, -0.45 * PITCH);
  const t2 = toPx(BOARD_LEN / 2, 0.45 * PITCH);
  const trenchGrad = ctx.createLinearGradient(0, t1.y, 0, t2.y);
  trenchGrad.addColorStop(0, '#dad8cf');
  trenchGrad.addColorStop(0.5, '#eae8df');
  trenchGrad.addColorStop(1, '#dad8cf');
  ctx.fillStyle = trenchGrad;
  ctx.fillRect(t1.x, t1.y, t2.x - t1.x, t2.y - t1.y);

  // Red & Blue power rail stripes
  const drawStripe = (z, color) => {
    const a = toPx(getHoleX(1) - 0.35 * PITCH, z);
    const b = toPx(getHoleX(COLS) + 0.35 * PITCH, z);
    ctx.strokeStyle = color;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  drawStripe(-8.9 * PITCH, '#2563c9'); // top- blue
  drawStripe(-6.35 * PITCH, '#d63333'); // top+ red
  drawStripe(6.35 * PITCH, '#d63333'); // bot+ red
  drawStripe(8.9 * PITCH, '#2563c9'); // bot- blue

  // + / - signs at both ends of rails
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  const signCols = [getHoleX(1) - 0.92 * PITCH, getHoleX(COLS) + 0.92 * PITCH];
  for (const sx of signCols) {
    let p;
    ctx.fillStyle = '#2563c9';
    p = toPx(sx, ROW_ORDER_Z['top-']);
    ctx.fillText('−', p.x, p.y);
    p = toPx(sx, ROW_ORDER_Z['bot-']);
    ctx.fillText('−', p.x, p.y);

    ctx.fillStyle = '#d63333';
    p = toPx(sx, ROW_ORDER_Z['top+']);
    ctx.fillText('+', p.x, p.y);
    p = toPx(sx, ROW_ORDER_Z['bot+']);
    ctx.fillText('+', p.x, p.y);
  }

  // Row letters a..e and f..j on both sides
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 28px ui-monospace, SFMono-Regular, Consolas, monospace';
  const labelXs = [getHoleX(1) - 0.9 * PITCH, getHoleX(COLS) + 0.9 * PITCH];
  for (const row of STRIP_ROWS) {
    for (const lx of labelXs) {
      const p = toPx(lx, ROW_ORDER_Z[row]);
      ctx.fillText(row, p.x, p.y + 1);
    }
  }

  // Column numbers 1..30 (all columns legible, multiples of 5 + 1 bold/dark)
  for (let col = 1; col <= COLS; col++) {
    const major = col === 1 || col % 5 === 0;
    ctx.fillStyle = major ? '#1e293b' : '#7b8798';
    ctx.font = major
      ? 'bold 26px ui-monospace, SFMono-Regular, Consolas, monospace'
      : '600 18px ui-monospace, SFMono-Regular, Consolas, monospace';
    const topP = toPx(getHoleX(col), -5.68 * PITCH);
    const botP = toPx(getHoleX(col), 5.68 * PITCH);
    ctx.fillText(String(col), topP.x, topP.y);
    ctx.fillText(String(col), botP.x, botP.y);
  }

  // Subtle vertical strip indicator lines every 5 columns
  ctx.strokeStyle = 'rgba(100,116,139,0.16)';
  ctx.lineWidth = 2;
  for (let col = 5; col < COLS; col += 5) {
    const x = (getHoleX(col) + getHoleX(col + 1)) / 2;
    const a1 = toPx(x, -5.25 * PITCH);
    const a2 = toPx(x, -0.55 * PITCH);
    ctx.beginPath();
    ctx.moveTo(a1.x, a1.y);
    ctx.lineTo(a2.x, a2.y);
    ctx.stroke();

    const b1 = toPx(x, 0.55 * PITCH);
    const b2 = toPx(x, 5.25 * PITCH);
    ctx.beginPath();
    ctx.moveTo(b1.x, b1.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.stroke();
  }

  // Tiny center trench badge
  ctx.fillStyle = 'rgba(100,116,139,0.28)';
  ctx.font = 'bold 18px system-ui, sans-serif';
  const mid = toPx(0, 0);
  ctx.fillText('HALF-SIZE 400-PT BREADBOARD', mid.x, mid.y + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createResistorTexture(bands = ['orange', 'white', 'red', 'gold']) {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Tan/beige ceramic film body
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#e3cca4');
  bg.addColorStop(0.45, '#d5b98c');
  bg.addColorStop(1, '#c3a474');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Draw the 4 bands cleanly spaced along V (Three.js flipY=true: y=H -> -Y/p1, y=0 -> +Y/p2)
  const bPositions = [0.76, 0.62, 0.48, 0.25];
  const bWidths = [0.075, 0.075, 0.075, 0.065];
  bands.slice(0, 4).forEach((name, idx) => {
    const col = resolveColorHex(name, '#1e1e1e');
    const y = (bPositions[idx] - bWidths[idx] / 2) * H;
    const h = bWidths[idx] * H;
    ctx.fillStyle = col;
    ctx.fillRect(0, y, W, h);
    // slight crisp edge shading
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y, W, 2);
    ctx.fillRect(0, y + h - 2, W, 2);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createDiodeTexture(partNumber = '1N4007', cathodeAtEnd = true) {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1b1e23';
  ctx.fillRect(0, 0, W, H);

  // Silver cathode band along V (Three.js flipY=true: y=H -> -Y/pin1, y=0 -> +Y/pin2)
  const bandY = cathodeAtEnd ? H * 0.14 : H * 0.72;
  ctx.fillStyle = '#d8dee6';
  ctx.fillRect(0, bandY, W, H * 0.14);

  // Crisp silkscreen text
  ctx.save();
  ctx.translate(W * 0.25, H * 0.42);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 42px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(partNumber, 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(W * 0.75, H * 0.42);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 42px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(partNumber, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createLabelTexture(lines, { bg = '#1e2228', fg = '#f8fafc', sub = '#cbd5e1', w = 256, h = 256, border = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const count = lines.length;
  lines.forEach((line, i) => {
    const obj = typeof line === 'string' ? { text: line } : line;
    const y = obj.y ?? ((i + 0.5) / count) * h;
    ctx.fillStyle = obj.color || (i === 0 ? fg : sub);
    ctx.font = obj.font || `bold ${Math.round(h / (count + 1.3))}px ui-monospace, SFMono-Regular, monospace`;
    ctx.fillText(obj.text, w / 2, y);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBatterySideTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Copper top 38%, glossy charcoal bottom 62%
  const copper = ctx.createLinearGradient(0, 0, 512, 0);
  copper.addColorStop(0, '#9e622a');
  copper.addColorStop(0.5, '#d9934c');
  copper.addColorStop(1, '#8c531e');
  ctx.fillStyle = copper;
  ctx.fillRect(0, 0, 512, 195);

  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, 195, 512, 317);

  // Subtle gold divider stripe
  ctx.fillStyle = '#f2c374';
  ctx.fillRect(0, 191, 512, 8);

  ctx.fillStyle = '#1e160d';
  ctx.font = 'bold 112px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('9V', 256, 102);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('DC BATTERY', 256, 300);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 34px ui-monospace, monospace';
  ctx.fillText('BAT1 · 6F22', 256, 385);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ============================================================================
// Geometry helper utilities
// ============================================================================
function makeLeadTube(points, radius = 0.026, material = null) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.25);
  const geom = new THREE.TubeGeometry(curve, Math.max(12, points.length * 6), radius, 8, false);
  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  return mesh;
}

function makeResistorBodyGeometry(length = 0.85, radius = 0.145) {
  const pts = [];
  const half = length / 2;
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = -half + t * length;
    // Slight dog-bone bulge near ends
    const u = Math.abs(t - 0.5) * 2; // 0 at center, 1 at ends
    let r = radius * 0.92;
    if (u > 0.55) {
      const k = (u - 0.55) / 0.45;
      r = radius * (0.92 + 0.14 * Math.sin(k * Math.PI * 0.85));
    }
    if (u > 0.92) {
      const k = (u - 0.92) / 0.08;
      r *= Math.sqrt(Math.max(0.05, 1 - k * k));
    }
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, 20);
}

function createTerminalPost(colorHex = '#d63638', label = '+', postHeight = 0.34, radius = 0.115) {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.08 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd4b254, roughness: 0.25, metalness: 0.88 });

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 1.32, postHeight * 0.45, 18), baseMat);
  collar.position.y = postHeight * 0.225;
  collar.castShadow = true;
  group.add(collar);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, postHeight * 0.65, 16), metalMat);
  shaft.position.y = postHeight * 0.55;
  shaft.castShadow = true;
  group.add(shaft);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.95, radius * 0.95, postHeight * 0.24, 18), baseMat);
  cap.position.y = postHeight * 0.88;
  cap.castShadow = true;
  group.add(cap);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.36, 12, 12), metalMat);
  tip.position.y = postHeight * 1.01;
  group.add(tip);

  // Subtle flat label disk right beside the post (optional tiny badge on base)
  return { group, tipLocal: new THREE.Vector3(0, postHeight * 0.95, 0), label };
}

function makeRoundedBox(w, h, d, r = 0.08, segments = 3) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + d - r);
  shape.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  shape.lineTo(x + r, y + d);
  shape.quadraticCurveTo(x, y + d, x, y + d - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const bt = Math.min(r * 0.35, 0.045, h * 0.32);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, h - bt * 2),
    bevelEnabled: true,
    bevelThickness: bt,
    bevelSize: Math.min(r * 0.35, 0.045),
    bevelSegments: segments,
  });
  geom.rotateX(-Math.PI / 2);
  // Shift so geometry spans exact [0, h] along Y with zero hidden bevel overflow
  geom.translate(0, bt, 0);
  return geom;
}

// ============================================================================
// Main Scene Factory
// ============================================================================
export function createScene(container, spec, callbacks = {}) {
  const onSelect = callbacks.onSelect || (() => {});

  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  // Scene & bright studio workbench background
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#eef2f6');
  scene.fog = new THREE.Fog('#eef2f6', 34, 68);

  // Camera
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 120);

  // Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 4.2;
  controls.maxDistance = 38;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.target.set(0, 0.45, 0);

  // Scale factor mapping circuit-spec anchor units (board.pitch) -> scene units (PITCH)
  const specPitch = spec?.board?.pitch || 1;
  const specScale = PITCH / specPitch;
  function scaledAnchor(raw, fallback, extraOffset = null) {
    const base = normalizeAnchor(raw);
    const v = base ? new THREE.Vector3(base.x * specScale, base.y * specScale, base.z * specScale) : fallback.clone();
    if (extraOffset) v.add(extraOffset);
    return v;
  }

  // View presets (framed to show TR1, RV1, BAT1, breadboard, and MOTOR + fan cleanly)
  // NOTE: 'top' keeps pos.z > target.z so the board renders upright (TR1 left, MOTOR right, BAT1 bottom)
  const VIEW_PRESETS = {
    '3d': { pos: new THREE.Vector3(0.2, 16.5, 20.5), target: new THREE.Vector3(0.0, 0.35, 0.8) },
    'top': { pos: new THREE.Vector3(0.0, 26.8, 0.92), target: new THREE.Vector3(0.0, 0.25, 0.85) },
    'front': { pos: new THREE.Vector3(0.0, 6.2, 23.0), target: new THREE.Vector3(0.0, 0.85, 0.6) },
  };
  let activeView = '3d';
  camera.position.copy(VIEW_PRESETS['3d'].pos);
  controls.target.copy(VIEW_PRESETS['3d'].target);
  controls.update();

  // Camera transition state
  let camAnim = null;
  controls.addEventListener('start', () => {
    camAnim = null;
  });

  // Lighting (clean studio daylight setup)
  const hemi = new THREE.HemisphereLight(0xffffff, 0xc9d3df, 0.92);
  hemi.position.set(0, 20, 0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfffdf7, 1.38);
  keyLight.position.set(9, 20, 12);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 48;
  const sd = 14.5;
  keyLight.shadow.camera.left = -sd;
  keyLight.shadow.camera.right = sd;
  keyLight.shadow.camera.top = sd * 0.85;
  keyLight.shadow.camera.bottom = -sd * 0.85;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd8e8ff, 0.48);
  rimLight.position.set(-14, 11, -12);
  scene.add(rimLight);

  const frontFill = new THREE.DirectionalLight(0xf2f6fb, 0.28);
  frontFill.position.set(-6, 5, 14);
  scene.add(frontFill);

  // Shared materials
  const leadMetalMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, metalness: 0.88, roughness: 0.22 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.65, roughness: 0.38 });
  const pinCollarMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.62, metalness: 0.08 });

  // Disposables tracker
  const geometries = [];
  const textures = [];
  const materials = [];
  const trackTex = (t) => { textures.push(t); return t; };

  // Workbench ground plane
  const benchTex = trackTex(createWorkbenchTexture());
  const benchGeo = new THREE.PlaneGeometry(90, 90);
  const benchMat = new THREE.MeshStandardMaterial({ map: benchTex, roughness: 0.88, metalness: 0.02 });
  const bench = new THREE.Mesh(benchGeo, benchMat);
  bench.rotation.x = -Math.PI / 2;
  bench.position.y = 0;
  bench.receiveShadow = true;
  scene.add(bench);

  // ============================================================================
  // Breadboard assembly
  // ============================================================================
  const boardGroup = new THREE.Group();
  scene.add(boardGroup);

  // Subtle dark contact plinth beneath breadboard [0.00..0.08]
  const plinthGeo = makeRoundedBox(BOARD_LEN + 0.16, 0.08, BOARD_WID + 0.16, 0.18, 2);
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xc9c7be, roughness: 0.72, metalness: 0.04 });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = 0.0;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  boardGroup.add(plinth);

  // Main molded ivory ABS body [0.06..BOARD_TOP_Y]
  const bodyGeo = makeRoundedBox(BOARD_LEN, BOARD_THICKNESS - 0.06, BOARD_WID, 0.16, 3);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f0e8, roughness: 0.56, metalness: 0.02 });
  const boardBody = new THREE.Mesh(bodyGeo, bodyMat);
  boardBody.position.y = 0.06;
  boardBody.castShadow = true;
  boardBody.receiveShadow = true;
  boardGroup.add(boardBody);

  // Crisp top silkscreen plane sitting cleanly above boardBody
  const topTex = trackTex(createBreadboardTopTexture());
  const topPlaneGeo = new THREE.PlaneGeometry(BOARD_LEN - 0.24, BOARD_WID - 0.24);
  const topPlaneMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.52, metalness: 0.02 });
  const topPlane = new THREE.Mesh(topPlaneGeo, topPlaneMat);
  topPlane.rotation.x = -Math.PI / 2;
  topPlane.position.y = BOARD_TOP_Y + 0.002;
  topPlane.receiveShadow = true;
  boardGroup.add(topPlane);

  // Breadboard holes using InstancedMesh (outer rim + deep socket + inner metallic clip glint)
  const totalHoles = ALL_ROWS.length * COLS;
  const rimGeo = new THREE.BoxGeometry(0.19, 0.012, 0.19);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc7c4b8, roughness: 0.75, metalness: 0.04 });
  const holeRimMesh = new THREE.InstancedMesh(rimGeo, rimMat, totalHoles);

  const socketGeo = new THREE.BoxGeometry(0.145, 0.018, 0.145);
  const socketMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.9, metalness: 0.05 });
  const holeSocketMesh = new THREE.InstancedMesh(socketGeo, socketMat, totalHoles);

  const clipGeo = new THREE.BoxGeometry(0.085, 0.02, 0.026);
  const clipMat = new THREE.MeshStandardMaterial({ color: 0x7b848f, roughness: 0.35, metalness: 0.85 });
  const holeClipMesh = new THREE.InstancedMesh(clipGeo, clipMat, totalHoles);

  const dummy = new THREE.Object3D();
  let hIdx = 0;
  for (const row of ALL_ROWS) {
    for (let col = 1; col <= COLS; col++) {
      const p = holeToWorld(col, row);
      dummy.position.set(p.x, BOARD_TOP_Y + 0.0035, p.z);
      dummy.updateMatrix();
      holeRimMesh.setMatrixAt(hIdx, dummy.matrix);

      dummy.position.set(p.x, BOARD_TOP_Y + 0.0045, p.z);
      dummy.updateMatrix();
      holeSocketMesh.setMatrixAt(hIdx, dummy.matrix);

      dummy.position.set(p.x, BOARD_TOP_Y + 0.0055, p.z);
      dummy.updateMatrix();
      holeClipMesh.setMatrixAt(hIdx, dummy.matrix);
      hIdx++;
    }
  }
  holeRimMesh.instanceMatrix.needsUpdate = true;
  holeSocketMesh.instanceMatrix.needsUpdate = true;
  holeClipMesh.instanceMatrix.needsUpdate = true;
  boardGroup.add(holeRimMesh, holeSocketMesh, holeClipMesh);

  // ============================================================================
  // Component & Off-board Hardware Builders
  // ============================================================================
  const componentMap = new Map(); // id -> { group, ghostGroup, spec, meshes, materials }
  const wireMap = new Map();      // stepId -> { group, ghostGroup, step, curve, wireMat, beads, hitMesh }
  const terminalAnchors = new Map(); // `${compId}.${pinId}` or `${compId}.${pinLabel}` -> Vector3
  const pickables = [];           // raycast hit targets with userData.pickInfo
  const highlightRings = [];      // pulsing rings for active step holes/pins

  let fanGroup = null;
  let potKnobPivot = null;
  let trPowerLedMat = null;
  let motorStatusLedMat = null;

  function registerTerminal(compId, pin, worldPos) {
    if (!pin) return;
    if (pin.id) terminalAnchors.set(`${compId}.${pin.id}`, worldPos.clone());
    if (pin.label) terminalAnchors.set(`${compId}.${pin.label}`, worldPos.clone());
    if (pin.id) terminalAnchors.set(`${compId}.${String(pin.id).toLowerCase()}`, worldPos.clone());
    if (pin.label) terminalAnchors.set(`${compId}.${String(pin.label).toLowerCase()}`, worldPos.clone());
  }

  function makeGhostClone(sourceGroup, color = 0x0ea5e9, opacity = 0.28) {
    const ghost = sourceGroup.clone(true);
    const ghostMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity,
      depthWrite: false,
      roughness: 0.4,
    });
    ghost.traverse((child) => {
      if (child.isMesh) {
        child.material = ghostMat;
        child.castShadow = false;
        child.receiveShadow = false;
        child.userData = {};
      }
    });
    ghost.visible = false;
    return ghost;
  }

  function tagPickable(obj, info) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData.pickInfo = info;
        pickables.push(child);
      }
    });
  }

  function collectMaterials(root) {
    const list = [];
    root.traverse((child) => {
      if (child.isMesh && child.material && !Array.isArray(child.material)) {
        if (child.material.emissive && child.material !== leadMetalMat && child.material !== darkMetalMat) {
          list.push(child.material);
        }
      } else if (child.isMesh && Array.isArray(child.material)) {
        child.material.forEach((m) => {
          if (m && m.emissive) list.push(m);
        });
      }
    });
    return [...new Set(list)];
  }

  function buildResistor(comp) {
    const g = new THREE.Group();
    const p1 = holeToWorld(comp.pins[0].hole.col, comp.pins[0].hole.row);
    const p2 = holeToWorld(comp.pins[1].hole.col, comp.pins[1].hole.row);
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const span = dir.length();
    const bodyY = BOARD_TOP_Y + 0.24;
    const bodyLen = Math.min(Math.max(span * 0.56, 0.72), 1.38);

    const tex = trackTex(createResistorTexture(comp.colorBands || ['brown', 'black', 'orange', 'gold']));
    const bodyGeo = makeResistorBodyGeometry(bodyLen, 0.148);
    const bodyMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.04 });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.set(mid.x, bodyY, mid.z);

    // Orient Lathe Y axis from p1 -> p2
    const unit = dir.clone().normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit);
    bodyMesh.quaternion.copy(quat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    g.add(bodyMesh);

    // Leads entering exact holes
    const end1 = mid.clone().addScaledVector(unit, -bodyLen * 0.48);
    end1.y = bodyY;
    const end2 = mid.clone().addScaledVector(unit, bodyLen * 0.48);
    end2.y = bodyY;

    const lead1 = makeLeadTube([
      end1,
      new THREE.Vector3(p1.x, bodyY, p1.z),
      new THREE.Vector3(p1.x, BOARD_TOP_Y - 0.12, p1.z),
    ], 0.028, leadMetalMat);
    const lead2 = makeLeadTube([
      end2,
      new THREE.Vector3(p2.x, bodyY, p2.z),
      new THREE.Vector3(p2.x, BOARD_TOP_Y - 0.12, p2.z),
    ], 0.028, leadMetalMat);
    g.add(lead1, lead2);

    registerTerminal(comp.id, comp.pins[0], p1);
    registerTerminal(comp.id, comp.pins[1], p2);
    return g;
  }

  function buildDiode(comp) {
    const g = new THREE.Group();
    const pinA = comp.pins[0];
    const pinB = comp.pins[1];
    const p1 = holeToWorld(pinA.hole.col, pinA.hole.row);
    const p2 = holeToWorld(pinB.hole.col, pinB.hole.row);
    const isPin2Cathode = /k|cath/i.test(pinB.id || '') || /k|cath/i.test(pinB.label || '');
    const isPin1Cathode = /k|cath/i.test(pinA.id || '') || /k|cath/i.test(pinA.label || '');
    const cathodeAtEnd = isPin2Cathode || !isPin1Cathode;

    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const span = dir.length();
    const bodyY = BOARD_TOP_Y + 0.27;
    const bodyLen = Math.min(Math.max(span * 0.52, 0.88), 1.48);

    const tex = trackTex(createDiodeTexture(comp.partNumber || '1N4007', cathodeAtEnd));
    const cylGeo = new THREE.CylinderGeometry(0.165, 0.165, bodyLen, 22);
    const cylMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.08 });
    const cyl = new THREE.Mesh(cylGeo, cylMat);
    cyl.position.set(mid.x, bodyY, mid.z);

    const unit = dir.clone().normalize();
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    g.add(cyl);

    // Extra crisp raised silver cathode band ring for unmistakable polarity from any angle
    const bandOffset = (cathodeAtEnd ? 1 : -1) * bodyLen * 0.29;
    const bandGeo = new THREE.CylinderGeometry(0.17, 0.17, bodyLen * 0.14, 22);
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.26 });
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.set(mid.x + unit.x * bandOffset, bodyY, mid.z + unit.z * bandOffset);
    band.quaternion.copy(cyl.quaternion);
    g.add(band);

    const end1 = mid.clone().addScaledVector(unit, -bodyLen * 0.49);
    end1.y = bodyY;
    const end2 = mid.clone().addScaledVector(unit, bodyLen * 0.49);
    end2.y = bodyY;

    g.add(makeLeadTube([end1, new THREE.Vector3(p1.x, bodyY, p1.z), new THREE.Vector3(p1.x, BOARD_TOP_Y - 0.12, p1.z)], 0.03, leadMetalMat));
    g.add(makeLeadTube([end2, new THREE.Vector3(p2.x, bodyY, p2.z), new THREE.Vector3(p2.x, BOARD_TOP_Y - 0.12, p2.z)], 0.03, leadMetalMat));

    registerTerminal(comp.id, pinA, p1);
    registerTerminal(comp.id, pinB, p2);
    return g;
  }

  function buildTO92(comp) {
    const g = new THREE.Group();
    const pts = comp.pins.map((p) => holeToWorld(p.hole.col, p.hole.row));
    const center = pts.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(pts.length);

    // D-shaped extruded TO-92 package
    const r = 0.34;
    const flatZ = 0.16;
    const shape = new THREE.Shape();
    shape.moveTo(-r, flatZ);
    shape.lineTo(r, flatZ);
    const arcPts = 18;
    for (let i = 0; i <= arcPts; i++) {
      const ang = (i / arcPts) * Math.PI;
      shape.lineTo(Math.cos(ang) * r, flatZ - Math.sin(ang) * (r * 0.96));
    }
    shape.closePath();

    const pkgH = 0.66;
    const pkgY = BOARD_TOP_Y + 0.56;
    const geom = new THREE.ExtrudeGeometry(shape, { depth: pkgH, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2 });
    geom.rotateX(-Math.PI / 2);

    const plasticMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.42, metalness: 0.08 });
    const body = new THREE.Mesh(geom, plasticMat);
    body.position.set(center.x, pkgY, center.z);
    body.castShadow = true;
    body.receiveShadow = true;

    // Face flat side toward viewer (+Z) unless facing explicitly says back/-Z
    const facingStr = String(comp.facing || 'front').toLowerCase();
    if (facingStr === 'back' || facingStr === '-z' || facingStr === 'north') {
      body.rotation.y = Math.PI;
    }
    g.add(body);

    // Crisp silkscreen plate on flat face
    const pinSummary = comp.pins.map((p) => p.label || p.id).join(' ');
    const lblTex = trackTex(createLabelTexture([
      { text: comp.partNumber || comp.id, font: 'bold 54px ui-monospace, monospace', y: 92, color: '#f8fafc' },
      { text: comp.value || comp.id, font: 'bold 34px ui-monospace, monospace', y: 152, color: '#94a3b8' },
      { text: pinSummary, font: 'bold 38px ui-monospace, monospace', y: 212, color: '#38bdf8' },
    ], { bg: '#1e2228', w: 256, h: 256 }));
    const plateMat = new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.46, metalness: 0.04 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.58), plateMat);
    if (body.rotation.y === Math.PI) {
      plate.position.set(center.x, pkgY + pkgH * 0.5, center.z - (flatZ + 0.034));
      plate.rotation.y = Math.PI;
    } else {
      plate.position.set(center.x, pkgY + pkgH * 0.5, center.z + (flatZ + 0.034));
    }
    g.add(plate);

    // 3 leads fanning directly from bottom of package to exact hole centers
    comp.pins.forEach((pin, idx) => {
      const holeP = pts[idx];
      const topX = center.x + (idx - 1) * 0.17;
      const topP = new THREE.Vector3(topX, pkgY + 0.04, center.z);
      const kneeP = new THREE.Vector3(holeP.x, BOARD_TOP_Y + 0.24, holeP.z);
      const botP = new THREE.Vector3(holeP.x, BOARD_TOP_Y - 0.12, holeP.z);
      g.add(makeLeadTube([topP, kneeP, botP], 0.026, leadMetalMat));
      registerTerminal(comp.id, pin, holeP);
    });

    return g;
  }

  function buildTO220(comp) {
    const g = new THREE.Group();
    const pts = comp.pins.map((p) => holeToWorld(p.hole.col, p.hole.row));
    const center = pts.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(pts.length);
    const bodyY = BOARD_TOP_Y + 0.62;
    const bodyW = 1.24;
    const bodyH = 1.05;
    const bodyD = 0.46;

    // Molded black epoxy package
    const bodyGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyD);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.42, metalness: 0.1 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(center.x, bodyY + bodyH / 2, center.z);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Brushed aluminum/silver heatsink tab rising behind epoxy with mounting hole
    const tabShape = new THREE.Shape();
    const tw = bodyW * 0.5;
    tabShape.moveTo(-tw, 0);
    tabShape.lineTo(tw, 0);
    tabShape.lineTo(tw, 0.72);
    tabShape.lineTo(-tw, 0.72);
    tabShape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0.42, 0.18, 0, Math.PI * 2, true);
    tabShape.holes.push(hole);

    const tabGeo = new THREE.ExtrudeGeometry(tabShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
    const tabMat = new THREE.MeshStandardMaterial({ color: 0xcbd3dc, metalness: 0.88, roughness: 0.25 });
    const tab = new THREE.Mesh(tabGeo, tabMat);
    tab.position.set(center.x, bodyY + bodyH - 0.06, center.z - bodyD / 2 - 0.01);
    tab.castShadow = true;
    tab.receiveShadow = true;
    g.add(tab);

    // Silkscreen front plate
    const pinSummary = comp.pins.map((p) => p.label || p.id).join('  ');
    const lblTex = trackTex(createLabelTexture([
      { text: comp.partNumber || 'BT151', font: 'bold 58px ui-monospace, monospace', y: 78, color: '#f8fafc' },
      { text: 'SCR · 12A', font: 'bold 30px ui-monospace, monospace', y: 138, color: '#94a3b8' },
      { text: pinSummary, font: 'bold 38px ui-monospace, monospace', y: 205, color: '#fbbf24' },
    ], { bg: '#1c2026', w: 256, h: 256 }));
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(bodyW - 0.06, bodyH - 0.06),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.45, metalness: 0.04 }),
    );
    plate.position.set(center.x, bodyY + bodyH / 2, center.z + bodyD / 2 + 0.004);
    g.add(plate);

    // 3 flat metallic TO-220 legs entering the exact breadboard holes
    comp.pins.forEach((pin, idx) => {
      const hp = pts[idx];
      const legTopX = center.x + (idx - 1) * 0.34;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.04), leadMetalMat);
      topBar.position.set(legTopX, bodyY - 0.12, center.z);
      topBar.castShadow = true;
      g.add(topBar);

      g.add(makeLeadTube([
        new THREE.Vector3(legTopX, bodyY - 0.22, center.z),
        new THREE.Vector3(hp.x, BOARD_TOP_Y + 0.22, hp.z),
        new THREE.Vector3(hp.x, BOARD_TOP_Y - 0.12, hp.z),
      ], 0.032, leadMetalMat));
      registerTerminal(comp.id, pin, hp);
    });

    return g;
  }

  function buildPotentiometer(comp) {
    const g = new THREE.Group();
    const onBoard = comp.pins.every((p) => p.hole && p.hole.col != null && p.hole.row != null);

    let center;
    let baseY;
    if (onBoard) {
      const pts = comp.pins.map((p) => holeToWorld(p.hole.col, p.hole.row));
      center = pts.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(pts.length);
      baseY = BOARD_TOP_Y + 0.12;
      comp.pins.forEach((pin, idx) => {
        const hp = pts[idx];
        g.add(makeLeadTube([
          new THREE.Vector3(hp.x, baseY + 0.14, hp.z),
          new THREE.Vector3(hp.x, BOARD_TOP_Y - 0.12, hp.z),
        ], 0.034, leadMetalMat));
        registerTerminal(comp.id, pin, hp);
      });
    } else {
      const anchor = scaledAnchor(comp.offBoardAnchor, new THREE.Vector3(-9.24, 0, 1.32));
      center = new THREE.Vector3(anchor.x, 0, anchor.z);
      baseY = 0.36;

      // Clean bench mounting stand
      const stand = new THREE.Mesh(
        makeRoundedBox(2.35, 0.36, 2.55, 0.14, 2),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.1 }),
      );
      stand.position.set(center.x, 0.0, center.z);
      stand.castShadow = true;
      stand.receiveShadow = true;
      g.add(stand);

      // Brass labeled terminal posts along the right edge facing breadboard
      const pColors = ['#f59e0b', '#10b981', '#475569'];
      comp.pins.forEach((pin, idx) => {
        const pz = center.z + (idx - 1) * 0.7;
        const px = center.x + 0.88;
        const post = createTerminalPost(pColors[idx % pColors.length], pin.label || pin.id, 0.36, 0.11);
        post.group.position.set(px, 0.34, pz);
        g.add(post.group);
        registerTerminal(comp.id, pin, new THREE.Vector3(px, 0.34 + post.tipLocal.y, pz));
      });
    }

    // Blue Bourns-inspired rotary pot body
    const bodyW = onBoard ? 1.18 : 1.38;
    const bodyH = onBoard ? 0.68 : 0.76;
    const bodyD = onBoard ? 1.18 : 1.56;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1d68a8, roughness: 0.4, metalness: 0.08 });
    const housing = new THREE.Mesh(makeRoundedBox(bodyW, bodyH, bodyD, 0.12, 2), bodyMat);
    housing.position.set(onBoard ? center.x : center.x - 0.22, baseY, center.z);
    housing.castShadow = true;
    housing.receiveShadow = true;
    g.add(housing);

    // Top silkscreen face around dial (label placed cleanly outside knob collar, upright)
    const topLbl = trackTex(createLabelTexture([
      { text: comp.value || '10kΩ', font: 'bold 34px ui-monospace, monospace', y: 34, color: '#e0f2fe' },
      { text: comp.id || 'RV1', font: 'bold 42px ui-monospace, monospace', y: 224, color: '#ffffff' },
    ], { bg: '#1d68a8', w: 256, h: 256 }));
    const topFace = new THREE.Mesh(
      new THREE.PlaneGeometry(bodyW - 0.14, bodyD - 0.14),
      new THREE.MeshStandardMaterial({ map: topLbl, roughness: 0.44, metalness: 0.05 }),
    );
    topFace.rotation.x = -Math.PI / 2;
    topFace.position.set(onBoard ? center.x : center.x - 0.22, baseY + bodyH + 0.005, center.z);
    g.add(topFace);

    // Rotating knob pivot
    potKnobPivot = new THREE.Group();
    potKnobPivot.position.set(onBoard ? center.x : center.x - 0.22, baseY + bodyH + 0.01, center.z);

    const knobCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(onBoard ? 0.38 : 0.45, onBoard ? 0.43 : 0.5, 0.44, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.18 }),
    );
    knobCollar.position.y = 0.22;
    knobCollar.castShadow = true;
    potKnobPivot.add(knobCollar);

    const knobCap = new THREE.Mesh(
      new THREE.CylinderGeometry(onBoard ? 0.3 : 0.36, onBoard ? 0.32 : 0.38, 0.06, 24),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.26 }),
    );
    knobCap.position.y = 0.45;
    potKnobPivot.add(knobCap);

    // Bright orange/white pointer line so angle reads instantly
    const pointer = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.06, onBoard ? 0.34 : 0.42),
      new THREE.MeshStandardMaterial({ color: 0xff6b00, emissive: 0xff6b00, emissiveIntensity: 0.18, roughness: 0.35 }),
    );
    pointer.position.set(0, 0.47, -(onBoard ? 0.15 : 0.18));
    potKnobPivot.add(pointer);

    g.add(potKnobPivot);
    return g;
  }

  function buildTransformer(comp) {
    const g = new THREE.Group();
    const anchor = scaledAnchor(comp.offBoardAnchor, new THREE.Vector3(-9.68, 0, -2.42));
    g.position.set(anchor.x, 0, anchor.z);

    // Base mounting plate
    const plate = new THREE.Mesh(
      makeRoundedBox(3.0, 0.22, 3.2, 0.15, 2),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.58, metalness: 0.22 }),
    );
    plate.castShadow = true;
    plate.receiveShadow = true;
    g.add(plate);

    // Laminated slate-steel E-I core
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 2.05, 2.35),
      new THREE.MeshStandardMaterial({ color: 0x6b7788, roughness: 0.42, metalness: 0.56 }),
    );
    core.position.set(-0.22, 1.245, 0);
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);

    // Copper coil bobbin visible on front/back faces
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc97b3b, roughness: 0.3, metalness: 0.65 });
    const coil = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 2.62), copperMat);
    coil.position.set(-0.22, 1.24, 0);
    coil.castShadow = true;
    g.add(coil);

    // Top white/slate nameplate
    const lblTex = trackTex(createLabelTexture([
      { text: comp.id || 'TR1', font: 'bold 54px ui-monospace, monospace', y: 66, color: '#0f172a' },
      { text: '12V-0-12V AC', font: 'bold 34px ui-monospace, monospace', y: 136, color: '#dc2626' },
      { text: '50 Hz · STEP-DOWN', font: 'bold 24px system-ui, sans-serif', y: 196, color: '#475569' },
    ], { bg: '#f8fafc', border: '#cbd5e1', w: 320, h: 240 }));
    const nameplate = new THREE.Mesh(
      new THREE.PlaneGeometry(2.05, 1.55),
      new THREE.MeshStandardMaterial({ map: lblTex, roughness: 0.45 }),
    );
    nameplate.rotation.x = -Math.PI / 2;
    nameplate.position.set(-0.22, 2.275, 0);
    g.add(nameplate);

    // Subtle green power indicator LED on top edge
    trPowerLedMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.0,
      roughness: 0.25,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), trPowerLedMat);
    led.position.set(0.55, 2.31, -0.58);
    g.add(led);

    // Terminal strip posts on right side facing breadboard
    const tStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.36, 2.45),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 }),
    );
    tStrip.position.set(1.02, 0.38, 0);
    tStrip.castShadow = true;
    g.add(tStrip);

    comp.pins.forEach((pin, idx) => {
      const isLive = /12|hot|ac|live|v/i.test(pin.label || pin.id) && !/0|gnd|ct/i.test(pin.label || pin.id);
      const pz = comp.pins.length === 1 ? 0 : (idx - (comp.pins.length - 1) / 2) * 1.1;
      const post = createTerminalPost(isLive ? '#dc2626' : '#1e293b', pin.label || pin.id, 0.42, 0.13);
      post.group.position.set(1.02, 0.55, pz);
      g.add(post.group);
      registerTerminal(comp.id, pin, new THREE.Vector3(anchor.x + 1.02, 0.55 + post.tipLocal.y, anchor.z + pz));
    });

    return g;
  }

  function buildBattery(comp) {
    const g = new THREE.Group();
    // Nudge slightly left & forward so BAT1 clears cols 5..8 in front view and leaves crisp gap from breadboard
    const anchor = scaledAnchor(comp.offBoardAnchor, new THREE.Vector3(-3.74, 0, 5.94), new THREE.Vector3(-1.35, 0, 0.55));
    g.position.set(anchor.x, 0, anchor.z);

    // Subtle matte tray
    const tray = new THREE.Mesh(
      makeRoundedBox(2.2, 0.16, 2.65, 0.14, 2),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }),
    );
    tray.castShadow = true;
    tray.receiveShadow = true;
    g.add(tray);

    // Compact upright 9V battery body so terminal leads flow naturally without towering spikes
    const batTex = trackTex(createBatterySideTexture());
    const sideMat = new THREE.MeshStandardMaterial({ map: batTex, roughness: 0.36, metalness: 0.18 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.46, metalness: 0.22 });
    const batH = 1.62;
    const batBody = new THREE.Mesh(new THREE.BoxGeometry(1.48, batH, 1.08), [sideMat, sideMat, topMat, topMat, sideMat, sideMat]);
    batBody.position.set(0.0, 0.16 + batH / 2, 0);
    batBody.castShadow = true;
    batBody.receiveShadow = true;
    g.add(batBody);

    // Terminal snap posts on top
    const postBaseY = 0.16 + batH - 0.01;
    comp.pins.forEach((pin, idx) => {
      const isPos = /\+|pos|p/i.test(pin.label || pin.id);
      const px = idx === 0 ? 0.34 : -0.34;
      const pz = 0;
      const post = createTerminalPost(isPos ? '#dc2626' : '#1e293b', pin.label || pin.id, 0.32, 0.125);
      post.group.position.set(px, postBaseY, pz);
      g.add(post.group);
      registerTerminal(comp.id, pin, new THREE.Vector3(anchor.x + px, postBaseY + post.tipLocal.y, anchor.z + pz));
    });

    return g;
  }

  function buildMotor(comp) {
    const g = new THREE.Group();
    const anchor = scaledAnchor(comp.offBoardAnchor, new THREE.Vector3(9.68, 0, -0.22));
    g.position.set(anchor.x, 0, anchor.z);

    // Cradle base stand
    const base = new THREE.Mesh(
      makeRoundedBox(3.15, 0.28, 3.25, 0.16, 2),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.56, metalness: 0.18 }),
    );
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Two cradle saddles supporting the cylindrical motor horizontally along Z axis (fan faces +Z viewer!)
    const saddleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.25 });
    for (const sz of [-0.72, 0.52]) {
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.05, 0.32), saddleMat);
      saddle.position.set(0.15, 0.72, sz);
      saddle.castShadow = true;
      g.add(saddle);
    }

    // Brushed aluminum motor barrel (oriented along Z so front fan faces viewer!)
    const barrelY = 1.62;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.06, 2.2, 32),
      new THREE.MeshStandardMaterial({ color: 0xb5c0cc, metalness: 0.74, roughness: 0.28 }),
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0.15, barrelY, -0.1);
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    g.add(barrel);

    // Matte slate rear end-bell
    const rearCap = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.04, 0.36, 32),
      new THREE.MeshStandardMaterial({ color: 0x3b4554, roughness: 0.44, metalness: 0.22 }),
    );
    rearCap.rotation.x = Math.PI / 2;
    rearCap.position.set(0.15, barrelY, -1.25);
    rearCap.castShadow = true;
    g.add(rearCap);

    // Front bearing collar
    const frontCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.5, 0.28, 24),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.3 }),
    );
    frontCap.rotation.x = Math.PI / 2;
    frontCap.position.set(0.15, barrelY, 1.08);
    g.add(frontCap);

    // Motor label band wrapped on top side
    const mLbl = trackTex(createLabelTexture([
      { text: 'DC MOTOR', font: 'bold 44px system-ui, sans-serif', y: 92, color: '#0f172a' },
      { text: '12V', font: 'bold 52px ui-monospace, monospace', y: 162, color: '#0284c7' },
    ], { bg: '#e2e8f0', border: '#94a3b8', w: 280, h: 240 }));
    const mBadge = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.02), new THREE.MeshStandardMaterial({ map: mLbl, roughness: 0.45 }));
    mBadge.rotation.x = -Math.PI / 2;
    mBadge.position.set(0.15, barrelY + 1.07, -0.1);
    g.add(mBadge);

    // Tiny status LED on cradle front
    motorStatusLedMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.0, roughness: 0.25 });
    const mLed = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), motorStatusLedMat);
    mLed.position.set(-1.12, 0.36, 1.15);
    g.add(mLed);

    // Steel shaft + 3-blade fan wheel with unmistakable orange tips!
    fanGroup = new THREE.Group();
    fanGroup.position.set(0.15, barrelY, 1.38);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.52, 16),
      leadMetalMat,
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = -0.18;
    fanGroup.add(shaft);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.26, 20),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.36, metalness: 0.3 }),
    );
    hub.rotation.x = Math.PI / 2;
    hub.castShadow = true;
    fanGroup.add(hub);

    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.32, metalness: 0.14 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xff6b00, roughness: 0.3, metalness: 0.1 });
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI * 2) / 3;

      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.12, 0.06), bladeMat);
      blade.position.set(0, 0.72, 0.02);
      blade.rotation.y = 0.28; // realistic aerodynamic pitch
      blade.castShadow = true;
      arm.add(blade);

      // High-contrast orange tip so rotation reads crisply at any speed
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.385, 0.28, 0.066), tipMat);
      tip.position.set(0, 1.18, 0.02);
      tip.rotation.y = 0.28;
      tip.castShadow = true;
      arm.add(tip);

      fanGroup.add(arm);
    }

    // Center metallic spinner cap
    const spinner = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.28, metalness: 0.15 }),
    );
    spinner.scale.z = 0.65;
    spinner.position.z = 0.14;
    fanGroup.add(spinner);
    g.add(fanGroup);

    // Terminal posts on LEFT edge of cradle facing breadboard!
    comp.pins.forEach((pin, idx) => {
      const isPos = /\+|pos|top|1/i.test(pin.label || pin.id);
      const pz = comp.pins.length === 1 ? 0 : (idx - (comp.pins.length - 1) / 2) * 1.1;
      const post = createTerminalPost(isPos ? '#dc2626' : '#1e293b', pin.label || pin.id, 0.42, 0.13);
      post.group.position.set(-1.12, 0.28, pz);
      g.add(post.group);
      registerTerminal(comp.id, pin, new THREE.Vector3(anchor.x - 1.12, 0.28 + post.tipLocal.y, anchor.z + pz));
    });

    return g;
  }

  function buildComponent(comp) {
    const t = String(comp.type || '').toLowerCase();
    if (t === 'resistor') return buildResistor(comp);
    if (t === 'diode') return buildDiode(comp);
    if (t === 'to92' || t === 'transistor' || t === 'bjt') return buildTO92(comp);
    if (t === 'to220' || t === 'scr' || t === 'thyristor') return buildTO220(comp);
    if (t === 'potentiometer' || t === 'pot' || t === 'rv') return buildPotentiometer(comp);
    if (t === 'transformer' || t === 'ac_source' || t === 'tr') return buildTransformer(comp);
    if (t === 'battery' || t === 'battery_9v' || t === 'dc_source') return buildBattery(comp);
    if (t === 'motor' || t === 'dc_motor') return buildMotor(comp);
    return buildResistor(comp);
  }

  // Build all components from spec
  const components = spec?.components || [];
  components.forEach((comp) => {
    const group = buildComponent(comp);
    group.name = `comp_${comp.id}`;
    scene.add(group);

    const ghostGroup = makeGhostClone(group, 0x0ea5e9, 0.28);
    scene.add(ghostGroup);

    const pickInfo = {
      kind: 'component',
      id: comp.id,
      refId: comp.id,
      label: comp.label || `${comp.id} ${comp.value || comp.partNumber || ''}`.trim(),
      value: comp.value || comp.partNumber || '',
      pins: comp.pins || [],
    };
    tagPickable(group, pickInfo);

    componentMap.set(comp.id, {
      spec: comp,
      group,
      ghostGroup,
      materials: collectMaterials(group),
    });
  });

  // ============================================================================
  // Jumper wire routing & pulse beads
  // ============================================================================
  function resolveEndpoint(end) {
    if (!end) return null;
    if (end.col != null && end.row != null) {
      return {
        pos: holeToWorld(end.col, end.row),
        isBoardHole: true,
        normal: new THREE.Vector3(0, 1, 0),
      };
    }
    const offId = end.offBoardId || end.componentId || end.refId;
    if (offId) {
      const pLbl = end.pinLabel || end.pinId || end.pin;
      const key1 = `${offId}.${pLbl}`;
      const key2 = `${offId}.${String(pLbl).toLowerCase()}`;
      const pos = terminalAnchors.get(key1) || terminalAnchors.get(key2);
      if (pos) {
        return { pos: pos.clone(), isBoardHole: false, normal: new THREE.Vector3(0, 1, 0) };
      }
      // Fallback: first matching key starting with `${offId}.`
      for (const [k, v] of terminalAnchors.entries()) {
        if (k.startsWith(`${offId}.`)) return { pos: v.clone(), isBoardHole: false, normal: new THREE.Vector3(0, 1, 0) };
      }
    }
    return null;
  }

  function buildWireCurve(epA, epB, routeHint = 'arch', laneIdx = 0) {
    const a = epA.pos;
    const b = epB.pos;
    const dist = a.distanceTo(b);
    const laneOffset = ((laneIdx % 5) - 2) * 0.085;

    if (routeHint === 'rail') {
      const h = BOARD_TOP_Y + 0.24 + (laneIdx % 3) * 0.09;
      return new THREE.CatmullRomCurve3([
        a.clone().add(new THREE.Vector3(0, 0.04, 0)),
        new THREE.Vector3(a.x, h, a.z),
        new THREE.Vector3((a.x + b.x) / 2, h + 0.06, (a.z + b.z) / 2 + laneOffset * 0.5),
        new THREE.Vector3(b.x, h, b.z),
        b.clone().add(new THREE.Vector3(0, 0.04, 0)),
      ], false, 'catmullrom', 0.35);
    }

    if (routeHint === 'short') {
      const h = BOARD_TOP_Y + Math.min(0.32 + dist * 0.14, 0.72) + (laneIdx % 3) * 0.06;
      return new THREE.CatmullRomCurve3([
        a.clone().add(new THREE.Vector3(0, 0.04, 0)),
        new THREE.Vector3(a.x, h, a.z),
        new THREE.Vector3(b.x, h, b.z),
        b.clone().add(new THREE.Vector3(0, 0.04, 0)),
      ], false, 'catmullrom', 0.42);
    }

    if (routeHint === 'external') {
      const heightDiff = Math.abs(a.y - b.y);
      const swayZ = ((laneIdx % 2 === 0 ? 1 : -1) * 0.22) + laneOffset * 0.7;
      // Tall terminal (e.g. BAT1 9V snap post) curves smoothly sideways & down with zero antenna spike
      if (heightDiff > 0.75) {
        const high = a.y > b.y ? a : b;
        const low = a.y > b.y ? b : a;
        const pts = [
          high.clone(),
          new THREE.Vector3(
            THREE.MathUtils.lerp(high.x, low.x, 0.22),
            high.y + 0.14,
            THREE.MathUtils.lerp(high.z, low.z, 0.24),
          ),
          new THREE.Vector3(
            THREE.MathUtils.lerp(high.x, low.x, 0.62),
            THREE.MathUtils.lerp(high.y, low.y, 0.52) + 0.18,
            THREE.MathUtils.lerp(high.z, low.z, 0.64),
          ),
          new THREE.Vector3(low.x, low.y + 0.38, low.z),
          low.clone().add(new THREE.Vector3(0, 0.04, 0)),
        ];
        if (a.y <= b.y) pts.reverse();
        return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
      }

      // Low bench terminals (TR1, RV1, MOTOR): gentle cable drape above board
      const midY = Math.max(a.y, b.y) + 0.42 + (laneIdx % 3) * 0.12;
      return new THREE.CatmullRomCurve3([
        a.clone(),
        new THREE.Vector3(
          THREE.MathUtils.lerp(a.x, b.x, 0.18),
          Math.max(a.y + 0.22, midY * 0.88),
          THREE.MathUtils.lerp(a.z, b.z, 0.18) + swayZ * 0.35,
        ),
        new THREE.Vector3(
          THREE.MathUtils.lerp(a.x, b.x, 0.52),
          midY,
          THREE.MathUtils.lerp(a.z, b.z, 0.52) + swayZ * 0.6,
        ),
        new THREE.Vector3(b.x, b.y + 0.36, b.z),
        b.clone().add(new THREE.Vector3(0, 0.04, 0)),
      ], false, 'catmullrom', 0.45);
    }

    // Default 'arch' (kept sleek so transistor/SCR front silkscreen stays clearly readable)
    const archH = Math.max(a.y, b.y) + Math.min(0.46 + dist * 0.09, 1.05) + (laneIdx % 3) * 0.1;
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2 + laneOffset * 1.4;
    return new THREE.CatmullRomCurve3([
      a.clone().add(new THREE.Vector3(0, 0.04, 0)),
      new THREE.Vector3(a.x, Math.max(a.y + 0.32, archH * 0.78), a.z),
      new THREE.Vector3(midX, archH, midZ),
      new THREE.Vector3(b.x, Math.max(b.y + 0.32, archH * 0.78), b.z),
      b.clone().add(new THREE.Vector3(0, 0.04, 0)),
    ], false, 'catmullrom', 0.46);
  }

  const beadGeo = new THREE.SphereGeometry(0.068, 10, 10);
  const steps = spec?.steps || [];
  let wireLane = 0;
  steps.forEach((step) => {
    if (step.kind !== 'wire') return;
    const epA = resolveEndpoint(step.from);
    const epB = resolveEndpoint(step.to);
    if (!epA || !epB) return;

    const curve = buildWireCurve(epA, epB, step.routeHint || 'arch', wireLane++);
    const wColor = resolveColorHex(step.color, '#2563eb');
    const wireMat = new THREE.MeshStandardMaterial({
      color: wColor,
      roughness: 0.38,
      metalness: 0.06,
      emissive: wColor,
      emissiveIntensity: 0.0,
    });

    const g = new THREE.Group();
    g.name = `wire_${step.id}`;

    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.052, 10, false);
    const tube = new THREE.Mesh(tubeGeo, wireMat);
    tube.castShadow = true;
    tube.receiveShadow = true;
    g.add(tube);

    // Slightly thicker invisible hit mesh for effortless clicking on wires
    const hitGeo = new THREE.TubeGeometry(curve, 24, 0.14, 6, false);
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    g.add(hitMesh);

    // Metallic inserted pin tips & insulated collars at each endpoint
    for (const ep of [epA, epB]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.16, 12), pinCollarMat);
      collar.position.set(ep.pos.x, ep.pos.y + (ep.isBoardHole ? 0.12 : 0.06), ep.pos.z);
      collar.castShadow = true;
      g.add(collar);

      if (ep.isBoardHole) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.24, 10), leadMetalMat);
        pin.position.set(ep.pos.x, ep.pos.y - 0.04, ep.pos.z);
        g.add(pin);
      }
    }

    // Current-flow pulse beads (hidden unless powerOn && netIsActive)
    const pColor = NET_PULSE_COLORS[step.net] ?? 0x38bdf8;
    const beadMat = new THREE.MeshBasicMaterial({ color: pColor });
    const beads = [];
    const beadCount = step.routeHint === 'rail' ? 2 : 3;
    for (let i = 0; i < beadCount; i++) {
      const bead = new THREE.Mesh(beadGeo, beadMat);
      bead.visible = false;
      g.add(bead);
      beads.push({ mesh: bead, phase: i / beadCount });
    }

    scene.add(g);

    // Unmistakable glowing translucent ghost outline + guide beads for active next step
    const ghostGroup = new THREE.Group();
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.62, depthWrite: false });
    const ghostTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.072, 10, false), ghostMat);
    ghostGroup.add(ghostTube);
    const ghostDotMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, depthWrite: false });
    const ghostDots = [];
    for (let i = 0; i < 6; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), ghostDotMat);
      ghostGroup.add(dot);
      ghostDots.push({ mesh: dot, phase: i / 6 });
    }
    ghostGroup.visible = false;
    scene.add(ghostGroup);

    const pickInfo = {
      kind: 'wire',
      id: step.id,
      refId: step.id,
      stepId: step.id,
      label: step.shortLabel || step.id,
      net: step.net || '',
    };
    hitMesh.userData.pickInfo = pickInfo;
    tube.userData.pickInfo = pickInfo;
    pickables.push(hitMesh, tube);

    wireMap.set(step.id, {
      step,
      group: g,
      ghostGroup,
      ghostMat,
      ghostDots,
      curve,
      wireMat,
      beads,
      epA,
      epB,
    });
  });

  // Reusable pulsing target ring markers for active step / selected part
  const ringGeo = new THREE.RingGeometry(0.16, 0.25, 24);
  ringGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const rm = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, rm);
    ring.visible = false;
    scene.add(ring);
    highlightRings.push(ring);
  }

  // ============================================================================
  // State & visual updates
  // ============================================================================
  let connectedSet = new Set();
  let activeStepId = null;
  let selectedRefId = null;
  let hoveredRefId = null;
  let simState = {
    powerOn: false,
    activeNets: new Set(),
    motorRpmRatio: 0,
    potRatio: 0.55,
    isComplete: false,
  };

  function getStepById(stepId) {
    return steps.find((s) => s.id === stepId) || null;
  }

  function refreshVisibilityAndHighlights() {
    // Identify connected component refIds from step IDs OR direct component IDs
    const connectedCompIds = new Set();
    const connectedWireIds = new Set();
    steps.forEach((step) => {
      if (connectedSet.has(step.id) || connectedSet.has(step.refId)) {
        if (step.kind === 'component') connectedCompIds.add(step.refId || step.id);
        if (step.kind === 'wire') connectedWireIds.add(step.id);
      }
    });
    // Also tolerate raw component/wire ids in connectedSet
    connectedSet.forEach((id) => {
      if (componentMap.has(id)) connectedCompIds.add(id);
      if (wireMap.has(id)) connectedWireIds.add(id);
    });

    const activeStep = activeStepId ? getStepById(activeStepId) : null;

    // Update components
    componentMap.forEach((entry, id) => {
      const isOffBoard = Boolean(entry.spec.offBoard) || ['transformer', 'battery', 'motor'].includes(String(entry.spec.type || '').toLowerCase());
      const isConnected = connectedCompIds.has(id);
      const isActiveGhost = !isConnected && activeStep && activeStep.kind === 'component' && (activeStep.refId === id || activeStep.id === id);

      // Keep off-board hardware subtly grounded/present even before wiring?
      // Showing TR1/BAT1/MOTOR always (or dimmed slightly when unconnected) makes external wire targets clear!
      entry.group.visible = isConnected || isOffBoard;
      entry.ghostGroup.visible = Boolean(isActiveGhost);

      const isSelected = selectedRefId === id || (activeStep && selectedRefId === activeStep.id && activeStep.refId === id);
      const isHovered = hoveredRefId === id;
      entry.materials.forEach((m) => {
        if (m === trPowerLedMat || m === motorStatusLedMat) return;
        if (isSelected) {
          m.emissive.setHex(0x0284c7);
          m.emissiveIntensity = 0.28;
        } else if (isHovered) {
          m.emissive.setHex(0x38bdf8);
          m.emissiveIntensity = 0.16;
        } else if (!isConnected && isOffBoard) {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0.0;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0.0;
        }
      });
    });

    // Update wires
    wireMap.forEach((entry, stepId) => {
      const isConnected = connectedWireIds.has(stepId);
      const isActiveGhost = !isConnected && activeStepId === stepId;
      entry.group.visible = isConnected;
      entry.ghostGroup.visible = isActiveGhost;

      const isSelected = selectedRefId === stepId;
      const isHovered = hoveredRefId === stepId;
      const netActive = simState.powerOn && simState.activeNets.has(entry.step.net);
      if (isSelected) {
        entry.wireMat.emissiveIntensity = 0.45;
      } else if (isHovered) {
        entry.wireMat.emissiveIntensity = 0.28;
      } else if (netActive && isConnected) {
        entry.wireMat.emissiveIntensity = 0.12;
      } else {
        entry.wireMat.emissiveIntensity = 0.0;
      }
    });

    // Update pulsing target rings for active step
    highlightRings.forEach((r) => { r.visible = false; });
    if (activeStep && !connectedSet.has(activeStep.id)) {
      if (activeStep.kind === 'wire') {
        const w = wireMap.get(activeStep.id);
        if (w) {
          [w.epA, w.epB].forEach((ep, idx) => {
            const ring = highlightRings[idx];
            if (ring) {
              ring.position.set(ep.pos.x, ep.pos.y + (ep.isBoardHole ? 0.02 : 0.06), ep.pos.z);
              ring.visible = true;
            }
          });
        }
      } else if (activeStep.kind === 'component') {
        const cEntry = componentMap.get(activeStep.refId);
        if (cEntry) {
          const pinsWithHoles = (cEntry.spec.pins || []).filter((p) => p.hole && p.hole.col != null);
          pinsWithHoles.slice(0, highlightRings.length).forEach((p, idx) => {
            const pos = holeToWorld(p.hole.col, p.hole.row);
            const ring = highlightRings[idx];
            ring.position.set(pos.x, BOARD_TOP_Y + 0.02, pos.z);
            ring.visible = true;
          });
        }
      }
    }
  }

  function applyPotKnobRotation(ratio) {
    if (!potKnobPivot) return;
    const clamped = THREE.MathUtils.clamp(ratio ?? 0.5, 0, 1);
    // -135 deg (0%) to +135 deg (100%) clockwise when viewed from top
    potKnobPivot.rotation.y = THREE.MathUtils.degToRad(135 - clamped * 270);
  }

  // Initial state: show everything visible until setConnected is called
  steps.forEach((s) => connectedSet.add(s.id));
  applyPotKnobRotation(simState.potRatio);
  refreshVisibilityAndHighlights();

  // ============================================================================
  // Pointer hover / click raycasting
  // ============================================================================
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };

  function updatePointer(ev) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function pickAt(ev) {
    updatePointer(ev);
    raycaster.setFromCamera(pointer, camera);
    const visiblePickables = pickables.filter((m) => {
      let cur = m;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    });
    const hits = raycaster.intersectObjects(visiblePickables, false);
    if (hits.length > 0) return hits[0].object.userData.pickInfo || null;
    return null;
  }

  const onPointerMove = (ev) => {
    const info = pickAt(ev);
    const newHover = info ? info.refId : null;
    if (newHover !== hoveredRefId) {
      hoveredRefId = newHover;
      renderer.domElement.style.cursor = hoveredRefId ? 'pointer' : 'grab';
      refreshVisibilityAndHighlights();
    }
  };

  const onPointerDown = (ev) => {
    downPos = { x: ev.clientX, y: ev.clientY };
  };

  const onPointerUp = (ev) => {
    const dx = ev.clientX - downPos.x;
    const dy = ev.clientY - downPos.y;
    if (dx * dx + dy * dy > 25) return; // drag/orbit, not a click
    const info = pickAt(ev);
    if (info) {
      selectedRefId = info.refId;
      refreshVisibilityAndHighlights();
      onSelect(info);
    }
  };

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  // ============================================================================
  // ResizeObserver
  // ============================================================================
  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const w = Math.max(1, entry.contentRect.width);
      const h = Math.max(1, entry.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
  });
  resizeObserver.observe(container);

  // ============================================================================
  // Animation loop
  // ============================================================================
  let rafId = 0;
  let lastTime = performance.now();
  let flowClock = 0;
  let motorSpeedSmooth = 0;
  let potSmooth = simState.potRatio;
  let disposed = false;

  const tmpVec = new THREE.Vector3();

  function animate(now) {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);

    const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
    lastTime = now;
    flowClock += dt;

    // Smooth camera preset transition
    if (camAnim) {
      camAnim.t = Math.min(1, camAnim.t + dt * 2.8);
      const e = 1 - Math.pow(1 - camAnim.t, 3);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, e);
      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, e);
      if (camAnim.t >= 1) camAnim = null;
    }

    controls.update();

    // Smooth motor fan speed
    const targetSpeed = simState.powerOn && simState.isComplete ? (simState.motorRpmRatio || 0) : 0;
    motorSpeedSmooth += (targetSpeed - motorSpeedSmooth) * Math.min(1, dt * 4.5);
    if (fanGroup && motorSpeedSmooth > 0.002) {
      // Max ~22 rad/s feels lively and readable without strobing
      fanGroup.rotation.z -= motorSpeedSmooth * 22.0 * dt;
    }

    // Smooth pot knob rotation
    potSmooth += ((simState.potRatio ?? 0.5) - potSmooth) * Math.min(1, dt * 10);
    applyPotKnobRotation(potSmooth);

    // Status LEDs
    if (trPowerLedMat) {
      trPowerLedMat.emissiveIntensity = simState.powerOn ? 1.4 : 0.0;
    }
    if (motorStatusLedMat) {
      motorStatusLedMat.emissiveIntensity = targetSpeed > 0.02 ? 0.5 + motorSpeedSmooth * 1.6 : 0.0;
    }

    // Animated pulse beads along active connected wires + ghost guide animation
    wireMap.forEach((entry) => {
      if (entry.ghostGroup.visible && entry.ghostDots) {
        entry.ghostMat.opacity = 0.48 + 0.24 * Math.sin(flowClock * 4.5);
        entry.ghostDots.forEach((d) => {
          const gu = Math.min(0.9999, Math.max(0, (((d.phase + flowClock * 0.35) % 1) + 1) % 1));
          entry.curve.getPointAt(gu, tmpVec);
          d.mesh.position.copy(tmpVec);
        });
      }
      const netOn = entry.group.visible && simState.powerOn && simState.activeNets.has(entry.step.net);
      const isMotorPath = entry.step.net === 'NET_SCR_ANODE' || entry.step.net === 'NET_12V_AC';
      const speed = isMotorPath ? 0.35 + motorSpeedSmooth * 0.85 : 0.42;
      entry.beads.forEach((b) => {
        if (!netOn) {
          b.mesh.visible = false;
          return;
        }
        b.mesh.visible = true;
        const u = Math.min(0.9999, Math.max(0, (((b.phase + flowClock * speed) % 1) + 1) % 1));
        entry.curve.getPointAt(u, tmpVec);
        b.mesh.position.copy(tmpVec);
        const s = 0.85 + 0.3 * Math.sin(u * Math.PI);
        b.mesh.scale.setScalar(s);
      });
    });

    // Subtle pulse on target hole rings for active step
    const pulse = 1 + 0.16 * Math.sin(flowClock * 5.2);
    highlightRings.forEach((ring) => {
      if (ring.visible) {
        ring.scale.setScalar(pulse);
        ring.material.opacity = 0.52 + 0.35 * Math.sin(flowClock * 5.2);
      }
    });

    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(animate);

  // ============================================================================
  // Public API
  // ============================================================================
  function setConnected(nextConnected, nextActiveStepId = null) {
    connectedSet = toSet(nextConnected);
    activeStepId = nextActiveStepId || null;
    refreshVisibilityAndHighlights();
  }

  function setSimulation(next = {}) {
    if (next.powerOn !== undefined) simState.powerOn = Boolean(next.powerOn);
    if (next.activeNets !== undefined) simState.activeNets = toSet(next.activeNets);
    if (next.motorRpmRatio !== undefined) simState.motorRpmRatio = Number(next.motorRpmRatio) || 0;
    if (next.potRatio !== undefined) simState.potRatio = Number(next.potRatio);
    if (next.isComplete !== undefined) simState.isComplete = Boolean(next.isComplete);
    refreshVisibilityAndHighlights();
  }

  function setSelected(refId) {
    selectedRefId = refId || null;
    refreshVisibilityAndHighlights();
  }

  function setView(preset = '3d', instant = false) {
    const p = VIEW_PRESETS[preset] || VIEW_PRESETS['3d'];
    activeView = preset;
    if (instant) {
      camAnim = null;
      camera.position.copy(p.pos);
      controls.target.copy(p.target);
      controls.update();
    } else {
      camAnim = {
        t: 0,
        fromPos: camera.position.clone(),
        fromTarget: controls.target.clone(),
        toPos: p.pos.clone(),
        toTarget: p.target.clone(),
      };
    }
  }

  function dispose() {
    disposed = true;
    cancelAnimationFrame(rafId);
    resizeObserver.disconnect();
    renderer.domElement.removeEventListener('pointermove', onPointerMove);
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    renderer.domElement.removeEventListener('pointerup', onPointerUp);
    controls.dispose();
    textures.forEach((t) => t.dispose());
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
    if (window.__BREADBOARD_DEBUG__?.scene === scene) {
      delete window.__BREADBOARD_DEBUG__;
    }
  }

  // Lightweight debug helper for automated headless verification
  window.__BREADBOARD_DEBUG__ = {
    scene,
    setView: (preset, instant = true) => setView(preset, instant),
    getState: () => ({
      activeView,
      connectedCount: connectedSet.size,
      activeStepId,
      selectedRefId,
      powerOn: simState.powerOn,
      isComplete: simState.isComplete,
      motorRpmRatio: simState.motorRpmRatio,
      potRatio: simState.potRatio,
      fanAngleZ: fanGroup ? fanGroup.rotation.z : 0,
      potKnobAngleY: potKnobPivot ? potKnobPivot.rotation.y : 0,
      activeNetsCount: simState.activeNets.size,
      cameraPos: camera.position.toArray(),
      target: controls.target.toArray(),
    }),
    getComponentCount: () => componentMap.size,
    getWireCount: () => wireMap.size,
  };

  return {
    setConnected,
    setSimulation,
    setSelected,
    setView,
    dispose,
  };
}
