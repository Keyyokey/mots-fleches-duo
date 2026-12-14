// 14/12 (Juvenal, iPhone) : une page ouverte avant une mise en ligne redemande d'anciens fichiers hachés → le serveur sert la version actuelle
const U = process.env.U || "http://localhost:3999";
const fs = require("fs"), path = require("path");
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
(async () => {
  const d = path.join(__dirname, "..", "..", "public", "d"), css = fs.readdirSync(d).find(f => /^appli-[0-9a-f]{10}\.css$/.test(f)), js = fs.readdirSync(d).find(f => /^appli-[0-9a-f]{10}\.js$/.test(f));
  const r1 = await fetch(U + "/d/appli-0000000000.css"), t1 = await r1.text();
  ok(r1.status === 200 && /text\/css/.test(r1.headers.get("content-type")) && t1 === fs.readFileSync(path.join(d, css), "utf8"), "ancien style de l'appli → style actuel");
  ok(r1.headers.get("cache-control") === "no-cache", "cette réponse de secours n'est pas mise en cache");
  const r2 = await fetch(U + "/d/appli-0000000000.js"); ok(r2.status === 200 && (await r2.text()) === fs.readFileSync(path.join(d, js), "utf8"), "ancien code de l'appli → code actuel");
  const r3 = await fetch(U + "/d/inexistant-0000000000.js"); ok(r3.status === 404, "un fichier qui n'a jamais existé reste introuvable");
  console.log("----\n" + (n - ko) + "/" + n); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
