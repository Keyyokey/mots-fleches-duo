// ---------- croix de fermeture sur chaque fenêtre ; décor de saison ----------
// 28/11 (style D) : les icônes « verre » sont retirées ; une seule famille d'icônes, au trait, gérée par public/d/icons.js
(function(){
// décor du moment : la saison du calendrier français (équinoxes et solstices, heure de Paris ; source : icalendrier.fr)
const SAISONS=[["2025-12-21T16:03","hiver"],["2026-03-20T15:45","printemps"],["2026-06-21T10:24","ete"],["2026-09-23T02:05","automne"],["2026-12-21T21:50","hiver"],
  ["2027-03-20T21:24","printemps"],["2027-06-21T16:10","ete"],["2027-09-23T08:01","automne"],["2027-12-22T03:42","hiver"],
  ["2028-03-20T03:17","printemps"],["2028-06-20T22:01","ete"],["2028-09-22T13:45","automne"],["2028-12-21T09:19","hiver"],
  ["2029-03-20T09:01","printemps"],["2029-06-21T03:48","ete"],["2029-09-22T19:38","automne"],["2029-12-21T15:13","hiver"],
  ["2030-03-20T14:51","printemps"],["2030-06-21T09:31","ete"],["2030-09-23T01:26","automne"],["2030-12-21T21:09","hiver"]];
const SAISON=(()=>{const now=new Date();let cur=null;for(const [d,k] of SAISONS){if(new Date(d+"+01:00")<=now)cur=k}
  if(!cur){const md=(now.getMonth()+1)*100+now.getDate();cur=md>=1221||md<320?"hiver":md<621?"printemps":md<923?"ete":"automne"}return cur})();
try{document.documentElement.dataset.saison=SAISON;if(!document.getElementById("saison-css")){const st=document.createElement("style");st.id="saison-css";st.textContent=
  'html[data-saison=hiver] .b1{background:#7dd3fc}html[data-saison=hiver] .b2{background:#a5b4fc}html[data-saison=hiver] .b3{background:#e0f2fe}'
  +'html[data-saison=printemps] .b1{background:#4ade80}html[data-saison=printemps] .b2{background:#f472b6}html[data-saison=printemps] .b3{background:#fde047}'
  +'html[data-saison=ete] .b1{background:#22d3ee}html[data-saison=ete] .b2{background:#fbbf24}html[data-saison=ete] .b3{background:#fb923c}'
  +'html[data-saison=automne] .b1{background:#f97316}html[data-saison=automne] .b2{background:#b45309}html[data-saison=automne] .b3{background:#dc2626}';document.head.appendChild(st)}}catch(e){}

// croix de fermeture : ferme la fenêtre et laisse voir la page floutée derrière
// 26/11 : pas de croix quand la fenêtre a déjà un bouton qui la ferme (Fermer, Annuler, Continuer à jouer) : un seul moyen par action
const CLOSE_RE=/^(Fermer|Annuler|Continuer à jouer)$/;
function cross(ov){const sh=ov.querySelector(".sheet");if(!sh||sh.querySelector(":scope>.xbtn"))return;if([...sh.querySelectorAll("button")].some(b=>CLOSE_RE.test(b.textContent.trim())))return;const b=document.createElement("button");b.className="xbtn";b.type="button";b.setAttribute("aria-label","Fermer");b.title="Fermer";
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  b.onclick=e=>{e.stopPropagation();const stay=ov.querySelector("#lvStay");if(stay){stay.click();return}ov.classList.remove("on");document.dispatchEvent(new CustomEvent("fl-closed",{detail:ov.id}))};sh.prepend(b)}
// 28/11 (style D) : Pop dans les fenêtres de fin — il saute de joie, ou il a l'air perdu quand la partie est perdue ou arrêtée
const POPJ="/d/pop-saut-097d07117c.webp",POPP="/d/pop-perdu-b4dd8a59b8.webp";
const LOSE=/arrêtée|Robot Pop gagne|n'est pas arrivé|n'existe plus|[Pp]erdu|[Tt]emps écoulé|Dommage|Pas cette fois/;
function popIn(sh,txt){if(!sh)return;let im=sh.querySelector(":scope>img.dpop");const src=LOSE.test(txt||"")?POPP:POPJ;
  if(!im){im=document.createElement("img");im.className="dpop";im.alt="";im.setAttribute("aria-hidden","true");im.decoding="async";sh.prepend(im)}
  if(im.getAttribute("src")!==src)im.setAttribute("src",src)}
function popEnd(){const w=document.getElementById("endWin");if(w&&w.classList.contains("on")){popIn(w.querySelector(".sheet"),(document.getElementById("endT")||{}).textContent);champEnd(w.querySelector(".sheet"))}}
/* 29/11 (Juvenal : « le classement général doit avoir un gros impact ») : en fin de partie, le champion du moment et ta place.
   Une seule demande au serveur par ouverture de la fenêtre ; la ligne se place sous le titre. */
let champAt=0;function champEnd(sh){if(!sh||sh.querySelector(".dchamp")||Date.now()-champAt<4000)return;champAt=Date.now();
  let me=null;try{me=JSON.parse(localStorage.getItem("fl-me")||"null")}catch(e){}
  fetch("/api/p/champ",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(me&&me.name?{name:me.name}:{})}).then(r=>r.json()).then(r=>{
    if(!r||!r.champion||sh.querySelector(".dchamp"))return;const N="\u00a0",e=document.createElement("div");e.className="dchamp";
    const c=r.champion,moi=r.me,esc=v=>String(v).replace(/[&<>"]/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[x]);
    e.innerHTML="<span>👑 Champion du moment"+N+": <b>"+esc(c.name)+"</b> ("+Math.round(c.pts)+N+"pts)</span>"+(moi?(moi.rank===1?"<span>C'est toi"+N+"! Défends ta place.</span>":"<span>Tu es <b>"+moi.rank+"e</b>"+(r.devant?" · encore <b>"+r.ecart+N+"pts</b> pour dépasser "+esc(r.devant.name):"")+"</span>"):"");
    const t=document.getElementById("endT");if(t&&t.parentNode===sh)t.after(e);else sh.prepend(e)}).catch(()=>{})}
function scan(){document.querySelectorAll(".overlay").forEach(cross);popEnd()}
let busy=false;const utile=ms=>ms.some(m=>m.type==="characterData"||(m.type==="childList"&&[...m.addedNodes].some(n=>n.nodeType!==1||n.firstChild))||(m.target.classList&&(m.target.classList.contains("overlay")||m.target.id==="endWin")));   // 28/11 : un changement de classe ailleurs (bulles des jeux) ne relance plus la recherche
const mo=new MutationObserver(ms=>{if(busy||!utile(ms))return;busy=true;requestAnimationFrame(()=>{mo.disconnect();try{scan()}finally{busy=false;mo.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["class"]})}})});
const st=document.createElement("style");st.textContent=".bico{display:inline-flex;width:1.35em;height:1.35em;vertical-align:-.32em;margin-right:.3em;flex:none}.bico svg{width:100%;height:100%;display:block}"
  +".bico.only{margin-right:0}h3 .bico{width:1.45em;height:1.45em;vertical-align:-.36em}"
  +".overlay .sheet{position:relative}.xbtn{position:absolute;top:10px;right:10px;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;padding:0;cursor:pointer;color:inherit;"
  +"background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 4px 12px rgba(0,0,0,.18);transition:transform .15s,background .2s;z-index:2}"
  +".xbtn:hover{transform:scale(1.08);background:rgba(255,255,255,.22)}.xbtn svg{width:16px;height:16px}"
  +"[data-theme=light] .xbtn{background:rgba(255,255,255,.7);border-color:rgba(15,25,40,.12);color:#1b2433}";
document.head.appendChild(st);
const go=()=>{scan();mo.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["class"]})};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();
})();
