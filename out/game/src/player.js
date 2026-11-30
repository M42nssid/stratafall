// The walker: a box with a camera in its head. It walks on the island's blocks, jumps, falls
// off edges, and turns with the mouse. Movement is per-axis so sliding along a wall feels right,
// with a short coyote time so a jump still answers just after leaving a ledge.

import { BLOCKS, PLAYER } from './config.js';

export function createPlayer(world) {
  const body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false, airborne: 0, bob: 0 };
  let yaw = 0;
  let pitch = -0.14;
  let coyote = 0;

  function collides(x, y, z) {
    const x0 = Math.floor(x - PLAYER.half + 1e-4);
    const x1 = Math.floor(x + PLAYER.half - 1e-4);
    const y0 = Math.floor(y + 1e-4);
    const y1 = Math.floor(y + PLAYER.height - 1e-4);
    const z0 = Math.floor(z - PLAYER.half + 1e-4);
    const z1 = Math.floor(z + PLAYER.half - 1e-4);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        for (let cx = x0; cx <= x1; cx += 1) {
          if (world.solid(cx, cy, cz)) return true;
        }
      }
    }
    return false;
  }

  /** Stand on top of the highest block of the column at (x, z). */
  function spawn(x, z) {
    const top = world.topAt(Math.floor(x), Math.floor(z));
    body.x = x;
    body.z = z;
    body.y = top + 1.001;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.onGround = true;
    body.bob = 0;
    yaw = Math.PI * 0.08;
    pitch = -0.16;
  }

  /** Turn the head by a mouse delta in pixels. */
  function look(dx, dy) {
    yaw += dx * PLAYER.sensitivity;
    pitch -= dy * PLAYER.sensitivity;
    const limit = Math.PI / 2 - 0.02;
    pitch = Math.max(-limit, Math.min(limit, pitch));
  }

  /**
   * Advance one fixed step. `wish` is {forward, strafe} in -1..1, `sprint` and `jump` booleans.
   * Returns true while the walker is standing on something.
   */
  function update(dt, wish, sprint, jump) {
    let len = Math.hypot(wish.forward, wish.strafe);
    const fwd = len > 1 ? wish.forward / len : wish.forward;
    const side = len > 1 ? wish.strafe / len : wish.strafe;
    const speed = sprint ? PLAYER.sprint : PLAYER.walk;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);

    // World-space wish direction: forward is the flat look vector, right is its perpendicular.
    const wx = (sin * fwd + cos * side) * speed;
    const wz = (-cos * fwd + sin * side) * speed;
    body.vx = wx;
    body.vz = wz;

    if (jump && (body.onGround || coyote > 0)) {
      body.vy = PLAYER.jump;
      body.onGround = false;
      coyote = 0;
    }
    body.vy = Math.max(-46, body.vy - PLAYER.gravity * dt);

    if (!collides(body.x + body.vx * dt, body.y, body.z)) body.x += body.vx * dt;
    else body.vx = 0;

    if (!collides(body.x, body.y, body.z + body.vz * dt)) body.z += body.vz * dt;
    else body.vz = 0;

    body.onGround = false;
    if (!collides(body.x, body.y + body.vy * dt, body.z)) {
      body.y += body.vy * dt;
    } else if (body.vy < 0) {
      body.y = Math.floor(body.y + body.vy * dt) + 1.0001;
      body.vy = 0;
      body.onGround = true;
    } else {
      body.vy = 0;
    }

    if (body.onGround) {
      coyote = 0.09;
      body.airborne = 0;
      if (len > 0.1) body.bob += dt * (sprint ? 11 : 7.5);
    } else {
      coyote = Math.max(0, coyote - dt);
      body.airborne += dt;
    }
    return body.onGround;
  }

  function eye() {
    const bob = body.onGround ? Math.sin(body.bob) * 0.045 : 0;
    return [body.x, body.y + PLAYER.eye + bob, body.z];
  }

  function forward() {
    const cp = Math.cos(pitch);
    return [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  }

  /** Whether a cell would overlap the walker's body (used to refuse placing a block in yourself). */
  function overlaps(cx, cy, cz) {
    return cx + 1 > body.x - PLAYER.half && cx < body.x + PLAYER.half
      && cy + 1 > body.y && cy < body.y + PLAYER.height
      && cz + 1 > body.z - PLAYER.half && cz < body.z + PLAYER.half;
  }

  /** Whether the walker's eyes have dropped out of the world. */
  function inVoid() {
    return body.y < -14;
  }

  return {
    body,
    spawn,
    look,
    update,
    eye,
    forward,
    overlaps,
    inVoid,
    get yaw() {
      return yaw;
    },
    set yaw(v) {
      yaw = v;
    },
    get pitch() {
      return pitch;
    },
    set pitch(v) {
      pitch = v;
    },
    isSolid: (x, y, z) => BLOCKS[world.get(x, y, z)].solid,
  };
}
