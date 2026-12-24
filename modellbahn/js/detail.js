// Things far away are drawn with fewer triangles: every entry holds simpler shapes, each good from a certain distance on.
const LOD = []; export const reach = { k: 1 }; // a slow computer changes to the simpler shapes a little earlier
// im: mesh; near: full shape; steps: [distance, shape or null for nothing]; wood: a mesh that is only shown up close
export const thin = (im, wood, near, steps) => LOD.push({ im, wood, near, steps, at: -1 });
export function detail(c) {
  for (const t of LOD) { const b = t.im.boundingSphere || t.near.boundingSphere, d = Math.max(0, c.distanceTo(b.center) - b.radius) / reach.k; let k = 0; for (let i = 0; i < t.steps.length; i++) if (d > t.steps[i][0] * (t.at > i ? .94 : 1)) k = i + 1; if (k === t.at) continue;
    t.at = k; const g = k ? t.steps[k - 1][1] : t.near; t.im.visible = !!g; if (g) t.im.geometry = g; if (t.wood) t.wood.visible = !k; }
}
