// 26/12 : Mot libre dans l'historique, même après le plafond du jour et même perdu. Même lancement que mot_libre.js
const U = process.env.U || "http://localhost:3999", ML = require("../../motlibre")({ KEY: process.env.ADMIN_KEY || "test1234567890abcdef" }); let ko = 0; const ok = (c, m) => { if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const ip = () => "10.8." + Math.floor(Math.random() * 250) + "." + Math.floor(Math.random() * 250), api = async (r, b) => (await fetch(U + "/api/p/" + r, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip() }, body: JSON.stringify(b) })).json();
(async () => {
  const A = { name: "MH" + Math.floor(Math.random() * 90000 + 10000) }; A.token = (await api("create", { name: A.name, pin: "2468" })).token; let der;
  for (let i = 0; i < 16; i++) { const r = await api("ml", { op: "new", mode: "libre", len: 9, ...A }); der = await api("ml", { op: "essai", tok: r.tok, g: ML.peek(r.tok).w, ...A }); }
  ok(der.ok && !der.gained, "plafond du jour atteint : le dernier mot ne rapporte plus rien (" + der.today + ")");
  const p = await api("ml", { op: "new", mode: "libre", len: 6, ...A }), f = await api("ml", { op: "fin", tok: p.tok, ...A }); await api("ml", { op: "fin", tok: p.tok, ...A }); ok(f.done && !f.ok, "un mot perdu");
  const c = (await api("fiche", { qui: A.name })).jx; ok(c.length === 1 && c[0].k === 17 && c[0].f === 16 && c[0].t0 && c[0].pts > 0, "une ligne : " + JSON.stringify(c));
  console.log(ko ? ko + " raté(s)" : "TOUT EST BON"); process.exit(ko ? 1 : 0);
})();
