// 28/12 : course de Mot libre ; si un joueur diffuse (live: 1), 6 lettres au plus, mêmes mots pour les deux
const U = process.env.URL_SITE || "http://localhost:3999"; let ko = 0; const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) ko++; };
const post = (x, o) => fetch(U + "/api/p/" + x, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) }).then(r => r.json()), ml = (j, o) => fetch(U + "/api/p/mlp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: j.name, token: j.token, ...o }) }).then(r => r.json());
(async () => {
  const A = await post("create", { name: "CA" + (Math.random() * 9e4 + 1e4 | 0), pin: "1234" }), B = await post("create", { name: "CB" + (Math.random() * 9e4 + 1e4 | 0), pin: "1234" });
  let c = await ml(A, { op: "cnew" }); ok(c.moi.longueurs.join() === "4,5,6,7,8,9", "hors live : 4 à 9 lettres"); let b = await ml(B, { op: "cjoin", code: c.code }); ok(b.moi.longueurs.join() === "4,5,6,7,8,9", "hors live : l'adversaire pareil");
  c = await ml(A, { op: "cnew" }); const p0 = c.moi.premiere; b = await ml(B, { op: "cjoin", code: c.code, live: 1 }); ok(b.moi.longueurs.join() === "4,5,6,4,5,6" && b.moi.premiere === p0, "l'invité diffuse : 6 lettres au plus, 1er mot gardé");
  let a = await ml(A, { op: "cget", code: c.code }); ok(a.moi.longueurs.join() === "4,5,6,4,5,6", "les deux ont les mêmes marches"); a = await ml(A, { op: "cget", code: c.code, live: 1 }); ok(a.moi.longueurs.join() === "4,5,6,4,5,6", "stable aux appels suivants");
  c = await ml(A, { op: "cnew", live: 1 }); ok(c.moi.longueurs.join() === "4,5,6,4,5,6", "l'hôte diffuse : 6 lettres au plus");
  process.exit(ko ? 1 : 0);
})();
