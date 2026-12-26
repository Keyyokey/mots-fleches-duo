// ===== Bille Pop : dessin 3D (Three.js). Ne connaît aucune règle : il montre ce que le moteur a calculé. =====
import * as THREE from "./three-0.186.1.js";
const { RoundedBoxGeometry, RoomEnvironment } = THREE;
import { N, DIR, PIECES, haut, cle, dedans } from "./moteur.js";

export const H = .44, R = .25;                       // hauteur d'un demi-cube, rayon de la bille
const COUL = { cube: "#ff8fbb", demi: "#ffd23f", rampe: "#2ec4b6", petite: "#7fe0c8", virage: "#4a86f0", fixe: "#d99a52" };
const calme = matchMedia("(prefers-reduced-motion:reduce)").matches;
const mat = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .42, clearcoat: .55, clearcoatRoughness: .3, envMapIntensity: .55, ...o });
const M = Object.fromEntries(Object.entries(COUL).map(([k, c]) => [k, mat(c)]));
M.creme = mat("#fff3df", { clearcoat: .2 }); M.piste = mat("#fffaf0", { clearcoat: .1, roughness: .6 });

// veines de bois dessinées une fois
function bois(base, veine) { const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d"); x.fillStyle = base; x.fillRect(0, 0, 256, 64); x.strokeStyle = veine; let g = 5; const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 15; i++) { const y = al() * 64; x.globalAlpha = .1 + al() * .22; x.lineWidth = .6 + al() * 1.8; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(80, y + al() * 9 - 4.5, 170, y + al() * 9 - 4.5, 256, y); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const grain = bois("#eab676", "#9a5a22"), grainB = bois("#d9984f", "#7a4216");
M.fixe = mat("#ffffff", { map: grainB, clearcoat: .3 }); M.cadre = mat("#ffffff", { map: grain, clearcoat: .35 });

const G = {}, geo = (k, f) => G[k] || (G[k] = f());
const boite = (w, h, d, r = .08) => geo("b" + [w, h, d, r], () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2.05)));
function profil(pts, larg, biseau) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: larg - 2 * biseau, bevelEnabled: true, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -larg / 2 + biseau); return g; }
function secteur(r1, r2, h, biseau) { const s = new THREE.Shape(); s.absarc(0, 0, r2, 0, Math.PI / 2, false); s.absarc(0, 0, r1, Math.PI / 2, 0, true); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: biseau > 0, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 2, curveSegments: 14 }); g.rotateX(Math.PI / 2); return g; }

// une pièce, posée sur y = 0, tournée vers la direction 0 (+x)
export function piece(t, fixe) {
  const g = new THREE.Group(), h = PIECES[t].h * H, m = fixe ? M.fixe : M[t], add = (ge, ma, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(ge, ma); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  if (PIECES[t].forme === "plat") { add(boite(.95, h - .012, .95, .1), m, 0, h / 2, 0); if (!fixe) add(geo("pt", () => new THREE.CylinderGeometry(.25, .25, .012, 28)), M.creme, 0, h, 0).castShadow = false; else for (const [x, z] of [[-.33, -.33], [.33, .33], [-.33, .33], [.33, -.33]]) add(geo("clou", () => new THREE.CylinderGeometry(.045, .045, .014, 12)), M.fixe2 || (M.fixe2 = mat("#8a5220")), x, h, z).castShadow = false; }
  else if (PIECES[t].forme === "pente") {
    const b = .035, a = .475 - b; add(geo("pe" + h, () => profil([[-a, b], [a, b], [a, b + .012], [-a, h - b]], .95, b)), m);
    // deux rebords de toboggan et des flèches qui montrent la descente
    for (const z of [-.415, .415]) add(geo("re" + h, () => profil([[-a, h * .4], [a, .03], [a, .15], [-a, h + .1]], .12, .03)), m, 0, 0, z);
    const p = Math.atan2(h, .95); for (const x of [-.24, .04, .3]) { const f = add(geo("ch", () => { const s = new THREE.Shape(); [[-.09, -.2], [.0, -.2], [.12, 0], [.0, .2], [-.09, .2], [.03, 0]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const q = new THREE.ShapeGeometry(s); q.rotateX(-Math.PI / 2); return q; }), M.fl || (M.fl = new THREE.MeshBasicMaterial({ color: "#fffaf0", transparent: true, opacity: .92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), x, h * (1 - (x + .475) / .95) + .05, 0); f.rotation.z = -p; f.castShadow = false; }
  } else {
    // virage : entre par -x, sort par +z ; le centre du quart de tour est au coin (-.5, +.5)
    add(boite(.95, h - .012, .95, .1), m, 0, h / 2, 0);
    const q = (ge, ma, y) => { const o = add(ge, ma, -.475, y, .475); o.rotation.y = Math.PI / 2; return o; };
    q(geo("pi", () => secteur(.3, .7, .006, 0)), M.piste, h + .008).castShadow = false;
    q(geo("ba", () => secteur(.80, .87, .16, .025)), m, h + .16);
  }
  return g;
}
export const angle = r => -r * Math.PI / 2;

export class Scene {
  constructor(toile) {
    const r = this.r = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true, powerPreference: "low-power" });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
    const s = this.s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .42;
    this.cam = new THREE.OrthographicCamera(-5, 5, 5, -5, .1, 60); this.vers = new THREE.Vector3(1, 1.85, 1).normalize();
    s.add(new THREE.HemisphereLight("#fff1dc", "#6a4394", .8));
    const l = this.sol = new THREE.DirectionalLight("#ffe6c0", 3); l.position.set(8.5, 9.5, 2.2); l.castShadow = true; l.shadow.mapSize.set(1536, 1536); l.shadow.radius = 5; l.shadow.bias = -.0006; l.shadow.normalBias = .02; Object.assign(l.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 26 }); s.add(l);
    this.decor(); this.jeu = new THREE.Group(); s.add(this.jeu); this.aides = new THREE.Group(); s.add(this.aides);
    this.anims = new Set(); this.piles = new Map(); this.ray = new THREE.Raycaster(); this.t0 = performance.now(); this.sale = true; this.dern = 0;
    const tic = t => { requestAnimationFrame(tic); if (!document.hidden && toile.clientWidth) this.image(t); }; requestAnimationFrame(tic);
    new ResizeObserver(() => this.taille()).observe(toile);
  }
  decor() {
    const g = this.fond = new THREE.Group(), c = (N - 1) / 2, add = (ge, m, x, y, z) => { const o = new THREE.Mesh(ge, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    add(boite(N + .55, .42, N + .55, .16), M.cadre, c, -.31, c);
    // dalles ivoire légèrement en relief
    const d = new THREE.InstancedMesh(boite(.95, .12, .95, .05), mat("#ffffff", { clearcoat: .15, roughness: .55 }), N * N), m4 = new THREE.Matrix4(), co = new THREE.Color(); d.receiveShadow = true;
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) { const i = x * N + z; d.setMatrixAt(i, m4.makeTranslation(x, -.06, z)); d.setColorAt(i, co.set((x + z) % 2 ? "#fff1d8" : "#f6dfbb")); } g.add(d);
    // deux murs en planches : une planche = un cube de haut
    const lilas = ["#a884d6", "#9873cb"].map(c => mat(c, { roughness: .6, clearcoat: .15 }));
    for (let k = 0; k < 4; k++) { const y = k * 2 * H + H; add(boite(.24, 2 * H - .025, N + .02, .06), lilas[k % 2], -.65, y, c); add(boite(N + .02, 2 * H - .025, .24, .06), lilas[k % 2], c, y, -.65); }
    const top = 8 * H + .07; add(boite(.36, .16, N + .3, .08), M.cadre, -.65, top, c + .05); add(boite(N + .3, .16, .36, .08), M.cadre, c + .05, top, -.65); add(geo("pot", () => new THREE.CylinderGeometry(.24, .24, top + .3, 24)), M.cadre, -.65, top / 2 - .02, -.65); add(geo("bou", () => new THREE.SphereGeometry(.27, 24, 16)), M.demi, -.65, top + .2, -.65);
    this.s.add(g);
  }
  taille() { const e = this.r.domElement, w = e.clientWidth, h = e.clientHeight; if (!w || !h) return; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h, false);
    // la caméra cadre tout le plateau, quel que soit l'écran
    const cam = this.cam, pts = []; for (const x of [-.95, N - .1]) for (const z of [-.95, N - .1]) for (const y of [-.5, x < 0 || z < 0 ? 8 * H + .45 : 0]) pts.push(new THREE.Vector3(x, y, z));
    cam.position.copy(this.vers).multiplyScalar(25).add(new THREE.Vector3(2, 0, 2)); cam.lookAt(2, 0, 2); cam.updateMatrixWorld(); const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of pts) { p.applyMatrix4(inv); a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }
    const mx = (a + b) / 2, my = (c + d) / 2, W = (b - a) / 2 * 1.02, HH = (d - c) / 2 * 1.02, k = Math.max(W, HH * w / h); Object.assign(cam, { left: mx - k, right: mx + k, top: my + k * h / w, bottom: my - k * h / w }); cam.updateProjectionMatrix(); this.sale = true; this.ombre(); }
  ombre() { this.r.shadowMap.needsUpdate = true; this.sale = true; }
  // fait vivre une animation : f(progression 0→1), durée en secondes
  anime(dur, f, fin) { const a = { t: 0, dur: calme && dur < 1 ? .001 : dur, f, fin }; this.anims.add(a); return a; }
  image(t) {
    const dt = Math.min(.1, (t - (this.pt || t)) / 1000); this.pt = t; for (const a of [...this.anims]) { a.t += dt; const u = Math.min(1, a.t / a.dur); a.f(u, dt); this.ombre(); if (u >= 1) { this.anims.delete(a); a.fin && a.fin(); } }
    // au repos, 24 images par seconde suffisent au halo : la batterie respire
    if (!this.sale && !this.anims.size && (calme || t - this.dern < 40)) return; const s = (t - this.t0) / 1000;
    if (this.halo) { const k = calme ? .5 : .5 + .5 * Math.sin(s * 2.6); this.halo.scale.setScalar(1 + k * .1); this.halo.material.opacity = .9 - k * .45; }
    for (const l of this.lettres || []) if (!l.prise) { l.o.position.y = l.y + (calme ? 0 : Math.sin(s * 2 + l.i) * .05); }
    for (const o of this.aides.children) if (o.userData.bat) o.traverse(q => { if (q.material && q.material.transparent) q.material.opacity = .42 + .28 * Math.sin(s * 5); });
    this.r.render(this.s, this.cam); this.dern = t; this.sale = false;
  }
  vide(g) { while (g.children.length) g.remove(g.children[0]); }
  // ----- niveau -----
  niveau(niv) {
    this.vide(this.jeu); this.vide(this.aides); this.anims.clear(); this.piles.clear(); this.niv = niv; const J = this.jeu, add = (ge, m, x, y, z, o = J) => { const q = new THREE.Mesh(ge, m); q.position.set(x, y, z); o.add(q); return q; };
    // le trou et son halo turquoise
    const [tx, tz] = niv.trou, plat = q => { q.rotation.x = -Math.PI / 2; return q; };
    plat(add(geo("tr", () => new THREE.CircleGeometry(.33, 40)), M.noir || (M.noir = new THREE.MeshBasicMaterial({ color: "#1a0a2b" })), tx, .004, tz)); const an = plat(add(geo("to", () => new THREE.TorusGeometry(.36, .045, 12, 44)), M.rampe, tx, .012, tz)); an.receiveShadow = true;
    this.halo = plat(add(geo("ha", () => new THREE.RingGeometry(.4, .47, 44)), new THREE.MeshBasicMaterial({ color: "#19d8c5", transparent: true, depthWrite: false }), tx, .008, tz));
    // l'ouverture dans le mur
    const D = niv.depart, y = D.h * H + R, o = this.bouche = new THREE.Group(); if (D.mur === "x") { o.position.set(-.52, y, D.i); o.rotation.y = Math.PI / 2; } else o.position.set(D.i, y, -.52); J.add(o);
    add(geo("tr2", () => new THREE.CircleGeometry(.34, 40)), M.noir, 0, 0, .004, o); add(geo("to2", () => new THREE.TorusGeometry(.35, .07, 14, 44)), M.demi, 0, 0, .02, o).castShadow = true;
    const d = D.mur === "x" ? 0 : 1; this.bille = add(geo("bi", () => new THREE.SphereGeometry(R, 36, 24)), M.bille || (M.bille = this.matBille()), 0, 0, 0); this.bille.castShadow = true; this.origine = D.mur === "x" ? new THREE.Vector3(-.5, y, D.i) : new THREE.Vector3(D.i, y, -.5); this.dDep = d; this.reposeBille();
    // les lettres dorées
    this.lettres = (niv.lettres || []).map(([x, z, l], i) => { const q = new THREE.Mesh(boite(.58, .58, .14, .07), [...Array(4).fill(M.demi), this.face(l), M.demi]); q.quaternion.copy(this.regard()); q.castShadow = true; J.add(q); return { o: q, x, z, i, prise: false }; });
    this.pose(niv, {}, true); this.sale = true;
  }
  matBille() { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#ff5a8f"; x.fillRect(0, 0, 256, 128); x.fillStyle = "#ffffff"; x.fillRect(0, 50, 256, 28); x.fillStyle = "#ffd23f"; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(32 + i * 64, 64, 9, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshPhysicalMaterial({ map: t, roughness: .12, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.3 }); }
  face(l) { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#ffd23f"; x.fillRect(0, 0, 128, 128); x.fillStyle = "#4a2200"; x.font = "900 96px Nunito, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(l, 64, 71); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshPhysicalMaterial({ map: t, roughness: .35, clearcoat: .6 }); }
  regard() { const m = new THREE.Matrix4().lookAt(this.vers, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); return new THREE.Quaternion().setFromRotationMatrix(m); }
  reposeBille() { const b = this.bille; b.visible = true; b.scale.setScalar(1); b.position.copy(this.origine); b.quaternion.identity(); b.rotation.set(.4, this.dDep ? 0 : Math.PI / 2, .3); this.ombre(); }
  // met les pièces à l'image des piles ; « neuve » : la case qui vient de changer rebondit
  pose(niv, P, direct, neuve) {
    const vus = new Set(); for (const k in P) { const [x, z] = k.split(",").map(Number); let y = 0; P[k].forEach((p, i) => { const id = k + "/" + i; vus.add(id); let e = this.piles.get(id); if (e && (e.t !== p.t || e.fixe !== !!p.fixe)) { this.jeu.remove(e.o); e = null; }
      const y0 = y; if (!e) { const o = piece(p.t, p.fixe); o.position.set(x, y0, z); o.rotation.y = angle(p.r); this.jeu.add(o); e = { t: p.t, fixe: !!p.fixe, o, r: p.r }; this.piles.set(id, e); if (!direct && neuve === k) { o.position.y = y0 + .9; this.anime(.34, u => { const c = u < .55 ? 1 - (u / .55) ** 2 : 0, q = u < .55 ? 0 : Math.sin((u - .55) / .45 * Math.PI); o.position.y = y0 + .9 * c; o.scale.set(1 + q * .09, 1 - q * .14, 1 + q * .09); }, () => { o.position.y = y0; o.scale.setScalar(1); }); } }
      else if (e.r !== p.r) { const o = e.o, a = o.rotation.y; let f = angle(p.r); while (f - a > .1) f -= Math.PI * 2; while (f - a < -Math.PI * 1.6) f += Math.PI * 2; e.r = p.r; this.anime(.24, u => { const v = 1 - (1 - u) ** 3; o.rotation.y = a + (f - a) * v; o.position.y = y0 + Math.sin(u * Math.PI) * .16; }, () => { o.rotation.y = angle(p.r); o.position.y = y0; }); }
      e.o.userData = { k, x, z, i, h: y }; y += PIECES[p.t].h * H; }); }
    for (const [id, e] of this.piles) if (!vus.has(id)) { this.jeu.remove(e.o); this.piles.delete(id); }
    for (const l of this.lettres) { l.y = haut(P[cle(l.x, l.z)]) * H + .62; if (!l.prise) l.o.position.set(l.x, l.y, l.z); } this.ombre();
  }
  // ----- toucher -----
  vise(px, py) { const b = this.r.domElement.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((px - b.left) / b.width * 2 - 1, -(py - b.top) / b.height * 2 + 1), this.cam); }
  touche(px, py) { this.vise(px, py); const t = this.ray.intersectObjects([...this.piles.values()].map(e => e.o), true)[0]; if (t) { let o = t.object; while (o && !o.userData.k) o = o.parent; if (o) return { x: o.userData.x, z: o.userData.z, piece: true }; } const s = this.sol0(); return s && { ...s, piece: false }; }
  // une pièce en main : on vise le dessus de la case libre la plus proche du doigt, même à moitié cachée par un bloc
  touchePose(px, py, libres) { const b = this.r.domElement.getBoundingClientRect(), u = this.ecran(1, 0, 0), o = this.ecran(0, 0, 0), max = Math.hypot(u[0] - o[0], u[1] - o[1]) * .62; let m = null; for (const [x, h, z] of libres) { const [a, c] = this.ecran(x, h * H, z), d = Math.hypot(a - px + b.left, (c - py + b.top) * 1.15); if (d < max && (!m || d < m.d)) m = { x, z, d, piece: false }; } return m || this.touche(px, py); }
  sol0() { const p = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (!p) return null; const x = Math.round(p.x), z = Math.round(p.z); return dedans(x, z) ? { x, z } : null; }
  ecran(x, h, z) { const v = new THREE.Vector3(x, h, z).project(this.cam), e = this.r.domElement; return [(v.x + 1) / 2 * e.clientWidth, (1 - v.y) / 2 * e.clientHeight]; }
  // ----- aides : cases vertes, fantôme, contour -----
  marque(liste) { for (const o of [...this.aides.children]) if (o.userData.m) this.aides.remove(o); const m = M.ok || (M.ok = new THREE.MeshBasicMaterial({ color: "#1fb56a", transparent: true, opacity: .62, depthWrite: false, depthTest: false })); for (const [x, y, z] of liste) { const o = new THREE.Mesh(geo("ma", () => { const g = new THREE.RingGeometry(.2, .34, 4, 1, Math.PI / 4); g.rotateX(-Math.PI / 2); return g; }), m); o.position.set(x, y * H + .03, z); o.userData.m = 1; o.renderOrder = 5; this.aides.add(o); } this.sale = true; }
  fantome(f) { for (const o of [...this.aides.children]) if (o.userData.f) this.aides.remove(o); if (f) { const o = piece(f.t); const m = new THREE.MeshPhysicalMaterial({ color: f.coul, transparent: true, opacity: .6, roughness: .5, depthWrite: true }); o.traverse(q => { if (q.isMesh) { q.material = m; q.castShadow = false; } }); o.position.set(f.x, f.y * H + .01, f.z); o.rotation.y = angle(f.r); o.userData = { f: 1, bat: f.bat }; this.aides.add(o); } this.sale = true; }
  // la pièce choisie a un contour (jaune : choisie, rouge : à enlever)
  eclaire(k, i, c) { if (this.cont) { this.cont.parent && this.cont.parent.remove(this.cont); this.cont = null; } const e = k && this.piles.get(k + "/" + i); if (e) { const o = e.o.children[0], b = PIECES[e.t].h * H, m = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide })), pl = PIECES[e.t].forme === "pente"; m.scale.set(1.13, 1 + .13 / b, 1.13); m.position.set(0, pl ? -.065 : o.position.y, 0); m.userData.contour = 1; e.o.add(m); this.cont = m; if (c !== "#ffd23f") e.o.children.forEach(q => { if (q !== m && q.material === M[e.t]) { q.material = q.material.clone(); q.material.color.set(c); e.rouge = 1; } }); } for (const [id, f] of this.piles) if (f.rouge && (id !== k + "/" + i || c === "#ffd23f")) { f.rouge = 0; f.o.children.forEach(q => { if (q.material.color && !Object.values(M).includes(q.material) && !q.userData.contour) q.material = M[f.t]; }); } this.sale = true; }
  // ----- la bille roule : on suit pas à pas la liste donnée par le moteur -----
  roule(res, ev) {
    const b = this.bille, fin = p => new THREE.Vector3(...p), avant = new THREE.Vector3(), axe = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), va = (p, r = true) => { avant.copy(b.position); b.position.copy(p); const m = p.clone().sub(avant), l = m.length(); if (r && l > 1e-5) { axe.crossVectors(up, m).normalize(); b.quaternion.premultiply(q.setFromAxisAngle(axe, l / R)); } };
    const pas = res.pas, p0 = this.origine.clone(), d0 = DIR[this.dDep]; let i = -1; const T = this.jeton = {};
    const tour = () => { if (T !== this.jeton) return; i++; if (i >= pas.length) return this.arrivee(res, va, ev, T); const s = pas[i], a = DIR[s.d], y0 = s.h * H + R, y1 = s.hs * H + R, e = [s.x - a[0] / 2, s.z - a[1] / 2]; ev.pas && ev.pas(s, pas[i + 1], i); let lu = false;
      this.anime(s.t, u => { if (T !== this.jeton) return; if (u > .4 && !lu && s.lettre !== undefined) { lu = true; this.prend(s.lettre, s.bonne); ev.lettre && ev.lettre(s.lettre, s.bonne); }
        if (s.forme === "virage") { const o = DIR[s.ds], cx = e[0] + o[0] / 2, cz = e[1] + o[1] / 2, w = u * Math.PI / 2; va(fin([cx - o[0] / 2 * Math.cos(w) + a[0] / 2 * Math.sin(w), y0, cz - o[1] / 2 * Math.cos(w) + a[1] / 2 * Math.sin(w)])); }
        else { const pente = s.forme === "pente" ? (Math.hypot(1, y0 - y1) - 1) * R * 1.4 : 0; va(fin([e[0] + a[0] * u, y0 + (y1 - y0) * u + pente * Math.sin(u * Math.PI), e[1] + a[1] * u])); } }, tour); };
    // la bille sort de sa cachette, hésite, puis part
    this.anime(.32, u => { const k = Math.sin(u * Math.PI) * -.08; b.position.set(p0.x + d0[0] * k, p0.y, p0.z + d0[1] * k); }, tour);
  }
  prend(i, bonne) { const l = this.lettres[i]; if (!l || l.prise) return; const y = l.o.position.y; if (!bonne) { this.anime(.4, u => { l.o.position.x = l.x + Math.sin(u * 25) * .07 * (1 - u); }); return; } l.prise = true; this.anime(.5, u => { l.o.position.y = y + u * 1.2; l.o.scale.setScalar(1 + Math.sin(u * 3) * .3 - u * .9); }, () => { l.o.visible = false; }); }
  rendLettres() { for (const l of this.lettres) { l.prise = false; l.o.visible = true; l.o.scale.setScalar(1); l.o.position.set(l.x, l.y, l.z); } }
  arrivee(res, va, ev, T) {
    const b = this.bille, { x, z, d, h, v } = res.arret, a = DIR[d], y = h * H + R, ex = x - a[0] / 2, ez = z - a[1] / 2, vif = () => T === this.jeton;
    if (res.ok) return this.anime(.55 / v, u => vif() && va(new THREE.Vector3(ex + a[0] / 2 * u, y, ez + a[1] / 2 * u)), () => { ev.trou && ev.trou(); this.anime(.42, u => { if (!vif()) return; const w = u * 7; b.position.set(x + Math.cos(w) * .1 * (1 - u), y - u * u * .75, z + Math.sin(w) * .1 * (1 - u)); b.scale.setScalar(1 - u * .5); }, () => { if (!vif()) return; b.visible = false; this.ombre(); ev.fin(); }); });
    if (res.raison === "lettres") return this.anime(.55 / v, u => vif() && va(new THREE.Vector3(ex + a[0] / 2 * u, y + Math.sin(u * 3.1) * .08, ez + a[1] / 2 * u)), () => vif() && ev.fin());
    if (res.raison === "boucle") return this.casse(ev, vif);
    if (res.raison === "chute" || res.raison === "bord") { // elle roule dans le vide, puis tombe
      const bas = res.raison === "bord" ? -2.2 : res.arret.bas * H + R, g = 9, tC = Math.sqrt(2 * Math.max(.02, y - bas) / g), av = Math.min(.5 / v, .16); return this.anime(av + tC, u => { if (!vif()) return; const t = u * (av + tC), f = Math.max(0, t - av * .6); va(new THREE.Vector3(ex + a[0] * Math.min(.62, v * t * .8), Math.max(bas, y - g / 2 * f * f), ez + a[1] * Math.min(.62, v * t * .8))); }, () => vif() && this.casse(ev, vif)); }
    // choc : contre un bloc, un mur ou le mauvais côté d'une pièce
    const r = R * .9; this.casse(ev, vif, new THREE.Vector3(ex - a[0] * r, y, ez - a[1] * r));
  }
  casse(ev, vif, p) {
    const b = this.bille; if (p) b.position.copy(p); ev.casse && ev.casse();
    this.anime(.13, u => { b.scale.set(1 + u * .25, 1 - u * .3, 1 + u * .25); }, () => { if (!vif()) return; b.visible = false; const mm = [M.eclat1 || (M.eclat1 = mat("#ff5a8f")), M.creme, M.demi], E = []; for (let i = 0; i < 18; i++) { const o = new THREE.Mesh(geo("ec" + i % 3, () => new THREE.TetrahedronGeometry(.07 + i % 3 * .025)), mm[i % 3]), w = i * 2.4; o.position.copy(b.position); o.castShadow = true; this.jeu.add(o); E.push({ o, vx: Math.cos(w) * (.8 + i % 4 * .45), vz: Math.sin(w) * (.8 + i % 5 * .35), vy: 1.6 + i % 6 * .45 }); }
      this.anime(.95, (u, dt) => { for (const e of E) { e.vy -= 9 * dt; e.o.position.x += e.vx * dt; e.o.position.y += e.vy * dt; e.o.position.z += e.vz * dt; if (e.o.position.y < .05 && dedans(Math.round(e.o.position.x), Math.round(e.o.position.z))) { e.o.position.y = .05; e.vy *= -.35; e.vx *= .6; e.vz *= .6; } e.o.rotation.x += 9 * dt; e.o.rotation.y += 7 * dt; e.o.scale.setScalar(u > .65 ? (1 - u) / .35 : 1); } }, () => { E.forEach(e => this.jeu.remove(e.o)); if (vif()) ev.fin(); }); });
  }
  arrete() { this.jeton = null; }
  // vignettes de l'inventaire : les vraies pièces, photographiées une fois
  vignettes(types, px = 160) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(px, px, false); r.toneMapping = THREE.NeutralToneMapping; const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .6; s.add(new THREE.HemisphereLight("#fff4e0", "#7a4fa0", 1.2)); const l = new THREE.DirectionalLight("#ffe9c8", 2.4); l.position.set(5, 8, 2); s.add(l); const c = new THREE.OrthographicCamera(-.86, .86, .86, -.86, .1, 30), O = {}; for (const t of types) { const o = piece(t), y = PIECES[t].h * H / 2; s.add(o); c.position.copy(this.vers).multiplyScalar(10).add(new THREE.Vector3(0, y, 0)); c.lookAt(0, y, 0); r.render(s, c); O[t] = r.domElement.toDataURL("image/png"); s.remove(o); } r.dispose(); r.forceContextLoss(); return O; }
}
