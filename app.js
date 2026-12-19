import { CIRCUIT_SPEC, computeCircuitState } from './circuit-spec.js';
import { createScene } from './scene3d.js';

const steps = Array.isArray(CIRCUIT_SPEC.steps) ? CIRCUIT_SPEC.steps : [];
const totalSteps = steps.length;
const stepById = new Map(steps.map((s) => [s.id, s]));
const stepByRefId = new Map(steps.map((s) => [s.refId, s]));
const componentById = new Map((CIRCUIT_SPEC.components || []).map((c) => [c.id, c]));

const state = {
  connectedIds: new Set(steps.map((s) => s.id)), // Start fully wired & running
  powerOn: true,
  rv1Ratio: 0.75,
  viewPreset: '3d',
  drawerOpen: false,
  selectedInfo: null,
  lastSim: null,
};

// DOM references
const sceneContainer = document.getElementById('scene-container');
const statusPill = document.getElementById('status-pill');
const statusText = document.getElementById('status-text');

const btnView3d = document.getElementById('btn-view-3d');
const btnViewTop = document.getElementById('btn-view-top');
const btnStepsToggle = document.getElementById('btn-steps-toggle');
const stepsDrawer = document.getElementById('steps-drawer');
const drawerCount = document.getElementById('drawer-count');
const stepsList = document.getElementById('steps-list');

const scopeCanvas = document.getElementById('scope-canvas');
const scopeMeta = document.getElementById('scope-meta');

const hintSwatch = document.getElementById('hint-swatch');
const hintText = document.getElementById('hint-text');

const btnReset = document.getElementById('btn-reset');
const btnPrev = document.getElementById('btn-prev');
const stepSlider = document.getElementById('step-slider');
const stepCount = document.getElementById('step-count');
const btnNext = document.getElementById('btn-next');
const btnAll = document.getElementById('btn-all');
const btnPower = document.getElementById('btn-power');
const rv1Slider = document.getElementById('rv1-slider');
const rv1Value = document.getElementById('rv1-value');

stepSlider.max = String(totalSteps);
rv1Slider.value = String(Math.round(state.rv1Ratio * 100));

// Build checklist items once
const checklistButtons = new Map();
for (let i = 0; i < steps.length; i++) {
  const step = steps[i];
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'step-item';
  btn.dataset.stepId = step.id;

  const check = document.createElement('span');
  check.className = 'step-check';
  check.setAttribute('aria-hidden', 'true');

  const swatch = document.createElement('span');
  swatch.className = 'step-swatch';
  swatch.style.backgroundColor = step.color || '#64748b';
  swatch.setAttribute('aria-hidden', 'true');

  const label = document.createElement('span');
  label.className = 'step-label';
  label.textContent = step.shortLabel || step.id;

  btn.append(check, swatch, label);
  btn.addEventListener('click', () => {
    toggleStep(step.id);
    if (scene && typeof scene.setSelected === 'function') {
      scene.setSelected(step.refId || step.id);
    }
    state.selectedInfo = formatStepSelection(step);
    renderUI();
  });

  li.appendChild(btn);
  stepsList.appendChild(li);
  checklistButtons.set(step.id, { btn, check });
}

function getNextUnconnectedStep() {
  for (const s of steps) {
    if (!state.connectedIds.has(s.id)) return s;
  }
  return null;
}

function formatStepSelection(step) {
  const idx = steps.indexOf(step) + 1;
  return {
    refId: step.refId || step.id,
    text: `Step ${idx} · ${step.shortLabel || step.id}`,
    color: step.color || null,
  };
}

function normalizeSelection(info) {
  if (!info) return null;
  if (typeof info === 'string') {
    const step = stepById.get(info) || stepByRefId.get(info);
    if (step) return formatStepSelection(step);
    const comp = componentById.get(info);
    if (comp) {
      const part = [comp.value, comp.partNumber].filter(Boolean).join(' ');
      return {
        refId: comp.id,
        text: part ? `${comp.label || comp.id} · ${part}` : (comp.label || comp.id),
        color: null,
      };
    }
    return { refId: info, text: info, color: null };
  }

  const refId = info.refId || info.id || null;
  const step = (info.stepId && stepById.get(info.stepId))
    || (refId && (stepById.get(refId) || stepByRefId.get(refId)));
  if (step) {
    return {
      refId: step.refId || step.id,
      text: info.shortLabel || info.label || step.shortLabel || step.id,
      color: info.color || step.color || null,
    };
  }
  const comp = refId ? componentById.get(refId) : null;
  if (comp) {
    const extra = comp.value || comp.partNumber || '';
    const base = info.label || comp.label || comp.id;
    return {
      refId: comp.id,
      text: extra && !base.includes(extra) ? `${base} · ${extra}` : base,
      color: info.color || null,
    };
  }
  const text = info.shortLabel || info.label || refId || '';
  return text ? { refId, text, color: info.color || null } : null;
}

// Initialize 3D scene
const scene = createScene(sceneContainer, CIRCUIT_SPEC, {
  onSelect(info) {
    state.selectedInfo = normalizeSelection(info);
    if (scene && typeof scene.setSelected === 'function') {
      scene.setSelected(state.selectedInfo ? state.selectedInfo.refId : null);
    }
    renderUI();
  },
});

function setConnectedCount(count) {
  const clamped = Math.max(0, Math.min(totalSteps, Math.round(count)));
  state.connectedIds = new Set();
  for (let i = 0; i < clamped; i++) {
    state.connectedIds.add(steps[i].id);
  }
  state.selectedInfo = null;
  if (scene && typeof scene.setSelected === 'function') {
    scene.setSelected(null);
  }
  syncAndRender();
}

function toggleStep(stepId) {
  if (state.connectedIds.has(stepId)) {
    state.connectedIds.delete(stepId);
  } else {
    state.connectedIds.add(stepId);
  }
  syncAndRender();
}

function stepForward() {
  const next = getNextUnconnectedStep();
  if (!next) return;
  state.connectedIds.add(next.id);
  state.selectedInfo = null;
  if (scene && typeof scene.setSelected === 'function') {
    scene.setSelected(next.refId || next.id);
  }
  syncAndRender();
}

function stepBackward() {
  for (let i = steps.length - 1; i >= 0; i--) {
    if (state.connectedIds.has(steps[i].id)) {
      state.connectedIds.delete(steps[i].id);
      state.selectedInfo = null;
      if (scene && typeof scene.setSelected === 'function') {
        scene.setSelected(steps[i].refId || steps[i].id);
      }
      syncAndRender();
      return;
    }
  }
}

function setPower(on) {
  state.powerOn = Boolean(on);
  syncAndRender();
}

function setView(preset) {
  state.viewPreset = preset;
  btnView3d.classList.toggle('is-active', preset === '3d');
  btnView3d.setAttribute('aria-pressed', String(preset === '3d'));
  btnViewTop.classList.toggle('is-active', preset === 'top');
  btnViewTop.setAttribute('aria-pressed', String(preset === 'top'));
  if (scene && typeof scene.setView === 'function') {
    scene.setView(preset);
  }
}

function setDrawerOpen(open) {
  state.drawerOpen = Boolean(open);
  stepsDrawer.hidden = !state.drawerOpen;
  btnStepsToggle.classList.toggle('is-open', state.drawerOpen);
  btnStepsToggle.setAttribute('aria-expanded', String(state.drawerOpen));
}

function drawScope(sim) {
  if (!scopeCanvas) return;
  const ctx = scopeCanvas.getContext('2d');
  if (!ctx) return;

  const w = scopeCanvas.width;
  const h = scopeCanvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle horizontal midline & quarter ticks
  const midY = h * 0.52;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(w, midY);
  ctx.stroke();

  const samples = sim && Array.isArray(sim.waveform) ? sim.waveform : [];
  const active = Boolean(state.powerOn && sim && sim.isComplete && samples.length > 1);

  if (!active) {
    ctx.strokeStyle = state.powerOn ? 'rgba(217, 119, 6, 0.65)' : 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, midY);
    ctx.lineTo(w - 4, midY);
    ctx.stroke();
    scopeMeta.textContent = state.powerOn ? 'OPEN' : 'OFF';
    return;
  }

  let maxAbs = 18;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > maxAbs) maxAbs = abs;
  }
  const amp = (h * 0.42) / maxAbs;

  // Soft gradient fill under curve
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(22, 163, 74, 0.22)');
  grad.addColorStop(0.52, 'rgba(22, 163, 74, 0.03)');
  grad.addColorStop(1, 'rgba(37, 99, 235, 0.14)');

  ctx.beginPath();
  for (let i = 0; i < samples.length; i++) {
    const x = 4 + ((w - 8) * i) / (samples.length - 1);
    const y = midY - samples[i] * amp;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  // Fill back to zero line
  ctx.lineTo(w - 4, midY);
  ctx.lineTo(4, midY);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  const angle = Number.isFinite(sim.firingAngleDeg) ? Math.round(sim.firingAngleDeg) : null;
  scopeMeta.textContent = angle !== null ? `${angle}°` : 'ON';
}

function renderUI() {
  const sim = state.lastSim || computeCircuitState(state.connectedIds, state.rv1Ratio, state.powerOn);
  const wired = sim.wiredCount ?? state.connectedIds.size;
  const total = sim.totalSteps ?? totalSteps;
  const isComplete = Boolean(sim.isComplete);
  const nextStep = getNextUnconnectedStep();

  // Status pill
  statusPill.className = 'status-badge';
  if (isComplete && state.powerOn) {
    statusPill.classList.add('status-running');
    statusText.textContent = 'Running';
  } else if (!isComplete && state.powerOn) {
    statusPill.classList.add('status-incomplete');
    statusText.textContent = `Wired ${wired}/${total}`;
  } else if (isComplete) {
    statusPill.classList.add('status-ready');
    statusText.textContent = 'Ready';
  } else {
    statusPill.classList.add('status-wiring');
    statusText.textContent = `Wired ${wired}/${total}`;
  }

  // Step controls
  stepSlider.value = String(wired);
  stepCount.textContent = `${wired}/${total}`;
  drawerCount.textContent = `${wired}/${total}`;
  btnPrev.disabled = wired === 0;
  btnReset.disabled = wired === 0;
  btnNext.disabled = wired === total;
  btnAll.disabled = wired === total;

  // Power button
  btnPower.setAttribute('aria-pressed', String(state.powerOn));
  btnPower.classList.toggle('is-on-complete', state.powerOn && isComplete);
  btnPower.classList.toggle('is-on-incomplete', state.powerOn && !isComplete);

  // RV1 readout
  rv1Value.textContent = `${Math.round(state.rv1Ratio * 100)}%`;

  // Hint micro-tooltip
  let text = '';
  let swatchColor = null;
  if (state.selectedInfo) {
    text = state.selectedInfo.text;
    swatchColor = state.selectedInfo.color;
  } else if (nextStep) {
    const idx = steps.indexOf(nextStep) + 1;
    text = `Step ${idx} · ${nextStep.shortLabel || nextStep.id}`;
    swatchColor = nextStep.color || null;
  } else if (state.powerOn && isComplete) {
    const deg = Number.isFinite(sim.firingAngleDeg) ? `${Math.round(sim.firingAngleDeg)}°` : '--';
    const vAvg = Number.isFinite(sim.avgVoltageV) ? `${sim.avgVoltageV.toFixed(1)}V` : '--';
    const duty = Number.isFinite(sim.motorDuty) ? `${Math.round(sim.motorDuty * 100)}%` : '--';
    text = `Live · α ${deg} · ${vAvg} avg · ${duty} duty`;
    swatchColor = '#16a34a';
  } else {
    text = `All ${total} steps connected · Press Power`;
    swatchColor = '#2563eb';
  }

  hintText.textContent = text;
  if (swatchColor) {
    hintSwatch.hidden = false;
    hintSwatch.style.backgroundColor = swatchColor;
  } else {
    hintSwatch.hidden = true;
  }

  // Checklist sync
  const nextId = nextStep ? nextStep.id : null;
  const selectedRef = state.selectedInfo ? state.selectedInfo.refId : null;
  for (const step of steps) {
    const entry = checklistButtons.get(step.id);
    if (!entry) continue;
    const isConn = state.connectedIds.has(step.id);
    entry.btn.classList.toggle('is-connected', isConn);
    entry.btn.classList.toggle('is-next', step.id === nextId);
    entry.btn.classList.toggle('is-selected', Boolean(selectedRef && (step.refId === selectedRef || step.id === selectedRef)));
    entry.check.textContent = isConn ? '✓' : '';
  }

  drawScope(sim);
}

function syncAndRender() {
  const sim = computeCircuitState(state.connectedIds, state.rv1Ratio, state.powerOn);
  state.lastSim = sim;

  const nextStep = getNextUnconnectedStep();
  if (scene && typeof scene.setConnected === 'function') {
    scene.setConnected(state.connectedIds, nextStep ? nextStep.id : null);
  }
  if (scene && typeof scene.setSimulation === 'function') {
    scene.setSimulation({
      powerOn: state.powerOn,
      activeNets: sim.activeNets,
      motorRpmRatio: sim.rpmRatio,
      potRatio: state.rv1Ratio,
      isComplete: sim.isComplete,
    });
  }

  renderUI();
}

// Event listeners
btnReset.addEventListener('click', () => setConnectedCount(0));
btnAll.addEventListener('click', () => setConnectedCount(totalSteps));
btnPrev.addEventListener('click', stepBackward);
btnNext.addEventListener('click', stepForward);

stepSlider.addEventListener('input', (e) => {
  setConnectedCount(Number(e.target.value));
});

btnPower.addEventListener('click', () => setPower(!state.powerOn));

rv1Slider.addEventListener('input', (e) => {
  state.rv1Ratio = Math.max(0, Math.min(1, Number(e.target.value) / 100));
  syncAndRender();
});

btnView3d.addEventListener('click', () => setView('3d'));
btnViewTop.addEventListener('click', () => setView('top'));
btnStepsToggle.addEventListener('click', () => setDrawerOpen(!state.drawerOpen));

// Close drawer when clicking Escape
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.drawerOpen) {
    setDrawerOpen(false);
    return;
  }

  const tag = e.target && e.target.tagName;
  const isRange = tag === 'INPUT' && e.target.type === 'range';
  if (tag === 'TEXTAREA' || (tag === 'INPUT' && !isRange)) return;

  if (e.code === 'Space' && tag !== 'BUTTON') {
    e.preventDefault();
    setPower(!state.powerOn);
  } else if (!isRange && e.key === 'ArrowRight') {
    e.preventDefault();
    stepForward();
  } else if (!isRange && e.key === 'ArrowLeft') {
    e.preventDefault();
    stepBackward();
  }
});

// Cleanup
window.addEventListener('beforeunload', () => {
  if (scene && typeof scene.dispose === 'function') {
    scene.dispose();
  }
});

// Initial sync
if (scene && typeof scene.setView === 'function') {
  scene.setView('3d', true);
}
syncAndRender();
