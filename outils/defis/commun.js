// ===== 24/12 : partie commune aux pages des défis du jour (Libère Pop, La Ronde) =====
// La page donne JEU = { id, res(résultat) → texte, indice(n) → texte, vignette(j) → dessin de la carte du jour }, NIV, et les fonctions
// duJour(n), niveau(n), lance(def), scene() (tutoriel, TUTO[étape][0] = texte), ouvreLien(#…) ; elle finit par demarre().
const SITE="https://motipop.fr",paris=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Paris"});
// l'ordre des défis du jour ; clé = carnet de l'appareil, deb = jour du défi n° 1
const DEFIS=[{id:"md",nom:"Mot du jour",page:"/appli#motdujour"},{id:"lp",nom:"Libère Pop",page:"/libere-pop",route:"liberepop",cle:"pop",deb:Date.UTC(2026,11,22)},{id:"lr",nom:"La Ronde",page:"/la-ronde",route:"laronde",cle:"ronde",deb:Date.UTC(2026,11,24)},{id:"bp",nom:"Bille Pop",page:"/bille-pop",route:"billepop",cle:"bille",deb:Date.UTC(2026,11,26)}];
Object.assign(JEU,DEFIS.find(d=>d.id===JEU.id));
const MOI=(()=>{try{const m=JSON.parse(localStorage.getItem("fl-me"));return m&&m.name&&m.token&&!m.guest?m:null}catch(e){return null}})();
const api=async(op,x={})=>{const r=await fetch("/api/p/"+JEU.route,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op,...(MOI?{name:MOI.name,token:MOI.token}:{}),...x})});if(!r.ok)throw Error(r.status);return r.json()};
const $=i=>document.getElementById(i),DIF=["Facile","Moyen","Difficile"],C=100;
const lit=(k,d)=>{try{return JSON.parse(localStorage.getItem("mp-"+JEU.cle+"-"+k))??d}catch(e){return d}},ecrit=(k,v)=>{try{localStorage.setItem("mp-"+JEU.cle+"-"+k,JSON.stringify(v))}catch(e){}};
// id -> {c: meilleur résultat, e: étoiles} ; un carnet par pseudo, celui d'invité rejoint le premier pseudo connecté
const CLE=MOI?"faits:"+MOI.name:"faits";let faits=lit(CLE,{});
const joint=o=>{for(const k in o){const a=faits[k],b=o[k];faits[k]=a?{c:Math.min(a.c,b.c),e:Math.max(a.e,b.e)}:b}ecrit(CLE,faits)};
if(MOI){const inv=lit("faits",{});if(Object.keys(inv).length)joint(inv)}
async function sync(){if(!MOI)return;
 const e=[],c=[],j={};for(let i=1;i<=100;i++){const f=faits["n"+i];e.push(f?f.e:0);c.push(f?f.c:0)}Object.keys(faits).filter(k=>k[0]==="j").sort((a,b)=>b.slice(1)-a.slice(1)).slice(0,60).forEach(k=>j[k.slice(1)]=[faits[k].c,faits[k].e]);
 try{const r=await api("sync",{e:e.join(""),c:c.join(","),j});if(r.invite)return;const o={},t=r.c.split(",");[...r.e].forEach((v,i)=>{if(+v)o["n"+(i+1)]={c:+t[i]||1,e:+v}});for(const k in r.j)o["j"+k]={c:r.j[k][0],e:r.j[k][1]};joint(o);ecrit("faits",{});if(!$("accueil").hidden)accueil(true);else if(G&&G.def.jour===numAuj()&&faits[G.def.id]&&!G.hist.length&&$("tuto").hidden)accueil()}catch(e){}}
// --- défi du jour : le même pour tous, plus dur en fin de semaine
const numero=deb=>Math.round((Date.parse(paris())-deb)/864e5)+1,numAuj=()=>numero(JEU.deb),PALIER=[2,0,0,1,1,1,2];
const dateDe=n=>new Date(JEU.deb+(n-1)*864e5),fr=(n,o)=>dateDe(n).toLocaleDateString("fr-FR",{timeZone:"UTC",...o});
function infoJour(n){const k=PALIER[dateDe(n).getUTCDay()];let r=0;for(let i=1;i<n;i++)if(PALIER[dateDe(i).getUTCDay()]===k)r++;return{id:"j"+n,k,r,titre:"Défi n° "+n,sous:fr(n,{day:"numeric",month:"long"})+", "+DIF[k].toLowerCase(),jour:n}}
// ce qu'on propose après : le prochain défi du jour pas encore fait, sinon Mot libre
const defiFait=d=>{try{return d.id==="md"?localStorage.getItem("mp-md-jour")===paris():!!JSON.parse(localStorage.getItem("mp-"+d.cle+"-faits"+(MOI?":"+MOI.name:""))||"{}")["j"+numero(d.deb)]}catch(e){return false}};
function suivant(){const i=DEFIS.findIndex(d=>d.id===JEU.id),d=[...DEFIS.slice(i+1),...DEFIS.slice(0,i)].find(d=>!defiFait(d));return d?["Défi suivant : "+d.nom,d.page]:["Nouveau jeu : Mot libre","/appli#jeu/ml"]}
// --- sons doux
let ac;const son=(f,d=.12,v=.05,q=0)=>{try{ac=ac||new(window.AudioContext||webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+q;o.type="sine";o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)}catch(e){}};
// --- dessins : étoile, visage et planche de Pop
const etoile=(ok,s="")=>`<svg viewBox="0 0 24 24" ${s}><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5L2.5 9.4l6.6-.9z" fill="${ok?"#ffd23f":"#7d5b99"}" stroke="${ok?"#c79a00":"#65457f"}" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
const visage=joie=>`<g fill="#ff9d7a" opacity=".6"><circle cx="50" cy="60" r="9"/><circle cx="138" cy="60" r="9"/></g><g class="yeux"><g class="regard"><g fill="#3a1c10"><circle cx="70" cy="42" r="10"/><circle cx="118" cy="42" r="10"/></g><g fill="#fff"><circle cx="73" cy="38" r="3.5"/><circle cx="121" cy="38" r="3.5"/></g></g></g>${joie?'<path d="M74 58h40q-2 22-20 22t-20-22z" fill="#8f2d2d" stroke="#3a1c10" stroke-width="5" stroke-linejoin="round"/>':'<path d="M76 60q18 18 36 0" fill="none" stroke="#3a1c10" stroke-width="6" stroke-linecap="round"/>'}`;
const planche=joie=>`<rect x="6" y="8" width="188" height="88" rx="20" fill="#c98a45"/><rect x="6" y="4" width="188" height="82" rx="20" fill="#ffd9a0"/><rect x="18" y="11" width="164" height="10" rx="5" fill="#fff" opacity=".3"/>${visage(joie)}`;
const CONF=["#2ec4b6","#9a6cf0","#ffd23f","#ffd9a0"];
function confettis(){if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;for(let i=0;i<44;i++){const c=document.createElement("i");c.className="conf";c.style.cssText=`left:${Math.random()*100}%;background:${CONF[i%4]};--x:${Math.random()*160-80}px;--r:${Math.random()*900-450}deg;--d:${1.6+Math.random()*1.4}s;--q:${Math.random()*.5}s`;document.body.append(c);setTimeout(()=>c.remove(),3700)}}
const echap=t=>String(t).replace(/[&<>"]/g,c=>"&#"+c.charCodeAt(0)+";");
const lignes=(l,max)=>l.top.slice(0,max).map((x,i)=>`<div class="${MOI&&x.name===MOI.name?"moi":""}"><i>${i+1}</i><b>${echap(x.name)}</b><span>${JEU.res(x.c)}${x.a?JEU.indice(x.a):""}</span></div>`).join("")+(l.moi&&l.moi.rang>max?`<div class="moi"><i>${l.moi.rang}</i><b>${echap(l.moi.name)}</b><span>${JEU.res(l.moi.c)}${l.moi.a?JEU.indice(l.moi.a):""}</span></div>`:"");
async function donne(t){if(navigator.share&&matchMedia("(pointer:coarse)").matches){try{await navigator.share({text:t});$("fCopie").hidden=true;return}catch(e){if(e.name==="AbortError")return}}try{await navigator.clipboard.writeText(t);$("fAmi").textContent="Copié, envoie-le !"}catch(e){$("fCopie").textContent=t;$("fCopie").hidden=false}}
function boite(titre,txt,et){$("fPop").innerHTML=planche(true);$("fTitre").textContent=titre;$("fTxt").textContent=txt;$("et").hidden=!et;$("et").innerHTML=et?[1,2,3].map(i=>etoile(i<=et,`style="animation-delay:${i*.15}s"`)).join(""):"";$("fCopie").hidden=$("fPts").hidden=$("fClt").hidden=$("fNiv").hidden=true;$("fAmi").hidden=$("fRe").hidden=false;$("fRe").textContent="Rejouer";$("fAmi").textContent="Défier un ami";$("fInsc").hidden=true;$("fSuite").className="or";$("fin").className="";$("fPlus").hidden=false;$("fin").hidden=false;$("fSuite").focus({preventScroll:true})}
// fin de partie : { def, et: étoiles, c: résultat, titre, txt, envoi: ce qu'on envoie au serveur, partage: texte pour un ami }
function bravo({def,et,c,titre,txt,envoi,partage}){const a=faits[def.id];if(!def.ami){faits[def.id]={c:a?Math.min(a.c,c):c,e:Math.max(a?a.e:0,et)};ecrit(CLE,faits)}
 [523,659,784].slice(0,et).forEach((f,i)=>son(f,.35,.06,.15+i*.15));boite(titre,txt,et);confettis();
 const suiv=def.num&&def.num<100,auj=def.jour===numAuj(),[nom,url]=suivant();$("fSuite").textContent=suiv?"Niveau suivant":auj?nom:"Les 100 niveaux";$("fSuite").onclick=()=>suiv?lance(niveau(def.num+1)):auj?location.href=url:accueil();$("fNiv").hidden=!suiv&&!auj;$("fNiv").onclick=()=>accueil();$("fRe").onclick=()=>lance(def);$("fAmi").onclick=()=>donne(partage);
 // 29/12 (Juvenal) : défi du jour fini → « S'inscrire » et « Défi suivant » pour un invité, « Défi suivant » seul pour un inscrit
 if(auj){$("fPlus").hidden=true;$("fin").className="jour";if(!MOI){$("fInsc").hidden=false;$("fSuite").className="deux"}}
 if(!def.ami&&envoi){const P=G;api("fin",{id:def.id,...envoi}).then(r=>{if(G!==P||$("fin").hidden)return;if(r.gain){$("fPts").innerHTML=`<b>+${Math.round(r.gain)||1} point${r.gain>=1.5?"s":""}</b>${r.invite?' gardé'+(r.gain>=1.5?"s":"")+(auj?"":'. <a href="/appli#profil">Crée ton pseudo</a> pour entrer au classement.'):""}`;$("fPts").hidden=false}if(r.jour&&r.jour.top.length){$("fClt").innerHTML=lignes(r.jour,3);$("fClt").hidden=false}}).catch(()=>{})}}
// --- tutoriel : trois petites scènes jouées par un doigt
let tJ=0,tE=0;const dort=ms=>new Promise(r=>setTimeout(r,ms)),fixe=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;
const etoilesT=()=>[0,1,2].map(k=>`<g transform="translate(${105+k*140},${k===1?205:235}) scale(5)"><g class="sEt" style="animation-delay:${k*.18}s">${etoile(1).replace(/<\/?svg[^>]*>/g,"")}</g></g>`).join("");
function etape(n){tE=n;$("tTxt").textContent=TUTO[n][0];[...$("tPts").children].forEach((p,i)=>p.className=i===n?"on":"");$("tSuite").textContent=n<2?"Suivant":"Jouer";scene()}
function tuto(){$("tuto").hidden=false;etape(0);$("tSuite").focus({preventScroll:true})}
$("tSuite").onclick=()=>{if(tE<2)return etape(tE+1);tJ++;$("tuto").hidden=true;ecrit("tuto",1);if(G&&!G.hist.length)arrive()};$("tutoB").onclick=tuto;
// --- accueil
function accueil(garde){G=T=null;$("jeu").hidden=$("fin").hidden=true;$("accueil").hidden=false;const a=numAuj(),j=duJour(a),f=faits[j.id];$("date").textContent=fr(a,{weekday:"long",day:"numeric",month:"long"});
 let s=0,n=faits["j"+a]?a:a-1;while(faits["j"+n]){s++;n--}$("serie").textContent=s;$("serieT").textContent=s>1?"jours de suite":"jour de suite";
 $("jour").className=f?"fait":"";$("jour").innerHTML=`${JEU.vignette(j)}<span class="bas"><span><b>Défi du jour</b><small>${j.titre.slice(5)}, ${j.sous.split(", ")[1]}</small></span><span class="go">${f?JEU.res(f.c):"Jouer"}</span></span>`;$("jour").onclick=()=>lance(j);
 $("sem").innerHTML=[6,5,4,3,2,1,0].map(d=>{const k=a-d;return`<button data-n="${k}" ${k<1?"disabled":""} class="${faits["j"+k]?"ok":""} ${d?"":"auj"}" aria-label="Défi du ${fr(k,{day:"numeric",month:"long"})}${faits["j"+k]?", réussi":""}"><small>${fr(k,{weekday:"short"}).replace(".","")}</small>${dateDe(k).getUTCDate()}</button>`}).join("");$("sem").querySelectorAll("button").forEach(b=>b.onclick=()=>lance(duJour(+b.dataset.n)));
 let ok=0,et=0;for(let i=1;i<=100;i++)if(faits["n"+i]){ok++;et+=faits["n"+i].e}let ici=1;while(faits["n"+ici])ici++;$("total").textContent=et+" / 300 étoiles";
 // on peut sauter jusqu'à 3 niveaux : personne ne reste bloqué
 $("niv").innerHTML=NIV.map((_,i)=>{const n=i+1,x=faits["n"+n];return`<button data-n="${n}" class="${n===ici?"ici":""}" ${x||n<=ok+3?"":"disabled"} aria-label="Niveau ${n}${x?", "+x.e+" étoiles":""}">${n}${x?`<span class="et">${[1,2,3].map(k=>etoile(k<=x.e)).join("")}</span>`:""}</button>`}).join("");$("niv").querySelectorAll("button").forEach(b=>b.onclick=()=>lance(niveau(+b.dataset.n)));
 if(!garde)scrollTo(0,0);if(!garde)api("etat").then(r=>{$("cltJ").hidden=!r.top.length;$("clt").innerHTML=lignes(r,5)}).catch(()=>{})}
// on arrive : lien d'un ami, sinon le défi du jour tout de suite ; déjà réussi, on montre les niveaux
function ouvre(){if(ouvreLien(location.hash))return;const j=duJour(numAuj());faits[j.id]?accueil():lance(j)}
// en-tête d'une partie : une maison pour le défi du jour (retour à l'accueil de Motipop), une flèche pour un niveau (retour aux niveaux)
const MAISON='<path d="M4 11.500 12 4.500l8 7M6.500 10v9.500h11V10"/>',FLECHE='<path d="M15 5l-7 7 7 7"/>';
function entete(def){const m=def.jour===numAuj();$("titre").textContent=def.titre;$("sous").textContent=def.sous;$("retour").setAttribute("aria-label",m?"Accueil":"Tous les niveaux");$("retour").firstElementChild.innerHTML=m?MAISON:FLECHE}
$("fInsc").onclick=()=>{try{sessionStorage.setItem("mp-suite","1")}catch(e){}location.href="/appli#profil"};
$("fAcc").onclick=()=>location.href="/appli";
function demarre(){ouvre();sync();addEventListener("hashchange",()=>ouvreLien(location.hash));$("retour").onclick=()=>G&&G.def.jour===numAuj()?location.href="/appli":accueil()}
