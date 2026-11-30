// The two 4x4 matrices the renderer needs, in WebGL's column-major order: a perspective
// projection and a look-at view built from the walker's eye, its forward vector and world up.

/** A perspective projection with a vertical field of view in radians. */
export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

/** A view matrix looking from `eye` along `dir`, with world up. */
export function lookAt(eye, dir, roll = 0) {
  const fx = dir[0];
  const fy = dir[1];
  const fz = dir[2];
  // right = forward x up, with up = (0, 1, 0)
  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  // up = right x forward
  let ux = ry * fz - rz * fy;
  let uy = rz * fx - rx * fz;
  let uz = rx * fy - ry * fx;
  if (roll !== 0) {
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const nrx = rx * c + ux * s;
    const nry = ry * c + uy * s;
    const nrz = rz * c + uz * s;
    ux = ux * c - rx * s;
    uy = uy * c - ry * s;
    uz = uz * c - rz * s;
    rx = nrx;
    ry = nry;
    rz = nrz;
  }
  return new Float32Array([
    rx, ux, -fx, 0,
    ry, uy, -fy, 0,
    rz, uz, -fz, 0,
    -(rx * eye[0] + ry * eye[1] + rz * eye[2]),
    -(ux * eye[0] + uy * eye[1] + uz * eye[2]),
    fx * eye[0] + fy * eye[1] + fz * eye[2],
    1,
  ]);
}

/** A forward vector from yaw (turn right) and pitch (look up). */
export function forwardFrom(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
