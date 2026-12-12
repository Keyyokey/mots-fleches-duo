// 12/12 : la route /api/p/push répond bien (elle était refusée par la liste des routes du serveur : 404 → abonnement impossible)
const U = process.env.U || "http://localhost:3999";
(async () => {
  const r = await fetch(U + "/api/p/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "cle" }) });
  const j = await r.json().catch(() => null), ok = !!j && (r.status === 200 ? typeof j.cle === "string" : r.status === 503);
  console.log((ok ? "✅ " : "❌ ") + "/api/p/push répond en JSON (" + r.status + ")"); process.exit(ok ? 0 : 1);
})().catch(e => { console.log("❌ " + e.message); process.exit(1); });
