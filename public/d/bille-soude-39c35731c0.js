// ===== Bille Pop : réunir des objets fixes en un seul (moins de travail pour le téléphone, même image) =====
import * as THREE from "/d/bille-three-b839e86836.js";
// L = [{ geometry, m: matrice, c: couleur }] ; une seule géométrie, la couleur de chaque objet est écrite dans ses points
function reunit(L, couleurs) {
  let n = 0, k = 0; for (const { geometry: g } of L) { n += g.attributes.position.count; k += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), U = new Float32Array(n * 2), C = couleurs && new Float32Array(n * 3), I = new Uint32Array(k), v = new THREE.Vector3(), nm = new THREE.Matrix4(); let a = 0, b = 0;
  for (const { geometry: g, m, c } of L) { const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv; nm.copy(m).invert().transpose();
    for (let i = 0; i < p.count; i++) { const j = a + i; v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, j * 3); v.fromBufferAttribute(q, i).transformDirection(nm).toArray(Q, j * 3); if (u) { U[j * 2] = u.getX(i); U[j * 2 + 1] = u.getY(i); } if (C) c.toArray(C, j * 3); }
    if (g.index) for (let i = 0; i < g.index.count; i++) I[b++] = a + g.index.getX(i); else for (let i = 0; i < p.count; i++) I[b++] = a + i; a += p.count; }
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.BufferAttribute(Q, 3)); o.setAttribute("uv", new THREE.BufferAttribute(U, 2)); if (C) o.setAttribute("color", new THREE.BufferAttribute(C, 3)); o.setIndex(new THREE.BufferAttribute(I, 1)); o.computeBoundingSphere(); return o;
}
// les enfants directs d'un groupe qui ont la même matière deviennent un seul objet
export function soude(g, garde) { const L = {}; for (const o of [...g.children]) if (o !== garde && o.isMesh && !o.children.length) (L[o.material.uuid] = L[o.material.uuid] || []).push(o); for (const k in L) { const l = L[k]; if (l.length < 2) continue; l.forEach(o => { o.updateMatrix(); g.remove(o); }); const m = new THREE.Mesh(reunit(l.map(o => ({ geometry: o.geometry, m: o.matrix }))), l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = l[0].receiveShadow; g.add(m); } return g; }
// tout un décor : les objets pleins et immobiles sont réunis par genre de matière ; les originaux sont cachés (userData.fige) et ceux de « sauf » restent libres
const MATS = {};
// la même couleur sans reflets, pour les téléphones lents
export const simple = (m, vc) => new THREE.MeshLambertMaterial({ color: new THREE.Color(1.24, 1.2, 1.28), map: m.map || null, vertexColors: !!vc, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity });
export function fige(groupes, sauf, leger) {
  const L = {}, va = o => { if (sauf.has(o) || !o.visible) return; if (o.isMesh && !o.isInstancedMesh && !o.material.transparent) { const m = o.material, k = [m.isMeshBasicMaterial ? "b" : "s", m.map ? m.map.uuid : "", m.roughness ?? "", m.emissive ? m.emissive.getHexString() + m.emissiveIntensity : "", o.castShadow].join(); (L[k] = L[k] || []).push(o); } for (const e of o.children) va(e); };
  groupes.forEach(va); const g = new THREE.Group();
  for (const k in L) { const l = L[k], m0 = l[0].material, kl = k + (leger ? "l" : ""), m = MATS[kl] || (MATS[kl] = leger && !m0.isMeshBasicMaterial ? simple(m0, true) : Object.assign(m0.clone(), { vertexColors: true, color: new THREE.Color("#ffffff") })); const o = new THREE.Mesh(reunit(l.map(q => ({ geometry: q.geometry, m: q.matrixWorld, c: q.material.color })), true), m); o.castShadow = l[0].castShadow; o.receiveShadow = true; g.add(o); }
  for (const k in L) for (const o of L[k]) { o.visible = false; o.userData.fige = 1; } return g;
}
