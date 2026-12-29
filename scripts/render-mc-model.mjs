import fs from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';

const DEG = Math.PI / 180;

const DEFAULT_GUI_DISPLAY = {
  rotation: [30, 225, 0],
  translation: [0, 0, 0],
  scale: [0.625, 0.625, 0.625],
};

// --- Vector & Rotation Math ---

function rotX([x, y, z], deg) {
  if (!deg) return [x, y, z];
  const r = deg * DEG, c = Math.cos(r), s = Math.sin(r);
  return [x, y * c - z * s, y * s + z * c];
}

function rotY([x, y, z], deg) {
  if (!deg) return [x, y, z];
  const r = deg * DEG, c = Math.cos(r), s = Math.sin(r);
  return [x * c + z * s, y, -x * s + z * c];
}

function rotZ([x, y, z], deg) {
  if (!deg) return [x, y, z];
  const r = deg * DEG, c = Math.cos(r), s = Math.sin(r);
  return [x * c - y * s, x * s + y * c, z];
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function applyElementRotation(v, rot) {
  if (!rot) return v;
  const origin = rot.origin ?? [8, 8, 8];
  let p = [v[0] - origin[0], v[1] - origin[1], v[2] - origin[2]];

  // Standard single-axis rotation: { angle, axis, origin, rescale }
  if (typeof rot.angle === 'number' && rot.axis) {
    if (rot.angle !== 0) {
      if (rot.rescale) {
        const s = 1 / Math.cos(Math.abs(rot.angle) * DEG);
        if (rot.axis === 'x') { p[1] *= s; p[2] *= s; }
        else if (rot.axis === 'y') { p[0] *= s; p[2] *= s; }
        else if (rot.axis === 'z') { p[0] *= s; p[1] *= s; }
      }
      if (rot.axis === 'x') p = rotX(p, rot.angle);
      else if (rot.axis === 'y') p = rotY(p, rot.angle);
      else if (rot.axis === 'z') p = rotZ(p, rot.angle);
    }
  } else {
    // 25w46a+ 3-axis element rotation: { x, y, z, origin, rescale }
    const rx = rot.x ?? 0, ry = rot.y ?? 0, rz = rot.z ?? 0;
    p = rotX(rotY(rotZ(p, rz), ry), rx);
  }

  return [p[0] + origin[0], p[1] + origin[1], p[2] + origin[2]];
}

// Matches Minecraft's ItemTransform.apply: T * Rx * Ry * Rz * S
function applyGuiTransform(v, gui) {
  const [sx, sy, sz] = gui.scale ?? [1, 1, 1];
  const [rx, ry, rz] = gui.rotation ?? [0, 0, 0];
  const [tx, ty, tz] = gui.translation ?? [0, 0, 0];

  let p = [(v[0] - 8) * sx, (v[1] - 8) * sy, (v[2] - 8) * sz];
  p = rotZ(p, rz);
  p = rotY(p, ry);
  p = rotX(p, rx);
  return [p[0] + tx, p[1] + ty, p[2] + tz];
}

// --- Face Geometry & UVs ---

// Returns [TL, TR, BR, BL] viewed from outside the face (outward normal = (BL - TL) × (TR - TL))
function getFaceVertices(faceName, from, to) {
  const [x1, y1, z1] = from;
  const [x2, y2, z2] = to;
  switch (faceName) {
    case 'north': return [[x2, y2, z1], [x1, y2, z1], [x1, y1, z1], [x2, y1, z1]];
    case 'south': return [[x1, y2, z2], [x2, y2, z2], [x2, y1, z2], [x1, y1, z2]];
    case 'east':  return [[x2, y2, z2], [x2, y2, z1], [x2, y1, z1], [x2, y1, z2]];
    case 'west':  return [[x1, y2, z1], [x1, y2, z2], [x1, y1, z2], [x1, y1, z1]];
    case 'up':    return [[x1, y2, z1], [x2, y2, z1], [x2, y2, z2], [x1, y2, z2]];
    case 'down':  return [[x1, y1, z2], [x2, y1, z2], [x2, y1, z1], [x1, y1, z1]];
    default: return null;
  }
}

function getDefaultUv(faceName, from, to) {
  const [x1, y1, z1] = from;
  const [x2, y2, z2] = to;
  switch (faceName) {
    case 'north': return [16 - x2, 16 - y2, 16 - x1, 16 - y1];
    case 'south': return [x1, 16 - y2, x2, 16 - y1];
    case 'east':  return [16 - z2, 16 - y2, 16 - z1, 16 - y1];
    case 'west':  return [z1, 16 - y2, z2, 16 - y1];
    case 'up':    return [x1, z1, x2, z2];
    case 'down':  return [x1, 16 - z2, x2, 16 - z1];
    default: return [0, 0, 16, 16];
  }
}

function getFaceUvs(face, faceName, from, to) {
  const [u1, v1, u2, v2] = face.uv ?? getDefaultUv(faceName, from, to);
  const corners = [
    [u1 / 16, v1 / 16],
    [u2 / 16, v1 / 16],
    [u2 / 16, v2 / 16],
    [u1 / 16, v2 / 16],
  ];
  const steps = (Math.round((face.rotation ?? 0) / 90) % 4 + 4) % 4;
  return [
    corners[(0 - steps + 4) % 4],
    corners[(1 - steps + 4) % 4],
    corners[(2 - steps + 4) % 4],
    corners[(3 - steps + 4) % 4],
  ];
}

// --- Shading (Minecraft GUI Lighting) ---

const LIGHT_0 = normalize([0.2, 1.0, 0.4]);
const LIGHT_1 = normalize([0.8, 0.0, 0.4]);

function computeShade(normal, guiLight, elementShade) {
  if (elementShade === false) return 1.0;
  if (guiLight === 'front') {
    return Math.min(1, 0.8 + 0.2 * Math.max(0, normal[2]));
  }
  const l0 = Math.max(0, dot(normal, LIGHT_0));
  const l1 = Math.max(0, dot(normal, LIGHT_1));
  const front = Math.max(0, normal[2]);
  return Math.min(1, 0.45 + 0.55 * (0.78 * l0 + 0.56 * l1 + 0.26 * front));
}

// --- Model & Texture Resolution ---

function parseResourceId(id, defaultNamespace = 'minecraft') {
  const clean = id.replace(/^#/, '');
  const idx = clean.indexOf(':');
  return idx >= 0
    ? { namespace: clean.slice(0, idx), path: clean.slice(idx + 1) }
    : { namespace: defaultNamespace, path: clean };
}

function resolveTextureRef(ref, textures) {
  let current = ref;
  const seen = new Set();
  while (typeof current === 'string' && current.startsWith('#')) {
    const key = current.slice(1);
    if (seen.has(key)) return null;
    seen.add(key);
    current = textures[key];
  }
  return typeof current === 'string' ? current : null;
}

/**
 * Walks parent model chains and merges textures, display, elements, and gui_light.
 * `loadModelJson(namespace, modelPath)` should return parsed JSON or null.
 */
export async function resolveModelChain(model, loadModelJson, defaultNamespace = 'minecraft') {
  const chain = [model];
  const seen = new Set();
  let current = model;

  while (current?.parent) {
    if (current.parent.startsWith('builtin/') || current.parent === 'minecraft:builtin/generated') {
      break;
    }
    const { namespace, path: relPath } = parseResourceId(current.parent, defaultNamespace);
    const key = `${namespace}:${relPath}`;
    if (seen.has(key)) break;
    seen.add(key);

    const parentJson = loadModelJson ? await loadModelJson(namespace, relPath) : null;
    if (!parentJson) break;
    chain.unshift(parentJson);
    current = parentJson;
  }

  const textures = {};
  const display = {};
  let elements = null;
  let guiLight = 'side';

  for (const m of chain) {
    if (m.textures) Object.assign(textures, m.textures);
    if (m.display) {
      for (const [slot, transform] of Object.entries(m.display)) {
        display[slot] = transform;
      }
    }
    if (Array.isArray(m.elements)) elements = m.elements;
    if (m.gui_light) guiLight = m.gui_light;
  }

  return {
    elements: elements ?? [],
    textures,
    display,
    gui_light: guiLight,
  };
}

/**
 * Helper to detect models that DimetricBlock can't render accurately
 * (rotated elements, custom display.gui angles, or rotated face UVs).
 */
const EPS = 1e-3;
const STD_GUI_ROT = [30, 225, 0];
const STD_GUI_TRANS = [0, 0, 0];
const STD_GUI_SCALE = [0.625, 0.625, 0.625];

function normAngle(deg) {
  return ((deg % 360) + 360) % 360;
}

function angleDiff(a, b) {
  const d = Math.abs(normAngle(a) - normAngle(b));
  return Math.min(d, 360 - d);
}

function isStandardGuiTransform(gui) {
  // Models with no display.gui block inherit standard dimetric rendering
  if (!gui) return true;

  // In Minecraft, once a model defines display.gui, omitted subfields default to
  // rotation [0,0,0], translation [0,0,0], scale [1,1,1] (NOT block/block values).
  const rot = gui.rotation ?? [0, 0, 0];
  const trans = gui.translation ?? [0, 0, 0];
  const scale = gui.scale ?? [1, 1, 1];

  const stdRot =
    angleDiff(rot[0], STD_GUI_ROT[0]) < EPS &&
    angleDiff(rot[1], STD_GUI_ROT[1]) < EPS &&
    angleDiff(rot[2], STD_GUI_ROT[2]) < EPS;

  const stdTrans =
    Math.abs(trans[0] - STD_GUI_TRANS[0]) < EPS &&
    Math.abs(trans[1] - STD_GUI_TRANS[1]) < EPS &&
    Math.abs(trans[2] - STD_GUI_TRANS[2]) < EPS;

  const stdScale =
    Math.abs(scale[0] - STD_GUI_SCALE[0]) < EPS &&
    Math.abs(scale[1] - STD_GUI_SCALE[1]) < EPS &&
    Math.abs(scale[2] - STD_GUI_SCALE[2]) < EPS;

  return stdRot && stdTrans && stdScale;
}

export function needsCustomRender(resolvedModel) {
  if (!resolvedModel?.elements?.length) return false;

  // 1. Non-standard GUI camera angle, offset, or scale
  if (!isStandardGuiTransform(resolvedModel.display?.gui)) {
    return true;
  }

  // 2. Any rotated element or rotated face UV (DimetricBlock is axis-aligned only)
  for (const el of resolvedModel.elements) {
    const r = el.rotation;
    if (
      r &&
      (Math.abs(r.angle ?? 0) > EPS ||
        Math.abs(r.x ?? 0) > EPS ||
        Math.abs(r.y ?? 0) > EPS ||
        Math.abs(r.z ?? 0) > EPS)
    ) {
      return true;
    }

    for (const face of Object.values(el.faces ?? {})) {
      if (face?.rotation && normAngle(face.rotation) > EPS) {
        return true;
      }
    }
  }

  return false;
}

// --- Software Z-Buffer Rasterizer ---

function edge(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function sampleTexture(tex, u, v) {
  const tx = Math.min(tex.width - 1, Math.max(0, Math.floor(u * tex.width)));
  const ty = Math.min(tex.frameHeight - 1, Math.max(0, Math.floor(v * tex.frameHeight)));
  const idx = (ty * tex.width + tx) * 4;
  return [
    tex.data[idx],
    tex.data[idx + 1],
    tex.data[idx + 2],
    tex.data[idx + 3],
  ];
}

function rasterizeTriangle(tri, width, height, colorBuf, depthBuf, pass) {
  const { pts, uvs, tex, shade } = tri;
  const [v0, v1, v2] = pts;
  const area = edge(v0, v1, v2);
  if (area <= 1e-6) return; // Back-facing or zero-area degenerate face

  const minX = Math.max(0, Math.floor(Math.min(v0[0], v1[0], v2[0])));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(v0[0], v1[0], v2[0])));
  const minY = Math.max(0, Math.floor(Math.min(v0[1], v1[1], v2[1])));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(v0[1], v1[1], v2[1])));

  const invArea = 1 / area;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const p = [px + 0.5, py + 0.5];
      const w0 = edge(v1, v2, p);
      const w1 = edge(v2, v0, p);
      const w2 = edge(v0, v1, p);
      if (w0 < -1e-5 || w1 < -1e-5 || w2 < -1e-5) continue;

      const b0 = w0 * invArea;
      const b1 = w1 * invArea;
      const b2 = w2 * invArea;

      const z = b0 * v0[2] + b1 * v1[2] + b2 * v2[2];
      const pIdx = py * width + px;
      if (z <= depthBuf[pIdx]) continue;

      const u = b0 * uvs[0][0] + b1 * uvs[1][0] + b2 * uvs[2][0];
      const v = b0 * uvs[0][1] + b1 * uvs[1][1] + b2 * uvs[2][1];
      const [tr, tg, tb, ta] = sampleTexture(tex, u, v);
      if (ta === 0) continue;

      const sr = Math.min(255, Math.round(tr * shade));
      const sg = Math.min(255, Math.round(tg * shade));
      const sb = Math.min(255, Math.round(tb * shade));
      const cIdx = pIdx * 4;

      if (pass === 'opaque') {
        if (ta < 250) continue;
        depthBuf[pIdx] = z;
        colorBuf[cIdx] = sr;
        colorBuf[cIdx + 1] = sg;
        colorBuf[cIdx + 2] = sb;
        colorBuf[cIdx + 3] = 255;
      } else {
        if (ta >= 250) continue;
        // Alpha blend over existing color buffer (premultiplied-safe)
        const srcA = ta / 255;
        const dstA = colorBuf[cIdx + 3] / 255;
        const outA = srcA + dstA * (1 - srcA);
        if (outA > 0) {
          colorBuf[cIdx] = Math.round((sr * srcA + colorBuf[cIdx] * dstA * (1 - srcA)) / outA);
          colorBuf[cIdx + 1] = Math.round((sg * srcA + colorBuf[cIdx + 1] * dstA * (1 - srcA)) / outA);
          colorBuf[cIdx + 2] = Math.round((sb * srcA + colorBuf[cIdx + 2] * dstA * (1 - srcA)) / outA);
          colorBuf[cIdx + 3] = Math.round(outA * 255);
        }
      }
    }
  }
}

function downsamplePremultiplied(srcBuf, srcSize, factor) {
  if (factor <= 1) return srcBuf;
  const dstSize = srcSize / factor;
  const dst = new Uint8Array(dstSize * dstSize * 4);
  const invCount = 1 / (factor * factor);

  for (let y = 0; y < dstSize; y++) {
    for (let x = 0; x < dstSize; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const i = ((y * factor + dy) * srcSize + (x * factor + dx)) * 4;
          const alpha = srcBuf[i + 3] / 255;
          r += srcBuf[i] * alpha;
          g += srcBuf[i + 1] * alpha;
          b += srcBuf[i + 2] * alpha;
          a += alpha;
        }
      }
      const outI = (y * dstSize + x) * 4;
      const outA = a * invCount;
      if (outA > 0) {
        dst[outI] = Math.min(255, Math.round(r / a));
        dst[outI + 1] = Math.min(255, Math.round(g / a));
        dst[outI + 2] = Math.min(255, Math.round(b / a));
        dst[outI + 3] = Math.min(255, Math.round(outA * 255));
      }
    }
  }
  return dst;
}

/**
 * Renders a resolved Minecraft model JSON to a PNG Buffer.
 *
 * @param {object} resolvedModel - Output of `resolveModelChain(...)` or standalone model JSON
 * @param {object} options
 * @param {(ns: string, texPath: string) => Promise<{ pngBuffer: Buffer, animated?: boolean } | null>} options.loadTexture
 * @param {number} [options.size=160] - Output PNG width & height in pixels
 * @param {number} [options.supersample=2] - Anti-aliasing multiplier (1 = crisp aliased, 2 = smooth edges)
 * @param {boolean} [options.autoFit=false] - Auto-center & scale tiny models to fill `fitRatio` of the frame
 * @param {number} [options.fitRatio=0.88] - Target fill fraction when `autoFit` is true
 * @param {string} [options.defaultNamespace='minecraft']
 */
export async function renderModelToPngBuffer(resolvedModel, options) {
  const {
    loadTexture,
    size = 160,
    supersample = 2,
    autoFit = false,
    fitRatio = 0.88,
    defaultNamespace = 'minecraft',
  } = options;

  const elements = resolvedModel.elements ?? [];
  const texturesMap = resolvedModel.textures ?? {};
  const guiDisplay = resolvedModel.display?.gui
    ? {
        rotation: resolvedModel.display.gui.rotation ?? [0, 0, 0],
        translation: resolvedModel.display.gui.translation ?? [0, 0, 0],
        scale: resolvedModel.display.gui.scale ?? [1, 1, 1],
      }
    : DEFAULT_GUI_DISPLAY;
  const guiLight = resolvedModel.gui_light ?? 'side';

  // Load and decode all referenced PNG textures once
  const decodedTextures = new Map();
  async function getDecodedTexture(texRef) {
    const resolved = resolveTextureRef(texRef, texturesMap);
    if (!resolved) return null;
    if (decodedTextures.has(resolved)) return decodedTextures.get(resolved);

    const { namespace, path: texPath } = parseResourceId(resolved, defaultNamespace);
    const loaded = await loadTexture(namespace, texPath);
    if (!loaded?.pngBuffer) {
      decodedTextures.set(resolved, null);
      return null;
    }

    const parsed = PNG.sync.read(loaded.pngBuffer);
    const isAnimatedStrip =
      loaded.animated || (parsed.height > parsed.width && parsed.height % parsed.width === 0);
    const tex = {
      width: parsed.width,
      height: parsed.height,
      frameHeight: isAnimatedStrip ? parsed.width : parsed.height,
      data: parsed.data,
    };
    decodedTextures.set(resolved, tex);
    return tex;
  }

  // Transform all quads into view space first (needed for optional autoFit)
  const quads = [];
  for (const el of elements) {
    if (!el.from || !el.to || !el.faces) continue;
    for (const [faceName, face] of Object.entries(el.faces)) {
      if (!face?.texture) continue;
      const tex = await getDecodedTexture(face.texture);
      if (!tex) continue;

      const rawVerts = getFaceVertices(faceName, el.from, el.to);
      if (!rawVerts) continue;

      const viewVerts = rawVerts.map((v) =>
        applyGuiTransform(applyElementRotation(v, el.rotation), guiDisplay),
      );
      const normal = normalize(cross(sub(viewVerts[3], viewVerts[0]), sub(viewVerts[1], viewVerts[0])));
      const uvs = getFaceUvs(face, faceName, el.from, el.to);
      const shade = computeShade(normal, guiLight, el.shade);

      quads.push({ viewVerts, uvs, tex, shade });
    }
  }

  // Optional auto-fit: center and zoom to fitRatio of the 16-voxel slot
  let offsetX = 0, offsetY = 0, fitScale = 1;
  if (autoFit && quads.length > 0) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const q of quads) {
      for (const [x, y] of q.viewVerts) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const span = Math.max(maxX - minX, maxY - minY);
    if (span > 1e-4) {
      offsetX = (minX + maxX) / 2;
      offsetY = (minY + maxY) / 2;
      fitScale = (16 * fitRatio) / span;
    }
  }

  const renderSize = size * supersample;
  const triangles = [];

  for (const q of quads) {
    const pts = q.viewVerts.map(([x, y, z]) => {
      const fx = (x - offsetX) * fitScale;
      const fy = (y - offsetY) * fitScale;
      return [
        (fx / 16 + 0.5) * renderSize,
        (0.5 - fy / 16) * renderSize,
        z,
      ];
    });

    const triA = {
      pts: [pts[0], pts[1], pts[2]],
      uvs: [q.uvs[0], q.uvs[1], q.uvs[2]],
      tex: q.tex,
      shade: q.shade,
      avgZ: (pts[0][2] + pts[1][2] + pts[2][2]) / 3,
    };
    const triB = {
      pts: [pts[0], pts[2], pts[3]],
      uvs: [q.uvs[0], q.uvs[2], q.uvs[3]],
      tex: q.tex,
      shade: q.shade,
      avgZ: (pts[0][2] + pts[2][2] + pts[3][2]) / 3,
    };
    triangles.push(triA, triB);
  }

  const colorBuf = new Uint8Array(renderSize * renderSize * 4);
  const depthBuf = new Float32Array(renderSize * renderSize).fill(-Infinity);

  // Pass 1: Opaque pixels with Z-buffer depth write
  for (const tri of triangles) {
    rasterizeTriangle(tri, renderSize, renderSize, colorBuf, depthBuf, 'opaque');
  }

  // Pass 2: Translucent pixels sorted back-to-front against opaque Z-buffer
  triangles.sort((a, b) => a.avgZ - b.avgZ);
  for (const tri of triangles) {
    rasterizeTriangle(tri, renderSize, renderSize, colorBuf, depthBuf, 'translucent');
  }

  const finalData = downsamplePremultiplied(colorBuf, renderSize, supersample);
  const png = new PNG({ width: size, height: size });
  png.data = Buffer.from(finalData);
  return PNG.sync.write(png);
}

// --- Standalone CLI ---

async function runCli() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help')) {
    console.log(
      'Usage: node scripts/render-mc-model.mjs <model.json> --out <out.png> [--textures public/textures] [--models <modelsDir>] [--size 160] [--ss 2] [--fit]',
    );
    process.exit(0);
  }

  const modelFile = args[0];
  const getArg = (flag, fallback) => {
    const i = args.indexOf(flag);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };

  const outFile = getArg('--out', modelFile.replace(/\.json$/i, '.png'));
  const texturesDir = getArg('--textures', 'public/textures');
  const modelsDir = getArg('--models', null);
  const size = Number(getArg('--size', '160'));
  const supersample = Number(getArg('--ss', '2'));
  const autoFit = args.includes('--fit');

  const rawModel = JSON.parse(await fs.readFile(modelFile, 'utf8'));

  const loadModelJson = async (ns, relPath) => {
    if (!modelsDir) return null;
    for (const candidate of [
      path.join(modelsDir, ns, `${relPath}.json`),
      path.join(modelsDir, `${relPath}.json`),
    ]) {
      try {
        return JSON.parse(await fs.readFile(candidate, 'utf8'));
      } catch {
        // try next
      }
    }
    return null;
  };

  const loadTexture = async (ns, texPath) => {
    const candidates = [
      path.join(texturesDir, ns, `${texPath}.png`),
      path.join(texturesDir, `${texPath}.png`),
      // Blockbench fallback: texture sitting next to model.json
      path.join(path.dirname(modelFile), `${path.basename(texPath)}.png`),
    ];
    for (const candidate of candidates) {
      try {
        const pngBuffer = await fs.readFile(candidate);
        let animated = false;
        try {
          const meta = JSON.parse(await fs.readFile(`${candidate}.mcmeta`, 'utf8'));
          animated = Boolean(meta?.animation);
        } catch {
          // no mcmeta
        }
        return { pngBuffer, animated };
      } catch {
        // try next
      }
    }
    console.warn(`[render-mc-model] Missing texture: ${ns}:${texPath}`);
    return null;
  };

  const resolved = await resolveModelChain(rawModel, loadModelJson);
  const pngBuffer = await renderModelToPngBuffer(resolved, {
    loadTexture,
    size,
    supersample,
    autoFit,
  });

  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await fs.writeFile(outFile, pngBuffer);
  console.log(`Rendered ${outFile} (${size}x${size})`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('render-mc-model.mjs')) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}