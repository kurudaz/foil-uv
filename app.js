import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const PALETTE = [
  "#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#a78bfa",
  "#f97316", "#22d3ee", "#84cc16", "#e879f9", "#60a5fa",
  "#2dd4bf", "#facc15", "#f43f5e", "#818cf8", "#4ade80",
];

const I18N = {
  zh: {
    privacy: "100% 瀏覽器本地運算 · 模型不會上傳伺服器",
    subtitle: "把沒有 UV 或 UV 破碎的 3D 模型（GLB / OBJ / STL）拖進來，自動切出乾淨大塊的 UV 圖集並打包，一鍵下載可用檔案。",
    dropTitle: "拖放 3D 檔案到這裡（支援 .glb / .gltf / .obj / .stl）",
    dropHint: "或點右側按鈕選取本機檔案／載入內建示範模型",
    chooseFile: "選擇 3D 檔案",
    sampleSpot: "示範：Spot 小牛",
    sampleSuzanne: "示範：猴頭",
    sampleTorus: "示範：環面",
    bigFast: "用快速模式展開 (推薦)",
    bigFull: "仍以完整模式展開",
    modeIslands: "一島一色＋棋盤格",
    modeChecker: "純 UV 棋盤格",
    modeClay: "素模",
    showSeams: "顯示紅線接縫",
    resetCam: "重設視角",
    pane3d: "3D 模型預覽（WebGL）",
    pane3dHint: "拖曳旋轉 · 滾輪縮放 · 紅線 = UV 接縫",
    paneUv: "2D UV 圖集展開結果（0..1 空間）",
    paneUvHint: "同色區塊 = 同一張 UV 島嶼",
    working: "正在背景展開 UV…",
    stTime: "運算耗時",
    stCharts: "UV 島嶼數",
    stCov: "圖集空間利用率",
    stFaces: "三角面數",
    stFlips: "翻轉檢查（目標 0）",
    advTitle: "進階參數調整（選填，一般使用者可直接用預設值）",
    lblRes: "目標貼圖解析度",
    lblMargin: "島嶼間距 (px)",
    lblSd: "拉伸上限 (sdLimit)",
    lblFast: "快速模式 (fast)",
    btnRerun: "套用參數重新展開",
    dlGlb: "下載 .glb（含新 UV）",
    dlColoredGlb: "下載一島一色預覽 .glb",
    dlObj: "下載 .obj",
    dlPng: "下載 UV 佈局圖 .png",
    footerNote: "純靜態網頁 · 支援 GitHub Pages / Vercel 一鍵部署",
  },
  en: {
    privacy: "100% Local in Browser · Models Never Leave Your Device",
    subtitle: "Drop any 3D mesh (GLB / OBJ / STL) with missing or broken UVs to unwrap clean, tightly packed islands and download immediately.",
    dropTitle: "Drop a 3D file here (.glb / .gltf / .obj / .stl)",
    dropHint: "Or pick a file / try a built-in CC0 sample mesh",
    chooseFile: "Choose 3D File",
    sampleSpot: "Sample: Spot Cow",
    sampleSuzanne: "Sample: Suzanne",
    sampleTorus: "Sample: Torus",
    bigFast: "Unwrap in Fast Mode (Recommended)",
    bigFull: "Unwrap in Full Quality",
    modeIslands: "Per-Island Color + Checker",
    modeChecker: "UV Checker",
    modeClay: "Clay",
    showSeams: "Show Red Seams",
    resetCam: "Reset Camera",
    pane3d: "3D Preview (WebGL)",
    pane3dHint: "Drag to orbit · Scroll to zoom · Red = UV Seams",
    paneUv: "2D UV Atlas (0..1 space)",
    paneUvHint: "Each color = one connected UV island",
    working: "Unwrapping UVs in background…",
    stTime: "Runtime",
    stCharts: "UV Islands",
    stCov: "Atlas Coverage",
    stFaces: "Triangles",
    stFlips: "Flipped Check (0 ideal)",
    advTitle: "Advanced Options (Optional)",
    lblRes: "Target Texture Size",
    lblMargin: "Island Margin (px)",
    lblSd: "Stretch Limit (sdLimit)",
    lblFast: "Fast Preview Mode",
    btnRerun: "Re-unwrap with Settings",
    dlGlb: "Download .glb (with UVs)",
    dlColoredGlb: "Download Island-Colored .glb",
    dlObj: "Download .obj",
    dlPng: "Download UV Layout .png",
    footerNote: "Pure Static Site · Ready for GitHub Pages / Vercel",
  },
};

const el = (id) => document.getElementById(id);

const state = {
  lang: "zh",
  worker: null,
  workerReady: false,
  reqId: 0,
  viewMode: "islands",
  meshName: "spot.obj",
  rawPositions: null,
  rawFaces: null,
  result: null,
  islandTexCanvas: null,
  checkerTexCanvas: null,
  meshGroup: null,
  threeMesh: null,
  seamLines: null,
  materials: {},
};

// --- Three.js Scene Setup ---
const canvas3d = el("canvas3d");
const wrap3d = el("wrap3d");
const renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b101b);

const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 100);
camera.position.set(1.6, 1.1, 2.2);

const controls = new OrbitControls(camera, canvas3d);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.1));
const dir1 = new THREE.DirectionalLight(0xffffff, 1.4);
dir1.position.set(2.5, 4.0, 3.0);
scene.add(dir1);
const dir2 = new THREE.DirectionalLight(0x93c5fd, 0.7);
dir2.position.set(-3.0, -1.0, -2.5);
scene.add(dir2);

function resize3d() {
  const w = wrap3d.clientWidth || 600;
  const h = wrap3d.clientHeight || 430;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
resize3d();
animate();
window.addEventListener("resize", () => {
  resize3d();
  drawUvCanvas();
});

// --- Language Toggle ---
function applyLang(lang) {
  state.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    const key = node.dataset.i18n;
    if (I18N[lang]?.[key]) node.textContent = I18N[lang][key];
  });
}
el("langBtn").addEventListener("click", () => applyLang(state.lang === "zh" ? "en" : "zh"));

// --- Mesh Loaders (OBJ / GLB / STL / Torus) ---
function normalizeMesh(positions, faces) {
  const n = positions.length / 3;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5, cz = (minZ + maxZ) * 0.5;
  let maxR = 1e-6;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(positions[i * 3] - cx, positions[i * 3 + 1] - cy, positions[i * 3 + 2] - cz);
    if (d > maxR) maxR = d;
  }
  const out = new Float32Array(positions.length);
  for (let i = 0; i < n; i++) {
    out[i * 3] = (positions[i * 3] - cx) / maxR;
    out[i * 3 + 1] = (positions[i * 3 + 1] - cy) / maxR;
    out[i * 3 + 2] = (positions[i * 3 + 2] - cz) / maxR;
  }
  return { positions: out, faces };
}

function parseObjText(text) {
  const pos = [];
  const faces = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === "#") continue;
    if (line.startsWith("v ")) {
      const p = line.split(/\s+/);
      if (p.length >= 4) pos.push(parseFloat(p[1]), parseFloat(p[2]), parseFloat(p[3]));
    } else if (line.startsWith("f ")) {
      const p = line.split(/\s+/).slice(1);
      const vCount = pos.length / 3;
      const idx = [];
      for (const tok of p) {
        const v = parseInt(tok.split("/")[0], 10);
        if (Number.isFinite(v)) idx.push(v > 0 ? v - 1 : vCount + v);
      }
      for (let k = 1; k + 1 < idx.length; k++) faces.push(idx[0], idx[k], idx[k + 1]);
    }
  }
  if (!pos.length || !faces.length) throw new Error("OBJ has no valid vertices or faces");
  return normalizeMesh(new Float32Array(pos), new Uint32Array(faces));
}

function extractIndexedMesh(rootOrGeom) {
  const geoms = [];
  const collect = (g, mat) => {
    const clone = g.clone();
    if (mat) clone.applyMatrix4(mat);
    const nonIdx = clone.index ? clone.toNonIndexed() : clone;
    const posOnly = new THREE.BufferGeometry();
    posOnly.setAttribute("position", nonIdx.getAttribute("position"));
    geoms.push(posOnly);
  };
  if (rootOrGeom.isBufferGeometry) {
    collect(rootOrGeom, null);
  } else {
    rootOrGeom.updateMatrixWorld(true);
    rootOrGeom.traverse((obj) => {
      if (obj.isMesh && obj.geometry) collect(obj.geometry, obj.matrixWorld);
    });
  }
  if (!geoms.length) throw new Error("No triangle mesh found in file");
  const merged = geoms.length === 1 ? geoms[0] : mergeGeometries(geoms, false);
  const posAttr = merged.getAttribute("position");
  const positions = new Float32Array(posAttr.array);
  const triCount = Math.floor(posAttr.count / 3);
  const faces = new Uint32Array(triCount * 3);
  for (let i = 0; i < faces.length; i++) faces[i] = i;
  return normalizeMesh(positions, faces);
}

function makeTorus(majorSeg = 48, minorSeg = 24, R = 0.7, r = 0.28) {
  const pos = [];
  const faces = [];
  for (let i = 0; i < majorSeg; i++) {
    const u = (i / majorSeg) * Math.PI * 2;
    const cu = Math.cos(u), su = Math.sin(u);
    for (let j = 0; j < minorSeg; j++) {
      const v = (j / minorSeg) * Math.PI * 2;
      const cv = Math.cos(v), sv = Math.sin(v);
      pos.push((R + r * cv) * cu, r * sv, (R + r * cv) * su);
    }
  }
  for (let i = 0; i < majorSeg; i++) {
    const ni = (i + 1) % majorSeg;
    for (let j = 0; j < minorSeg; j++) {
      const nj = (j + 1) % minorSeg;
      const a = i * minorSeg + j, b = ni * minorSeg + j, c = ni * minorSeg + nj, d = i * minorSeg + nj;
      faces.push(a, b, c, a, c, d);
    }
  }
  return normalizeMesh(new Float32Array(pos), new Uint32Array(faces));
}

// --- Texture Generators (1024px for interactive 3D preview) ---
function buildCheckerCanvas(size = 1024, cells = 32) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d");
  const step = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = ((x + y) & 1) === 0 ? "#e2e8f0" : "#475569";
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  return cv;
}

function buildIslandAtlasCanvas(rawUvs, rawFaceUvs, chartIds, size = 1024, withChecker = true) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#1c222e";
  ctx.fillRect(0, 0, size, size);

  const faceCount = rawFaceUvs.length / 3;
  // Pass 1: stroke slightly wide to act as edge padding (dilation) against bilinear bleed
  for (let t = 0; t < faceCount; t++) {
    const i0 = rawFaceUvs[t * 3] * 2;
    const i1 = rawFaceUvs[t * 3 + 1] * 2;
    const i2 = rawFaceUvs[t * 3 + 2] * 2;
    const x0 = rawUvs[i0] * size, y0 = (1 - rawUvs[i0 + 1]) * size;
    const x1 = rawUvs[i1] * size, y1 = (1 - rawUvs[i1 + 1]) * size;
    const x2 = rawUvs[i2] * size, y2 = (1 - rawUvs[i2 + 1]) * size;
    const col = PALETTE[chartIds[t] % PALETTE.length];
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }

  if (withChecker) {
    const cells = 32;
    const step = size / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        ctx.fillStyle = ((x + y) & 1) === 0 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.14)";
        ctx.fillRect(x * step, y * step, step, step);
      }
    }
  }
  return cv;
}

// --- 2D UV Canvas Drawing ---
function drawUvCanvas() {
  const cv = el("canvasUv");
  const rect = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.max(1, Math.floor(rect.width * dpr));
  cv.height = Math.max(1, Math.floor(rect.height * dpr));
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const w = rect.width, h = rect.height;
  ctx.fillStyle = "#0a0e16";
  ctx.fillRect(0, 0, w, h);

  const pad = 18;
  const size = Math.max(10, Math.min(w, h) - pad * 2);
  const ox = (w - size) * 0.5, oy = (h - size) * 0.5;

  ctx.fillStyle = "#111827";
  ctx.fillRect(ox, oy, size, size);
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i++) {
    const p = (i / 8) * size;
    ctx.beginPath();
    ctx.moveTo(ox + p, oy); ctx.lineTo(ox + p, oy + size);
    ctx.moveTo(ox, oy + p); ctx.lineTo(ox + size, oy + p);
    ctx.stroke();
  }
  ctx.strokeStyle = "#38bdf8";
  ctx.strokeRect(ox, oy, size, size);

  const r = state.result;
  if (!r) return;
  const { rawUvs, rawFaceUvs, chartIds } = r;
  const faceCount = rawFaceUvs.length / 3;
  for (let t = 0; t < faceCount; t++) {
    const i0 = rawFaceUvs[t * 3] * 2;
    const i1 = rawFaceUvs[t * 3 + 1] * 2;
    const i2 = rawFaceUvs[t * 3 + 2] * 2;
    const x0 = ox + rawUvs[i0] * size, y0 = oy + (1 - rawUvs[i0 + 1]) * size;
    const x1 = ox + rawUvs[i1] * size, y1 = oy + (1 - rawUvs[i1 + 1]) * size;
    const x2 = ox + rawUvs[i2] * size, y2 = oy + (1 - rawUvs[i2 + 1]) * size;
    ctx.fillStyle = PALETTE[chartIds[t] % PALETTE.length] + "cc";
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath();
    ctx.fill();
    if (faceCount < 6000) {
      ctx.strokeStyle = "rgba(10,14,22,0.28)";
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
  }
}

// --- Update Three.js Mesh ---
function updateThreePreview(res) {
  if (state.meshGroup) {
    scene.remove(state.meshGroup);
    state.meshGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
  }
  Object.values(state.materials).forEach((m) => {
    if (m.map) m.map.dispose();
    m.dispose();
  });

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(res.splitPositions, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(res.splitUvs, 2));
  geom.setIndex(new THREE.BufferAttribute(res.splitIndices, 1));
  geom.computeVertexNormals();

  state.islandTexCanvas = buildIslandAtlasCanvas(res.rawUvs, res.rawFaceUvs, res.chartIds, 1024, true);
  state.checkerTexCanvas = buildCheckerCanvas(1024, 32);

  const islandTex = new THREE.CanvasTexture(state.islandTexCanvas);
  islandTex.colorSpace = THREE.SRGBColorSpace;
  const checkerTex = new THREE.CanvasTexture(state.checkerTexCanvas);
  checkerTex.colorSpace = THREE.SRGBColorSpace;

  state.materials = {
    islands: new THREE.MeshStandardMaterial({ map: islandTex, roughness: 0.62, metalness: 0.05 }),
    checker: new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.58, metalness: 0.05 }),
    clay: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55, metalness: 0.05 }),
  };

  const mesh = new THREE.Mesh(geom, state.materials[state.viewMode]);
  const seamGeom = new THREE.BufferGeometry();
  seamGeom.setAttribute("position", new THREE.BufferAttribute(res.seamPositions, 3));
  const seamMat = new THREE.LineBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.92 });
  const seamLines = new THREE.LineSegments(seamGeom, seamMat);
  seamLines.scale.setScalar(1.0015);
  seamLines.visible = el("seamToggle").checked;

  const grp = new THREE.Group();
  grp.add(mesh, seamLines);
  scene.add(grp);
  state.meshGroup = grp;
  state.threeMesh = mesh;
  state.seamLines = seamLines;
}

// --- Run Unwrap in Web Worker ---
function dispatchUnwrap(forceFast = null) {
  if (!state.workerReady || !state.rawPositions || !state.rawFaces) return;
  el("bigMeshBanner").classList.remove("show");
  const fast = forceFast !== null ? forceFast : el("fastChk").checked;
  if (forceFast !== null) el("fastChk").checked = forceFast;

  const id = ++state.reqId;
  el("loadingOverlay").classList.add("show");
  el("statusMsg").textContent = `${state.meshName} — running WASM in worker…`;

  const posCopy = new Float32Array(state.rawPositions);
  const faceCopy = new Uint32Array(state.rawFaces);
  state.worker.postMessage(
    {
      type: "unwrap",
      id,
      positions: posCopy,
      faces: faceCopy,
      marginPx: parseInt(el("marginRange").value, 10),
      resolution: parseInt(el("resSelect").value, 10),
      sdLimit: parseFloat(el("sdRange").value),
      fast,
    },
    [posCopy.buffer, faceCopy.buffer],
  );
}

function setMeshAndMaybeUnwrap(name, geom) {
  state.meshName = name;
  state.rawPositions = geom.positions;
  state.rawFaces = geom.faces;
  const faceCount = geom.faces.length / 3;
  if (faceCount > 50000) {
    el("bigMeshText").textContent = `${name} (${faceCount.toLocaleString()} tris) is large for single-thread browser WASM.`;
    el("bigMeshBanner").classList.add("show");
    el("statusMsg").textContent = `${name}: ${faceCount.toLocaleString()} tris loaded — select mode above`;
  } else {
    dispatchUnwrap();
  }
}

async function handleFile(file) {
  if (!file) return;
  const ext = file.name.split(".").pop().toLowerCase();
  el("statusMsg").textContent = `Loading ${file.name}…`;
  try {
    if (ext === "obj") {
      const text = await file.text();
      setMeshAndMaybeUnwrap(file.name, parseObjText(text));
    } else if (ext === "glb" || ext === "gltf") {
      const buf = await file.arrayBuffer();
      const gltf = await new GLTFLoader().parseAsync(buf, "");
      setMeshAndMaybeUnwrap(file.name, extractIndexedMesh(gltf.scene));
    } else if (ext === "stl") {
      const buf = await file.arrayBuffer();
      const geom = new STLLoader().parse(buf);
      setMeshAndMaybeUnwrap(file.name, extractIndexedMesh(geom));
    } else {
      throw new Error(`Unsupported file extension: .${ext}`);
    }
  } catch (err) {
    el("statusMsg").textContent = `Load error: ${err.message}`;
  }
}

async function loadSample(name) {
  document.querySelectorAll("[data-sample]").forEach((b) => {
    b.classList.toggle("active", b.dataset.sample === name);
  });
  if (name === "torus") {
    setMeshAndMaybeUnwrap("torus.obj", makeTorus());
    return;
  }
  const resp = await fetch(`./samples/${name}.obj`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  setMeshAndMaybeUnwrap(`${name}.obj`, parseObjText(await resp.text()));
}

// --- Downloads ---
function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportGlb(colored) {
  if (!state.result) return;
  const r = state.result;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(r.splitPositions, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(r.splitUvs, 2));
  geom.setIndex(new THREE.BufferAttribute(r.splitIndices, 1));
  geom.computeVertexNormals();

  let mat;
  if (colored) {
    const texCanvas = buildIslandAtlasCanvas(r.rawUvs, r.rawFaceUvs, r.chartIds, 2048, true);
    const tex = new THREE.CanvasTexture(texCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.0 });
  } else {
    mat = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.65, metalness: 0.0 });
  }

  const mesh = new THREE.Mesh(geom, mat);
  const stem = state.meshName.replace(/\.[^.]+$/, "");
  new GLTFExporter().parse(
    mesh,
    (buf) => {
      triggerDownload(new Blob([buf], { type: "model/gltf-binary" }), `${stem}_${colored ? "foil_islands" : "foil_uv"}.glb`);
      geom.dispose();
      if (mat.map) mat.map.dispose();
      mat.dispose();
    },
    (err) => {
      el("statusMsg").textContent = `GLB export failed: ${err}`;
    },
    { binary: true },
  );
}

el("dlGlbBtn").addEventListener("click", () => exportGlb(false));
el("dlColoredGlbBtn").addEventListener("click", () => exportGlb(true));

el("dlObjBtn").addEventListener("click", () => {
  if (!state.result || !state.rawPositions || !state.rawFaces) return;
  const pos = state.rawPositions, faces = state.rawFaces;
  const { rawUvs, rawFaceUvs } = state.result;
  const lines = ["# Unwrapped by foil WASM"];
  for (let i = 0; i < pos.length; i += 3) {
    lines.push(`v ${pos[i].toFixed(6)} ${pos[i + 1].toFixed(6)} ${pos[i + 2].toFixed(6)}`);
  }
  for (let i = 0; i < rawUvs.length; i += 2) {
    lines.push(`vt ${rawUvs[i].toFixed(6)} ${rawUvs[i + 1].toFixed(6)}`);
  }
  for (let t = 0; t < faces.length; t += 3) {
    lines.push(
      `f ${faces[t] + 1}/${rawFaceUvs[t] + 1} ${faces[t + 1] + 1}/${rawFaceUvs[t + 1] + 1} ${faces[t + 2] + 1}/${rawFaceUvs[t + 2] + 1}`,
    );
  }
  const stem = state.meshName.replace(/\.[^.]+$/, "");
  triggerDownload(new Blob([lines.join("\n") + "\n"], { type: "text/plain" }), `${stem}_foil_uv.obj`);
});

el("dlPngBtn").addEventListener("click", () => {
  if (!state.result) return;
  const r = state.result;
  const cv = buildIslandAtlasCanvas(r.rawUvs, r.rawFaceUvs, r.chartIds, 2048, false);
  const ctx = cv.getContext("2d");
  const fCount = r.rawFaceUvs.length / 3;
  ctx.strokeStyle = "rgba(11,15,23,0.45)";
  ctx.lineWidth = 1;
  for (let t = 0; t < fCount; t++) {
    const i0 = r.rawFaceUvs[t * 3] * 2, i1 = r.rawFaceUvs[t * 3 + 1] * 2, i2 = r.rawFaceUvs[t * 3 + 2] * 2;
    ctx.beginPath();
    ctx.moveTo(r.rawUvs[i0] * 2048, (1 - r.rawUvs[i0 + 1]) * 2048);
    ctx.lineTo(r.rawUvs[i1] * 2048, (1 - r.rawUvs[i1 + 1]) * 2048);
    ctx.lineTo(r.rawUvs[i2] * 2048, (1 - r.rawUvs[i2 + 1]) * 2048);
    ctx.closePath();
    ctx.stroke();
  }
  const stem = state.meshName.replace(/\.[^.]+$/, "");
  cv.toBlob((blob) => {
    if (blob) triggerDownload(blob, `${stem}_uv_layout_2k.png`);
  }, "image/png");
});

// --- UI Events ---
document.querySelectorAll("[data-sample]").forEach((btn) => {
  btn.addEventListener("click", () => loadSample(btn.dataset.sample));
});
document.querySelectorAll("#viewModes button").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.viewMode = btn.dataset.mode;
    document.querySelectorAll("#viewModes button").forEach((b) => b.classList.toggle("active", b === btn));
    if (state.threeMesh && state.materials[state.viewMode]) {
      state.threeMesh.material = state.materials[state.viewMode];
    }
  });
});
el("seamToggle").addEventListener("change", (e) => {
  if (state.seamLines) state.seamLines.visible = e.target.checked;
});
el("resetCamBtn").addEventListener("click", () => {
  camera.position.set(1.6, 1.1, 2.2);
  controls.target.set(0, 0, 0);
  controls.update();
});
el("marginRange").addEventListener("input", (e) => { el("marginLbl").textContent = `${e.target.value} px`; });
el("resSelect").addEventListener("change", (e) => { el("resLbl").textContent = e.target.value; });
el("sdRange").addEventListener("input", (e) => { el("sdLbl").textContent = parseFloat(e.target.value).toFixed(1); });
el("rerunBtn").addEventListener("click", () => dispatchUnwrap());
el("runFastBigBtn").addEventListener("click", () => dispatchUnwrap(true));
el("runFullBigBtn").addEventListener("click", () => dispatchUnwrap(false));
el("fileInput").addEventListener("change", (e) => handleFile(e.target.files?.[0]));

const dz = el("dropZone");
dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
dz.addEventListener("drop", (e) => {
  e.preventDefault();
  dz.classList.remove("dragover");
  handleFile(e.dataTransfer?.files?.[0]);
});

// --- Boot Worker ---
state.worker = new Worker("./worker.js", { type: "module" });
state.worker.onmessage = (ev) => {
  const m = ev.data;
  if (m.type === "ready") {
    state.workerReady = true;
    loadSample("spot");
  } else if (m.type === "init_error") {
    el("statusMsg").textContent = `WASM init error: ${m.error}`;
  } else if (m.type === "result") {
    if (m.id !== state.reqId) return;
    state.result = m;
    el("loadingOverlay").classList.remove("show");
    el("valTime").textContent = `${m.timeMs.toFixed(0)} ms`;
    el("valCharts").textContent = `${m.chartCount}`;
    el("valCov").textContent = `${m.coverage.toFixed(1)}%`;
    el("valFaces").textContent = m.faceCount.toLocaleString();
    el("valFlips").textContent = `${m.flippedTris}`;
    el("statusMsg").textContent = `${state.meshName} — ${m.chartCount} islands, ${m.coverage.toFixed(1)}% packed, ${m.timeMs.toFixed(0)} ms`;
    ["dlGlbBtn", "dlColoredGlbBtn", "dlObjBtn", "dlPngBtn"].forEach((id) => { el(id).disabled = false; });
    updateThreePreview(m);
    drawUvCanvas();
  } else if (m.type === "error") {
    el("loadingOverlay").classList.remove("show");
    el("statusMsg").textContent = `Unwrap error: ${m.error}`;
  }
};
