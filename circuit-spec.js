// Exact 400-point half-size breadboard specification and real connectivity
// simulator for the Proteus SCR + PUT-equivalent DC motor speed controller.
// Zero external dependencies (pure ES module).

export function stripId(col, row) {
  if (row === 'top+' || row === 'top-' || row === 'bot+' || row === 'bot-') {
    return `rail:${row}`;
  }
  const c = Number(col);
  if (!Number.isInteger(c) || c < 1 || c > 30) {
    throw new Error(`Invalid breadboard column: ${col}`);
  }
  if (['a', 'b', 'c', 'd', 'e'].includes(row)) {
    return `strip:T${c}`;
  }
  if (['f', 'g', 'h', 'i', 'j'].includes(row)) {
    return `strip:B${c}`;
  }
  throw new Error(`Invalid breadboard row: ${row}`);
}

// Alias for callers following board.holePos naming.
export const getStripNet = stripId;

// Standard 4-band resistor colors (5% gold tolerance).
const COLOR = {
  black: '#111827',
  brown: '#7c2d12',
  red: '#dc2626',
  orange: '#f97316',
  white: '#f8fafc',
  gold: '#d4af37',
};

// Wire colors grouped by electrical net.
const WIRE_COLOR = {
  NET_12V_AC: '#dc2626',      // Red: 12V AC supply
  NET_GND: '#1e293b',         // Dark slate/black: 0V ground
  NET_BAT_POS: '#ef4444',     // Bright red: +9V battery
  NET_R1_RV1: '#2563eb',      // Blue: divider node R1 -> RV1 pin 1
  NET_PUT_ANODE: '#f97316',   // Orange: RV1 wiper -> Q1 emitter
  NET_PUT_GATE: '#16a34a',    // Green: 4.5V control voltage / PUT gate
  NET_Q1C_Q2B: '#06b6d4',     // Cyan: Q1 collector <-> Q2 base
  NET_PUT_CATHODE: '#ec4899', // Pink (unused wire color; direct strip)
  NET_SCR_GATE: '#eab308',    // Yellow: SCR gate trigger node
  NET_SCR_ANODE: '#9333ea',   // Purple: SCR anode / motor(-) / D2(A)
};

export const CIRCUIT_SPEC = {
  meta: {
    title: 'SCR DC Motor Speed Control',
    subtitle: 'PUT (BC557+BC547) Phase-Control Trigger with BT151 SCR',
    sourceSchematic: 'Screenshot 2026-12-19 111643.png',
    acRmsV: 12,
    acFreqHz: 50,
    batteryV: 9,
  },

  board: {
    cols: 30,
    pitch: 1,
    topStrip: ['a', 'b', 'c', 'd', 'e'],
    botStrip: ['f', 'g', 'h', 'i', 'j'],
    rails: ['top+', 'top-', 'bot+', 'bot-'],
  },

  // Helper returning the internal electrical strip/rail ID for a breadboard hole.
  holePos: stripId,

  components: [
    // --- Off-board modules (bench fixtures, wired via steps L1..L9) ---
    {
      id: 'TR1',
      type: 'transformer',
      label: 'TR1',
      value: '12V-0-12V AC',
      partNumber: 'TRAN-2P3S',
      facing: 'right',
      offBoard: true,
      offBoardAnchor: { x: -22, y: 0, z: -5.5 },
      pins: [
        { id: '12v', label: '12V', net: 'NET_12V_AC', hole: null, offBoard: true },
        { id: '0', label: '0', net: 'NET_GND', hole: null, offBoard: true },
      ],
    },
    {
      id: 'RV1',
      type: 'potentiometer',
      label: 'RV1',
      value: '10kΩ',
      partNumber: 'B10K',
      facing: 'up',
      offBoard: true,
      offBoardAnchor: { x: -21, y: 0, z: 3.0 },
      pins: [
        { id: '1', label: '1', net: 'NET_R1_RV1', hole: null, offBoard: true },
        { id: 'w', label: 'W', net: 'NET_PUT_ANODE', hole: null, offBoard: true },
        { id: '3', label: '3', net: 'NET_GND', hole: null, offBoard: true },
      ],
    },
    {
      id: 'BAT1',
      type: 'battery',
      label: 'BAT1',
      value: '9V DC',
      partNumber: '6F22 9V',
      facing: 'up',
      offBoard: true,
      offBoardAnchor: { x: -8.5, y: 0, z: 13.5 },
      pins: [
        { id: 'pos', label: '+', net: 'NET_BAT_POS', hole: null, offBoard: true },
        { id: 'neg', label: '-', net: 'NET_GND', hole: null, offBoard: true },
      ],
    },
    {
      id: 'MOTOR',
      type: 'motor',
      label: 'MOTOR',
      value: '12V DC',
      partNumber: 'DC-MOTOR',
      facing: 'front',
      offBoard: true,
      offBoardAnchor: { x: 22, y: 0, z: -0.5 },
      pins: [
        { id: 'pos', label: '+', net: 'NET_12V_AC', hole: null, offBoard: true },
        { id: 'neg', label: '-', net: 'NET_SCR_ANODE', hole: null, offBoard: true },
      ],
    },

    // --- On-board components (placed on breadboard holes) ---
    {
      id: 'R1',
      type: 'resistor',
      label: 'R1',
      value: '3.9kΩ',
      partNumber: '1/4W 5%',
      colorBands: [COLOR.orange, COLOR.white, COLOR.red, COLOR.gold],
      colorBandNames: ['Orange', 'White', 'Red', 'Gold'],
      orientation: 'vertical',
      pins: [
        { id: 'p1', label: '1', net: 'NET_12V_AC', hole: { col: 5, row: 'top+' } },
        { id: 'p2', label: '2', net: 'NET_R1_RV1', hole: { col: 5, row: 'b' } },
      ],
    },
    {
      id: 'R6',
      type: 'resistor',
      label: 'R6',
      value: '10kΩ',
      partNumber: '1/4W 5%',
      colorBands: [COLOR.brown, COLOR.black, COLOR.orange, COLOR.gold],
      colorBandNames: ['Brown', 'Black', 'Orange', 'Gold'],
      orientation: 'vertical',
      pins: [
        { id: 'p1', label: '1', net: 'NET_BAT_POS', hole: { col: 10, row: 'bot+' } },
        { id: 'p2', label: '2', net: 'NET_PUT_GATE', hole: { col: 10, row: 'h' } },
      ],
    },
    {
      id: 'R2',
      type: 'resistor',
      label: 'R2',
      value: '10kΩ',
      partNumber: '1/4W 5%',
      colorBands: [COLOR.brown, COLOR.black, COLOR.orange, COLOR.gold],
      colorBandNames: ['Brown', 'Black', 'Orange', 'Gold'],
      orientation: 'horizontal',
      pins: [
        { id: 'p1', label: '1', net: 'NET_PUT_GATE', hole: { col: 10, row: 'g' } },
        { id: 'p2', label: '2', net: 'NET_GND', hole: { col: 14, row: 'g' } },
      ],
    },
    {
      id: 'R3',
      type: 'resistor',
      label: 'R3',
      value: '1kΩ',
      partNumber: '1/4W 5%',
      colorBands: [COLOR.brown, COLOR.black, COLOR.red, COLOR.gold],
      colorBandNames: ['Brown', 'Black', 'Red', 'Gold'],
      orientation: 'horizontal',
      pins: [
        { id: 'p1', label: '1', net: 'NET_PUT_CATHODE', hole: { col: 16, row: 'd' } },
        { id: 'p2', label: '2', net: 'NET_SCR_GATE', hole: { col: 20, row: 'd' } },
      ],
    },
    {
      id: 'R4',
      type: 'resistor',
      label: 'R4',
      value: '10kΩ',
      partNumber: '1/4W 5%',
      colorBands: [COLOR.brown, COLOR.black, COLOR.orange, COLOR.gold],
      colorBandNames: ['Brown', 'Black', 'Orange', 'Gold'],
      orientation: 'vertical',
      pins: [
        { id: 'p1', label: '1', net: 'NET_SCR_GATE', hole: { col: 20, row: 'b' } },
        { id: 'p2', label: '2', net: 'NET_GND', hole: { col: 20, row: 'top-' } },
      ],
    },
    {
      id: 'Q1',
      type: 'to92',
      label: 'Q1',
      value: 'PNP',
      partNumber: 'BC557',
      orientation: 'horizontal',
      facing: 'front', // Flat face toward viewer (+Z): left-to-right is C-B-E
      pins: [
        { id: 'C', label: 'C', net: 'NET_Q1C_Q2B', hole: { col: 9, row: 'c' } },
        { id: 'B', label: 'B', net: 'NET_PUT_GATE', hole: { col: 10, row: 'c' } },
        { id: 'E', label: 'E', net: 'NET_PUT_ANODE', hole: { col: 11, row: 'c' } },
      ],
    },
    {
      id: 'Q2',
      type: 'to92',
      label: 'Q2',
      value: 'NPN',
      partNumber: 'BC547',
      orientation: 'horizontal',
      facing: 'front', // Flat face toward viewer (+Z): left-to-right is C-B-E
      pins: [
        { id: 'C', label: 'C', net: 'NET_PUT_GATE', hole: { col: 14, row: 'c' } },
        { id: 'B', label: 'B', net: 'NET_Q1C_Q2B', hole: { col: 15, row: 'c' } },
        { id: 'E', label: 'E', net: 'NET_PUT_CATHODE', hole: { col: 16, row: 'c' } },
      ],
    },
    {
      id: 'U1',
      type: 'to220',
      label: 'U1',
      value: 'SCR 12A',
      partNumber: 'BT151',
      orientation: 'horizontal',
      facing: 'front', // Marked front face toward viewer (+Z): left-to-right is K-A-G (tab = A)
      pins: [
        { id: 'K', label: 'K', net: 'NET_GND', hole: { col: 23, row: 'c' } },
        { id: 'A', label: 'A', net: 'NET_SCR_ANODE', hole: { col: 24, row: 'c' } },
        { id: 'G', label: 'G', net: 'NET_SCR_GATE', hole: { col: 25, row: 'c' } },
      ],
    },
    {
      id: 'D2',
      type: 'diode',
      label: 'D2',
      value: '1N4007',
      partNumber: '1N4007',
      orientation: 'vertical', // Silver cathode band at top (27top+)
      pins: [
        { id: 'K', label: 'K', net: 'NET_12V_AC', hole: { col: 27, row: 'top+' } },
        { id: 'A', label: 'A', net: 'NET_SCR_ANODE', hole: { col: 27, row: 'c' } },
      ],
    },
  ],

  // Canonical expected netlist matching the Proteus schematic 1:1.
  nets: {
    NET_12V_AC: ['TR1.12v', 'R1.p1', 'MOTOR.pos', 'D2.K'],
    NET_GND: ['TR1.0', 'RV1.3', 'R4.p2', 'U1.K', 'BAT1.neg', 'R2.p2'],
    NET_R1_RV1: ['R1.p2', 'RV1.1'],
    NET_PUT_ANODE: ['RV1.w', 'Q1.E'],
    NET_PUT_GATE: ['Q1.B', 'Q2.C', 'R6.p2', 'R2.p1'],
    NET_Q1C_Q2B: ['Q1.C', 'Q2.B'],
    NET_PUT_CATHODE: ['Q2.E', 'R3.p1'],
    NET_SCR_GATE: ['R3.p2', 'R4.p1', 'U1.G'],
    NET_SCR_ANODE: ['MOTOR.neg', 'D2.A', 'U1.A'],
    NET_BAT_POS: ['BAT1.pos', 'R6.p1'],
  },

  // 26 ordered wiring steps:
  //   1..9   On-board components (Q1, Q2, U1, D2, R1, R6, R2, R3, R4)
  //   10..17 Breadboard jumper wires (W1..W8)
  //   18..26 Off-board hardware leads (L1..L9)
  steps: [
    // --- On-board components ---
    {
      index: 1,
      id: 'C_Q1',
      kind: 'component',
      refId: 'Q1',
      shortLabel: 'Q1 BC557 (C:9c B:10c E:11c)',
      color: '#334155',
      net: 'NET_PUT_GATE',
    },
    {
      index: 2,
      id: 'C_Q2',
      kind: 'component',
      refId: 'Q2',
      shortLabel: 'Q2 BC547 (C:14c B:15c E:16c)',
      color: '#334155',
      net: 'NET_PUT_GATE',
    },
    {
      index: 3,
      id: 'C_U1',
      kind: 'component',
      refId: 'U1',
      shortLabel: 'U1 BT151 SCR (K:23c A:24c G:25c)',
      color: '#334155',
      net: 'NET_SCR_ANODE',
    },
    {
      index: 4,
      id: 'C_D2',
      kind: 'component',
      refId: 'D2',
      shortLabel: 'D2 1N4007 (K-band:27top+ A:27c)',
      color: '#334155',
      net: 'NET_SCR_ANODE',
    },
    {
      index: 5,
      id: 'C_R1',
      kind: 'component',
      refId: 'R1',
      shortLabel: 'R1 3.9kΩ (5top+ → 5b)',
      color: '#f97316',
      net: 'NET_R1_RV1',
    },
    {
      index: 6,
      id: 'C_R6',
      kind: 'component',
      refId: 'R6',
      shortLabel: 'R6 10kΩ (10bot+ → 10h)',
      color: '#7c2d12',
      net: 'NET_BAT_POS',
    },
    {
      index: 7,
      id: 'C_R2',
      kind: 'component',
      refId: 'R2',
      shortLabel: 'R2 10kΩ (10g → 14g)',
      color: '#7c2d12',
      net: 'NET_PUT_GATE',
    },
    {
      index: 8,
      id: 'C_R3',
      kind: 'component',
      refId: 'R3',
      shortLabel: 'R3 1kΩ (16d → 20d)',
      color: '#dc2626',
      net: 'NET_SCR_GATE',
    },
    {
      index: 9,
      id: 'C_R4',
      kind: 'component',
      refId: 'R4',
      shortLabel: 'R4 10kΩ (20b → 20top-)',
      color: '#7c2d12',
      net: 'NET_SCR_GATE',
    },

    // --- Breadboard jumper wires ---
    {
      index: 10,
      id: 'W1',
      kind: 'wire',
      refId: 'W1',
      shortLabel: 'W1: GND rail bridge (1top- → 1bot-)',
      color: WIRE_COLOR.NET_GND,
      net: 'NET_GND',
      from: { col: 1, row: 'top-' },
      to: { col: 1, row: 'bot-' },
      routeHint: 'rail',
    },
    {
      index: 11,
      id: 'W2',
      kind: 'wire',
      refId: 'W2',
      shortLabel: 'W2: Q1 B → Q2 C (10b → 14b)',
      color: WIRE_COLOR.NET_PUT_GATE,
      net: 'NET_PUT_GATE',
      from: { col: 10, row: 'b' },
      to: { col: 14, row: 'b' },
      routeHint: 'short',
    },
    {
      index: 12,
      id: 'W3',
      kind: 'wire',
      refId: 'W3',
      shortLabel: 'W3: Q1 C → Q2 B (9a → 15a)',
      color: WIRE_COLOR.NET_Q1C_Q2B,
      net: 'NET_Q1C_Q2B',
      from: { col: 9, row: 'a' },
      to: { col: 15, row: 'a' },
      routeHint: 'arch',
    },
    {
      index: 13,
      id: 'W4',
      kind: 'wire',
      refId: 'W4',
      shortLabel: 'W4: R6/R2 → Q1 B (10f → 10e)',
      color: WIRE_COLOR.NET_PUT_GATE,
      net: 'NET_PUT_GATE',
      from: { col: 10, row: 'f' },
      to: { col: 10, row: 'e' },
      routeHint: 'short',
    },
    {
      index: 14,
      id: 'W5',
      kind: 'wire',
      refId: 'W5',
      shortLabel: 'W5: R2 → GND rail (14j → 14bot-)',
      color: WIRE_COLOR.NET_GND,
      net: 'NET_GND',
      from: { col: 14, row: 'j' },
      to: { col: 14, row: 'bot-' },
      routeHint: 'short',
    },
    {
      index: 15,
      id: 'W6',
      kind: 'wire',
      refId: 'W6',
      shortLabel: 'W6: R3/R4 → U1 G (20e → 25e)',
      color: WIRE_COLOR.NET_SCR_GATE,
      net: 'NET_SCR_GATE',
      from: { col: 20, row: 'e' },
      to: { col: 25, row: 'e' },
      routeHint: 'arch',
    },
    {
      index: 16,
      id: 'W7',
      kind: 'wire',
      refId: 'W7',
      shortLabel: 'W7: U1 K → GND rail (23a → 23top-)',
      color: WIRE_COLOR.NET_GND,
      net: 'NET_GND',
      from: { col: 23, row: 'a' },
      to: { col: 23, row: 'top-' },
      routeHint: 'short',
    },
    {
      index: 17,
      id: 'W8',
      kind: 'wire',
      refId: 'W8',
      shortLabel: 'W8: U1 A → D2 A (24d → 27d)',
      color: WIRE_COLOR.NET_SCR_ANODE,
      net: 'NET_SCR_ANODE',
      from: { col: 24, row: 'd' },
      to: { col: 27, row: 'd' },
      routeHint: 'short',
    },

    // --- Off-board hardware leads ---
    {
      index: 18,
      id: 'L1',
      kind: 'wire',
      refId: 'L1',
      shortLabel: 'L1: TR1 12V → 2top+',
      color: WIRE_COLOR.NET_12V_AC,
      net: 'NET_12V_AC',
      from: { col: null, row: null, offBoardId: 'TR1', pinLabel: '12V' },
      to: { col: 2, row: 'top+' },
      routeHint: 'external',
    },
    {
      index: 19,
      id: 'L2',
      kind: 'wire',
      refId: 'L2',
      shortLabel: 'L2: TR1 0 → 2top-',
      color: WIRE_COLOR.NET_GND,
      net: 'NET_GND',
      from: { col: null, row: null, offBoardId: 'TR1', pinLabel: '0' },
      to: { col: 2, row: 'top-' },
      routeHint: 'external',
    },
    {
      index: 20,
      id: 'L3',
      kind: 'wire',
      refId: 'L3',
      shortLabel: 'L3: BAT1 + → 6bot+',
      color: WIRE_COLOR.NET_BAT_POS,
      net: 'NET_BAT_POS',
      from: { col: null, row: null, offBoardId: 'BAT1', pinLabel: '+' },
      to: { col: 6, row: 'bot+' },
      routeHint: 'external',
    },
    {
      index: 21,
      id: 'L4',
      kind: 'wire',
      refId: 'L4',
      shortLabel: 'L4: BAT1 - → 4bot-',
      color: WIRE_COLOR.NET_GND,
      net: 'NET_GND',
      from: { col: null, row: null, offBoardId: 'BAT1', pinLabel: '-' },
      to: { col: 4, row: 'bot-' },
      routeHint: 'external',
    },
    {
      index: 22,
      id: 'L5',
      kind: 'wire',
      refId: 'L5',
      shortLabel: 'L5: RV1 1 → R1 (5e)',
      color: WIRE_COLOR.NET_R1_RV1,
      net: 'NET_R1_RV1',
      from: { col: null, row: null, offBoardId: 'RV1', pinLabel: '1' },
      to: { col: 5, row: 'e' },
      routeHint: 'external',
    },
    {
      index: 23,
      id: 'L6',
      kind: 'wire',
      refId: 'L6',
      shortLabel: 'L6: RV1 W → Q1 E (11e)',
      color: WIRE_COLOR.NET_PUT_ANODE,
      net: 'NET_PUT_ANODE',
      from: { col: null, row: null, offBoardId: 'RV1', pinLabel: 'W' },
      to: { col: 11, row: 'e' },
      routeHint: 'external',
    },
    {
      index: 24,
      id: 'L7',
      kind: 'wire',
      refId: 'L7',
      shortLabel: 'L7: RV1 3 → 2bot-',
      color: WIRE_COLOR.NET_GND,
      net: 'NET_GND',
      from: { col: null, row: null, offBoardId: 'RV1', pinLabel: '3' },
      to: { col: 2, row: 'bot-' },
      routeHint: 'external',
    },
    {
      index: 25,
      id: 'L8',
      kind: 'wire',
      refId: 'L8',
      shortLabel: 'L8: MOTOR + → 28top+',
      color: WIRE_COLOR.NET_12V_AC,
      net: 'NET_12V_AC',
      from: { col: null, row: null, offBoardId: 'MOTOR', pinLabel: '+' },
      to: { col: 28, row: 'top+' },
      routeHint: 'external',
    },
    {
      index: 26,
      id: 'L9',
      kind: 'wire',
      refId: 'L9',
      shortLabel: 'L9: MOTOR - → D2 A (27e)',
      color: WIRE_COLOR.NET_SCR_ANODE,
      net: 'NET_SCR_ANODE',
      from: { col: null, row: null, offBoardId: 'MOTOR', pinLabel: '-' },
      to: { col: 27, row: 'e' },
      routeHint: 'external',
    },
  ],
};

// Lightweight Union-Find for real breadboard strip + wire connectivity checking.
class UnionFind {
  constructor() {
    this.parent = new Map();
  }
  find(x) {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root);
    }
    let cur = x;
    while (cur !== root) {
      const next = this.parent.get(cur);
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }
  union(a, b) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
  connected(a, b) {
    return this.find(a) === this.find(b);
  }
}

const COMP_BY_ID = new Map(CIRCUIT_SPEC.components.map((c) => [c.id, c]));

// Maps (offBoardId, pinLabel) -> pin node key (`pin:<id>.<pinId>`).
function endpointToNode(ep) {
  if (!ep) return null;
  if (ep.offBoardId) {
    const comp = COMP_BY_ID.get(ep.offBoardId);
    if (!comp) return null;
    const pin = comp.pins.find((p) => p.label === ep.pinLabel || p.id === ep.pinLabel);
    return pin ? `pin:${comp.id}.${pin.id}` : null;
  }
  if (ep.col != null && ep.row != null) {
    return stripId(ep.col, ep.row);
  }
  return null;
}

const REQUIRED_COMPONENT_STEPS = CIRCUIT_SPEC.steps.filter((s) => s.kind === 'component');
const WAVEFORM_SAMPLES = 80;

/**
 * Simulates breadboard connectivity via union-find and computes half-wave AC
 * SCR phase-control firing angle, duty, motor speed ratio, and scope waveform.
 *
 * @param {Iterable<string>} connectedIds - IDs of placed/wired steps
 * @param {number} rv1Ratio - Potentiometer wiper ratio [0..1] (0=GND/off, 1=max)
 * @param {boolean} powerOn - Master power switch state
 */
export function computeCircuitState(connectedIds, rv1Ratio = 0.55, powerOn = false) {
  const connected = connectedIds instanceof Set ? connectedIds : new Set(connectedIds || []);
  const r = Math.max(0, Math.min(1, Number.isFinite(rv1Ratio) ? rv1Ratio : 0));

  const uf = new UnionFind();
  const placedComps = new Set();

  // Union placed component pins into their occupied breadboard strip/rail.
  for (const step of CIRCUIT_SPEC.steps) {
    if (!connected.has(step.id)) continue;
    if (step.kind === 'component') {
      const comp = COMP_BY_ID.get(step.refId);
      if (!comp) continue;
      placedComps.add(comp.id);
      for (const pin of comp.pins) {
        if (pin.hole) {
          uf.union(`pin:${comp.id}.${pin.id}`, stripId(pin.hole.col, pin.hole.row));
        }
      }
    } else if (step.kind === 'wire') {
      const a = endpointToNode(step.from);
      const b = endpointToNode(step.to);
      if (a && b) uf.union(a, b);
    }
  }

  // Verify every canonical net is internally connected and isolated from other nets.
  const netRoots = new Map();
  let allNetsConnected = true;
  let hasShort = false;

  for (const [netName, pinRefs] of Object.entries(CIRCUIT_SPEC.nets)) {
    const firstRoot = uf.find(`pin:${pinRefs[0]}`);
    for (let i = 1; i < pinRefs.length; i++) {
      if (uf.find(`pin:${pinRefs[i]}`) !== firstRoot) {
        allNetsConnected = false;
        break;
      }
    }
    netRoots.set(netName, firstRoot);
  }

  // Check pairwise distinctness of net roots to detect unintended shorts.
  const seenRoots = new Map();
  for (const [netName, root] of netRoots.entries()) {
    if (seenRoots.has(root)) {
      hasShort = true;
      break;
    }
    seenRoots.set(root, netName);
  }

  const allComponentsPlaced = REQUIRED_COMPONENT_STEPS.every((s) => connected.has(s.id));
  const missingSteps = CIRCUIT_SPEC.steps.filter((s) => !connected.has(s.id)).map((s) => s.id);
  const wiredCount = CIRCUIT_SPEC.steps.length - missingSteps.length;
  const totalSteps = CIRCUIT_SPEC.steps.length;

  const isComplete = allNetsConnected && !hasShort && allComponentsPlaced;

  // Determine energized nets for wire pulse animations.
  const activeNets = [];
  if (powerOn && !hasShort) {
    const acLive = uf.connected('pin:TR1.12v', 'rail:top+');
    const gndLive = uf.connected('pin:TR1.0', 'rail:top-');
    const batLive =
      uf.connected('pin:BAT1.pos', 'rail:bot+') &&
      uf.connected('pin:BAT1.neg', 'rail:bot-') &&
      uf.connected('rail:top-', 'rail:bot-');

    if (acLive) activeNets.push('NET_12V_AC');
    if (gndLive || batLive) activeNets.push('NET_GND');
    if (batLive) activeNets.push('NET_BAT_POS');

    if (acLive && placedComps.has('R1') && uf.connected('pin:R1.p1', 'pin:TR1.12v')) {
      activeNets.push('NET_R1_RV1');
      if (gndLive && uf.connected('pin:RV1.1', 'pin:R1.p2') && uf.connected('pin:RV1.3', 'pin:TR1.0')) {
        activeNets.push('NET_PUT_ANODE');
      }
    }

    if (
      batLive &&
      placedComps.has('R6') &&
      placedComps.has('R2') &&
      uf.connected('pin:R6.p1', 'pin:BAT1.pos') &&
      uf.connected('pin:R2.p2', 'pin:BAT1.neg') &&
      uf.connected('pin:R6.p2', 'pin:R2.p1')
    ) {
      activeNets.push('NET_PUT_GATE');
    }
  }

  // Flat waveform and stopped motor when incomplete or powered off.
  if (!isComplete || !powerOn) {
    return {
      isComplete,
      hasShort,
      missingSteps,
      wiredCount,
      totalSteps,
      activeNets,
      firingAngleDeg: null,
      motorDuty: 0,
      rpmRatio: 0,
      avgVoltageV: 0,
      waveform: new Array(WAVEFORM_SAMPLES).fill(0),
    };
  }

  // --- Half-wave AC phase-control physics (exact Proteus schematic values) ---
  // Supply: 12V RMS sine at 50 Hz -> V_peak = 16.97 V
  // Control divider: BAT1 = 9V across R6 = 10k, R2 = 10k -> V_G = 4.5 V
  // PUT peak point: V_P = V_G + V_EB(Q1) ≈ 4.5 + 0.65 = 5.15 V
  // Input divider: R1 = 3.9k, RV1 = 10k (wiper ratio r in [0..1])
  //   V_wiper(θ) = V_peak * sin(θ) * (r * RV1) / (R1 + RV1)
  const vPeak = CIRCUIT_SPEC.meta.acRmsV * Math.SQRT2; // 16.9706 V
  const vGate = CIRCUIT_SPEC.meta.batteryV * (10000 / (10000 + 10000)); // 4.5 V
  const vPeakPoint = vGate + 0.65; // 5.15 V
  const r1 = 3900;
  const rv1 = 10000;
  const vWiperPeak = vPeak * ((r * rv1) / (r1 + rv1));
  const vScrOn = 1.0;

  let alphaRad = Math.PI; // cutoff (no firing)
  let fired = false;

  if (vWiperPeak >= vPeakPoint) {
    alphaRad = Math.asin(Math.min(1, vPeakPoint / vWiperPeak));
    fired = true;
  }

  const firingAngleDeg = fired ? Number(((alphaRad * 180) / Math.PI).toFixed(1)) : 180;
  const motorDuty = fired ? Number(((1 + Math.cos(alphaRad)) / 2).toFixed(3)) : 0;
  const avgVoltageV = fired
    ? Number((((vPeak - vScrOn) / (2 * Math.PI)) * (1 + Math.cos(alphaRad))).toFixed(2))
    : 0;
  // Max theoretical avgVoltageV at alpha=0 is (16.97 - 1.0)/pi ≈ 5.08 V.
  const vMaxAvg = (vPeak - vScrOn) / Math.PI;
  const rpmRatio = fired ? Number(Math.max(0, Math.min(1, avgVoltageV / vMaxAvg)).toFixed(3)) : 0;

  // Activate SCR anode net always when complete+powered; pulse trigger nets when firing.
  activeNets.push('NET_SCR_ANODE');
  if (fired) {
    activeNets.push('NET_Q1C_Q2B', 'NET_PUT_CATHODE', 'NET_SCR_GATE');
  }

  // 80 samples of SCR Anode voltage (Scope Channel A) across one 50Hz AC cycle [0..2π).
  const waveform = new Array(WAVEFORM_SAMPLES);
  for (let i = 0; i < WAVEFORM_SAMPLES; i++) {
    const theta = (i / WAVEFORM_SAMPLES) * 2 * Math.PI;
    if (fired && theta >= alphaRad && theta < Math.PI) {
      waveform[i] = vScrOn; // SCR latched ON (low forward drop)
    } else {
      waveform[i] = Number((vPeak * Math.sin(theta)).toFixed(2)); // SCR blocking
    }
  }

  return {
    isComplete,
    hasShort,
    missingSteps,
    wiredCount,
    totalSteps,
    activeNets,
    firingAngleDeg,
    motorDuty,
    rpmRatio,
    avgVoltageV,
    waveform,
  };
}
