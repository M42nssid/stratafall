// WebGL drawing for STRATAFALL: one textured, fogged mesh for the island, one for the cloud sea
// below it, a streamed mesh for blocks in the air, and a wire box around the block being aimed
// at. Shaders are inlined strings; the only texture is the atlas painted in textures.js.

import { BLOCKS, FOG, SKY, TILE } from './config.js';
import { createAtlas } from './textures.js';
import { buildWorldMesh, pushBox } from './mesher.js';
import { forwardFrom, lookAt, perspective } from './matrix.js';

const VERTS_PER_BOX = 36;
const FLOATS_PER_BOX = VERTS_PER_BOX * 6;

const SOLID_VERT = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute float aShade;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uEye;
varying vec2 vUV;
varying float vShade;
varying float vDist;
void main() {
  gl_Position = uProj * uView * vec4(aPos, 1.0);
  vUV = aUV;
  vShade = aShade;
  vDist = distance(aPos, uEye);
}`;

const SOLID_FRAG = `
precision mediump float;
uniform sampler2D uTex;
uniform vec3 uFog;
uniform vec2 uFogRange;
varying vec2 vUV;
varying float vShade;
varying float vDist;
void main() {
  vec4 texel = texture2D(uTex, vUV);
  vec3 lit = texel.rgb * vShade;
  float haze = smoothstep(uFogRange.x, uFogRange.y, vDist);
  gl_FragColor = vec4(mix(lit, uFog, haze), 1.0);
}`;

const LINE_VERT = `
attribute vec3 aPos;
uniform mat4 uProj;
uniform mat4 uView;
void main() {
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const LINE_FRAG = `
precision mediump float;
uniform vec4 uColor;
void main() {
  gl_FragColor = uColor;
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

const CLOUD_TILES = { top: TILE.CLOUD, side: TILE.CLOUD, bottom: TILE.CLOUD };

export function createRenderer(canvas) {
  // Size the drawing buffer before asking for the context: some software GL stacks lose a
  // context whose canvas is resized afterwards.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
  if (!gl) throw new Error('this browser has no WebGL');

  const solid = program(gl, SOLID_VERT, SOLID_FRAG);
  const lines = program(gl, LINE_VERT, LINE_FRAG);
  const uniforms = {
    proj: gl.getUniformLocation(solid, 'uProj'),
    view: gl.getUniformLocation(solid, 'uView'),
    eye: gl.getUniformLocation(solid, 'uEye'),
    tex: gl.getUniformLocation(solid, 'uTex'),
    fog: gl.getUniformLocation(solid, 'uFog'),
    fogRange: gl.getUniformLocation(solid, 'uFogRange'),
  };
  const lineUniforms = {
    proj: gl.getUniformLocation(lines, 'uProj'),
    view: gl.getUniformLocation(lines, 'uView'),
    color: gl.getUniformLocation(lines, 'uColor'),
  };

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, createAtlas());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);


  function makeBuffer() {
    return { buffer: gl.createBuffer() };
  }

  function bindSolid(target) {
    gl.bindBuffer(gl.ARRAY_BUFFER, target.buffer);
    const stride = 6 * 4;
    const pos = gl.getAttribLocation(solid, 'aPos');
    const uv = gl.getAttribLocation(solid, 'aUV');
    const shade = gl.getAttribLocation(solid, 'aShade');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(uv);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(shade);
    gl.vertexAttribPointer(shade, 1, gl.FLOAT, false, stride, 20);
  }

  const island = makeBuffer();
  const debris = makeBuffer();
  const outline = makeBuffer();
  let islandVerts = 0;
  let debrisVerts = 0;
  let world = null;
  let cloudVerts = 0;
  let projection = perspective((70 * Math.PI) / 180, 16 / 9, 0.06, 420);
  let aspect = 16 / 9;

  const particleScratch = new Float32Array(FLOATS_PER_BOX * 512);

  /** Grow a cloud sea far under the island, so falling blocks have somewhere to disappear into. */
  function buildClouds() {
    const parts = [];
    const seed = 1337;
    let state = seed;
    const rand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let i = 0; i < 54; i += 1) {
      const angle = rand() * Math.PI * 2;
      const dist = 16 + rand() * 90;
      const size = 2.5 + rand() * 5.5;
      parts.push({
        x: 20 + Math.cos(angle) * dist,
        y: -28 - rand() * 7,
        z: 20 + Math.sin(angle) * dist,
        size,
      });
    }
    const out = new Float32Array(parts.length * FLOATS_PER_BOX);
    let at = 0;
    for (const part of parts) at = pushBox(out, at, part.x, part.y, part.z, part.size, CLOUD_TILES, 0.98);
    cloudVerts = at / 6;

    const cloudBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
    return { buffer: cloudBuffer };
  }

  let clouds = buildClouds();

  function setWorld(next) {
    world = next;
    clouds = buildClouds();
    rebuild();
  }

  /** Rebuild the island's triangles from the current world. */
  function rebuild() {
    if (!world) return;
    const mesh = buildWorldMesh(world);
    gl.bindBuffer(gl.ARRAY_BUFFER, island.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
    islandVerts = mesh.length / 6;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    aspect = w / h;
    projection = perspective((70 * Math.PI) / 180, aspect, 0.06, 420);
    gl.viewport(0, 0, w, h);
  }

  function drawOutline(proj, view, target) {
    const x0 = target.x - 0.004;
    const y0 = target.y - 0.004;
    const z0 = target.z - 0.004;
    const x1 = target.x + 1.004;
    const y1 = target.y + 1.004;
    const z1 = target.z + 1.004;
    const e = [
      [x0, y0, z0, x1, y0, z0], [x0, y0, z1, x1, y0, z1],
      [x0, y1, z0, x1, y1, z0], [x0, y1, z1, x1, y1, z1],
      [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0],
      [x0, y0, z1, x0, y1, z1], [x1, y0, z1, x1, y1, z1],
      [x0, y0, z0, x0, y0, z1], [x0, y1, z0, x0, y1, z1],
      [x1, y0, z0, x1, y0, z1], [x1, y1, z0, x1, y1, z1],
    ];
    const data = new Float32Array(e.length * 6);
    for (let i = 0; i < e.length; i += 1) data.set(e[i], i * 6);
    gl.useProgram(lines);
    gl.bindBuffer(gl.ARRAY_BUFFER, outline.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    const pos = gl.getAttribLocation(lines, 'aPos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(lineUniforms.proj, false, proj);
    gl.uniformMatrix4fv(lineUniforms.view, false, view);
    gl.uniform4f(lineUniforms.color, 1.0, 0.87, 0.55, 0.95);
    gl.drawArrays(gl.LINES, 0, e.length * 2);
  }

  /** Paint one frame: `view` is {eye, yaw, pitch, roll}, plus the particle field and target cell. */
  function render(view, particles, target) {
    resize();
    gl.clearColor(SKY.color[0], SKY.color[1], SKY.color[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    const dir = forwardFrom(view.yaw, view.pitch);
    const proj = projection;
    const viewMatrix = lookAt(view.eye, dir, view.roll ?? 0);

    gl.useProgram(solid);
    gl.uniformMatrix4fv(uniforms.proj, false, proj);
    gl.uniformMatrix4fv(uniforms.view, false, viewMatrix);
    gl.uniform3f(uniforms.eye, view.eye[0], view.eye[1], view.eye[2]);
    gl.uniform3f(uniforms.fog, SKY.color[0], SKY.color[1], SKY.color[2]);
    gl.uniform2f(uniforms.fogRange, FOG.near, FOG.far);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniforms.tex, 0);

    bindSolid(island);
    gl.drawArrays(gl.TRIANGLES, 0, islandVerts);

    gl.disable(gl.CULL_FACE);
    bindSolid(clouds);
    gl.drawArrays(gl.TRIANGLES, 0, cloudVerts);
    gl.enable(gl.CULL_FACE);

    const mesh = particles.build(particleScratch);
    if (mesh.length > 0) {
      debrisVerts = mesh.length / 6;
      gl.disable(gl.CULL_FACE);
      bindSolid(debris);
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, debrisVerts);
      gl.enable(gl.CULL_FACE);
    }

    if (target) drawOutline(proj, viewMatrix, target);
  }

  return { setWorld, rebuild, render, resize, cloudCount: () => cloudVerts };
}

/** The tiles a loose block of kind `id` shows, for particles and crystals. */
export function tilesOf(id) {
  return BLOCKS[id].tiles ?? BLOCKS[4].tiles;
}
