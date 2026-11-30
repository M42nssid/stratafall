// A software fallback for machines where WebGL will not start: the same island mesh, atlas,
// camera and particles, rasterised into a 2D canvas with an affine texture map per triangle.
// It is slower than renderer.js, but it keeps the game playable — and screenshottable — when
// the browser's GL driver is unavailable.

import { BLOCKS, FOG, SKY, TILE } from './config.js';
import { createAtlas } from './textures.js';
import { buildWorldMesh, pushBox } from './mesher.js';
import { forwardFrom, lookAt } from './matrix.js';

const FOV = (70 * Math.PI) / 180;
const NEAR = 0.06;
const FLOATS_PER_BOX = 36 * 6;
const CLOUD_TILES = { top: TILE.CLOUD, side: TILE.CLOUD, bottom: TILE.CLOUD };
const ATLAS_SIZE = 128;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function rgb(color) {
  return `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
}

export function createCanvasRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('this browser has no 2D canvas');

  const atlas = createAtlas();
  const atlasCtx = atlas.getContext('2d');
  const tileColors = [];
  for (let tile = 0; tile < 16; tile += 1) {
    const x0 = (tile % 4) * 32;
    const y0 = Math.floor(tile / 4) * 32;
    const data = atlasCtx.getImageData(x0, y0, 32, 32).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    const n = data.length / 4;
    tileColors.push([Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
  }

  let world = null;
  let islandMesh = new Float32Array(0);
  let cloudMesh = new Float32Array(0);
  let width = 1;
  let height = 1;
  let aspect = 1;
  const particleScratch = new Float32Array(FLOATS_PER_BOX * 512);
  const triangles = [];

  function buildClouds() {
    const parts = [];
    let state = 1337;
    const rand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let i = 0; i < 54; i += 1) {
      const angle = rand() * Math.PI * 2;
      const dist = 16 + rand() * 90;
      const size = 2.5 + rand() * 5.5;
      parts.push({ x: 20 + Math.cos(angle) * dist, y: -28 - rand() * 7, z: 20 + Math.sin(angle) * dist, size });
    }
    const out = new Float32Array(parts.length * FLOATS_PER_BOX);
    let at = 0;
    for (const part of parts) at = pushBox(out, at, part.x, part.y, part.z, part.size, CLOUD_TILES, 0.98);
    return out.subarray(0, at);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    width = w;
    height = h;
    aspect = w / h;
    ctx.imageSmoothingEnabled = false;
  }

  function setWorld(next) {
    world = next;
    cloudMesh = buildClouds();
    rebuild();
  }

  function rebuild() {
    if (!world) return;
    islandMesh = buildWorldMesh(world);
  }

  /** Clip a camera-space triangle against the near plane, keeping uv and shade. */
  function clipNear(points) {
    const out = [];
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const aIn = a.z <= -NEAR;
      const bIn = b.z <= -NEAR;
      if (aIn) out.push(a);
      if (aIn !== bIn) {
        const t = (-NEAR - a.z) / (b.z - a.z);
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          z: -NEAR,
          u: a.u + (b.u - a.u) * t,
          v: a.v + (b.v - a.v) * t,
          shade: a.shade + (b.shade - a.shade) * t,
        });
      }
    }
    return out;
  }

  function cameraPoint(view, x, y, z) {
    const m = view;
    return {
      x: m[0] * x + m[4] * y + m[8] * z + m[12],
      y: m[1] * x + m[5] * y + m[9] * z + m[13],
      z: m[2] * x + m[6] * y + m[10] * z + m[14],
    };
  }

  function project(point) {
    const inv = 1 / -point.z;
    const nx = (1 / Math.tan(FOV / 2) / aspect) * point.x * inv;
    const ny = (1 / Math.tan(FOV / 2)) * point.y * inv;
    return {
      x: (nx * 0.5 + 0.5) * width,
      y: (0.5 - ny * 0.5) * height,
      u: point.u,
      v: point.v,
      shade: point.shade,
      z: point.z,
    };
  }

  function addMesh(mesh, viewMatrix, cloud = false) {
    for (let i = 0; i + 17 < mesh.length; i += 18) {
      const a = cameraPoint(viewMatrix, mesh[i], mesh[i + 1], mesh[i + 2]);
      const b = cameraPoint(viewMatrix, mesh[i + 6], mesh[i + 7], mesh[i + 8]);
      const c = cameraPoint(viewMatrix, mesh[i + 12], mesh[i + 13], mesh[i + 14]);

      // Backface cull in camera space: a face pointing away from the eye is never seen.
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abz = b.z - a.z;
      const acx = c.x - a.x;
      const acy = c.y - a.y;
      const acz = c.z - a.z;
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      if (nx * a.x + ny * a.y + nz * a.z > 0) continue;

      const clipped = clipNear([
        { ...a, u: mesh[i + 3], v: mesh[i + 4], shade: mesh[i + 5] },
        { ...b, u: mesh[i + 9], v: mesh[i + 10], shade: mesh[i + 11] },
        { ...c, u: mesh[i + 15], v: mesh[i + 16], shade: mesh[i + 17] },
      ]);

      for (let k = 1; k + 1 < clipped.length; k += 1) {
        const p0 = project(clipped[0]);
        const p1 = project(clipped[k]);
        const p2 = project(clipped[k + 1]);
        const area = (p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y);
        if (Math.abs(area) < 0.01) continue;
        const minX = Math.min(p0.x, p1.x, p2.x);
        const maxX = Math.max(p0.x, p1.x, p2.x);
        const minY = Math.min(p0.y, p1.y, p2.y);
        const maxY = Math.max(p0.y, p1.y, p2.y);
        if (maxX < 0 || minX > width || maxY < 0 || minY > height) continue;
        const depth = (p0.z + p1.z + p2.z) / 3;
        triangles.push({ p0, p1, p2, depth, cloud });
      }
    }
  }

  function tileOf(u, v) {
    const tx = Math.max(0, Math.min(3, Math.floor(u * 4)));
    const ty = Math.max(0, Math.min(3, Math.floor(v * 4)));
    return ty * 4 + tx;
  }

  function drawTriangle(tri) {
    const { p0, p1, p2 } = tri;
    const tile = tileColors[tileOf((p0.u + p1.u + p2.u) / 3, (p0.v + p1.v + p2.v) / 3)];

    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.closePath();
    ctx.fillStyle = rgb(tile);
    ctx.fill();

    const u0 = p0.u * ATLAS_SIZE;
    const v0 = p0.v * ATLAS_SIZE;
    const u1 = p1.u * ATLAS_SIZE;
    const v1 = p1.v * ATLAS_SIZE;
    const u2 = p2.u * ATLAS_SIZE;
    const v2 = p2.v * ATLAS_SIZE;
    const den = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
    if (Math.abs(den) > 1e-6) {
      const a = ((p1.x - p0.x) * (v2 - v0) - (p2.x - p0.x) * (v1 - v0)) / den;
      const c = ((p2.x - p0.x) * (u1 - u0) - (p1.x - p0.x) * (u2 - u0)) / den;
      const e = p0.x - a * u0 - c * v0;
      const b = ((p1.y - p0.y) * (v2 - v0) - (p2.y - p0.y) * (v1 - v0)) / den;
      const d = ((p2.y - p0.y) * (u1 - u0) - (p1.y - p0.y) * (u2 - u0)) / den;
      const f = p0.y - b * u0 - d * v0;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.closePath();
      ctx.clip();
      ctx.setTransform(a, b, c, d, e, f);
      ctx.drawImage(atlas, 0, 0);
      ctx.restore();
    }

    const shade = Math.max(0.2, Math.min(1.8, (p0.shade + p1.shade + p2.shade) / 3));
    if (shade < 0.995) {
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.closePath();
      ctx.fillStyle = `rgba(0, 0, 0, ${(1 - shade) * 0.9})`;
      ctx.fill();
    }

    const haze = Math.max(tri.cloud ? 0.5 : 0, smoothstep(FOG.near, FOG.far, -tri.depth));
    if (haze > 0.002) {
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.closePath();
      ctx.fillStyle = `rgba(${SKY.color[0] * 255}, ${SKY.color[1] * 255}, ${SKY.color[2] * 255}, ${haze})`;
      ctx.fill();
    }
  }

  function drawOutline(viewMatrix, target) {
    const x0 = target.x - 0.004;
    const y0 = target.y - 0.004;
    const z0 = target.z - 0.004;
    const x1 = target.x + 1.004;
    const y1 = target.y + 1.004;
    const z1 = target.z + 1.004;
    const edges = [
      [x0, y0, z0, x1, y0, z0], [x0, y0, z1, x1, y0, z1],
      [x0, y1, z0, x1, y1, z0], [x0, y1, z1, x1, y1, z1],
      [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0],
      [x0, y0, z1, x0, y1, z1], [x1, y0, z1, x1, y1, z1],
      [x0, y0, z0, x0, y0, z1], [x0, y1, z0, x0, y1, z1],
      [x1, y0, z0, x1, y0, z1], [x1, y1, z0, x1, y1, z1],
    ];
    ctx.strokeStyle = 'rgba(255, 222, 140, 0.95)';
    ctx.lineWidth = Math.max(1, height / 540);
    ctx.beginPath();
    for (const [ax, ay, az, bx, by, bz] of edges) {
      const a = cameraPoint(viewMatrix, ax, ay, az);
      const b = cameraPoint(viewMatrix, bx, by, bz);
      if (a.z > -NEAR || b.z > -NEAR) continue;
      const pa = project({ ...a, u: 0, v: 0, shade: 1 });
      const pb = project({ ...b, u: 0, v: 0, shade: 1 });
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();
  }

  function render(view, particles, target) {
    resize();
    const viewMatrix = lookAt(view.eye, forwardFrom(view.yaw, view.pitch), view.roll ?? 0);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = rgb([SKY.color[0] * 255, SKY.color[1] * 255, SKY.color[2] * 255].map(Math.round));
    ctx.fillRect(0, 0, width, height);

    triangles.length = 0;
    addMesh(islandMesh, viewMatrix);
    addMesh(cloudMesh, viewMatrix, true);
    const debris = particles.build(particleScratch);
    if (debris.length > 0) addMesh(debris, viewMatrix);

    triangles.sort((a, b) => a.depth - b.depth);
    for (const tri of triangles) drawTriangle(tri);

    if (target) drawOutline(viewMatrix, target);
  }

  return { setWorld, rebuild, render, resize };
}
