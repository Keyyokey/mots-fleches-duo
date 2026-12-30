/* Pop, dessiné à plat dans le style des scènes. Repère : 100 x 120. Ses yeux sont ceux des mots : ils suivent le doigt.
   Humeurs, par classe : rien = il attend, « joie » = il saute, « dort » = il dort, « veut » = il espère. */
{
  const oeil = '<i class="o"><i class="p"></i></i>';
  const M = '<path d="M41 66V55.500l9 7 9-7V66" fill="none" stroke="#7a4dff" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"/>';
  const corps = `<svg viewBox="0 0 100 120" aria-hidden="true">
    <g class="jb" fill="#e2872a"><rect x="31" y="92" width="12" height="22" rx="6"/><rect x="57" y="92" width="12" height="22" rx="6"/><ellipse cx="35" cy="114" rx="11" ry="6"/><ellipse cx="65" cy="114" rx="11" ry="6"/></g>
    <g class="bas0" fill="none" stroke="#e2872a" stroke-width="10" stroke-linecap="round"><path d="M12 60Q-1 70 4 84"/><path d="M88 60q13 10 8 24"/></g>
    <g class="haut0" fill="none" stroke="#e2872a" stroke-width="10" stroke-linecap="round"><path d="M13 58Q-3 46 2 28"/><path d="M87 58q16-12 11-30"/></g>
    <rect x="10" y="14" width="80" height="84" rx="24" fill="#d98422"/><rect x="10" y="8" width="80" height="84" rx="24" fill="#ffb84a"/>
    <rect x="13.500" y="11.500" width="73" height="77" rx="20.500" fill="none" stroke="#39d3d9" stroke-width="5"/><path d="M50 88.500h16A20.500 20.500 0 0086.500 68V32A20.500 20.500 0 0066 11.500H50" fill="none" stroke="#a55bff" stroke-width="5"/>
    <g fill="#ff8f6b"><ellipse cx="25" cy="60" rx="6.500" ry="4.500"/><ellipse cx="75" cy="60" rx="6.500" ry="4.500"/></g>${M}
    <path class="m0" d="M43 77h14" stroke="#5a2a0c" stroke-width="4.500" stroke-linecap="round"/><ellipse class="m2" cx="50" cy="77" rx="5" ry="6" fill="#5a2a0c"/><path class="m1" d="M35 71h30q0 16-15 16T35 71z" fill="#8a1f2b"/><path class="m1" d="M41 82q9-6 18 0-4 5-9 5t-9-5z" fill="#ff7d7d"/></svg>`;
  window.POPV = (x, y, w, k = "", z = 6) => `<div class="wpop ${k}" aria-hidden="true" style="left:${x / 3.6}%;top:${y / 3.6}%;font-size:calc(var(--u,1px)*${w});z-index:${z}"><div class="wcorps">${corps}<i class="yx" style="left:50%;top:.31em;--e:.26em">${oeil + oeil}</i></div></div>`;
}
