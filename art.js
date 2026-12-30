/* =====================================================================
   MOONVINE EXPEDITION — drawings
   Everything on screen is drawn here as SVG: the jungle tiles, the rooms, the 7 kinds of danger,
   5 remedies, 8 treasures and the 4 explorers. No image files.
   ===================================================================== */
(function(root){
"use strict";
const A = {};
const M = root.MoonMap;
A.HEX = {coral:"#ff7a66", amber:"#ffc247", jade:"#46d694", violet:"#b197ff"};
const DARK = {coral:"#a8382b", amber:"#a36a06", jade:"#147a4b", violet:"#5a3fb8"};
const INK = "#10182b";
const rng = s => () => { s|=0; s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const f = n => Math.round(n*10)/10;

// ---------------------------------------------------------------- JUNGLE TILES (120 x 120)
const VEC = [[0,-1],[1,0],[0,1],[-1,0]];
function fern(x,y,s,c){ let p=""; for(let i=-2;i<=2;i++){ const a=i*0.55; p+=`<path d="M0 0Q${f(Math.sin(a)*s*.35)} ${f(-Math.cos(a)*s*.8)} ${f(Math.sin(a)*s)} ${f(-Math.cos(a)*s)}Q${f(Math.sin(a+.32)*s*.6)} ${f(-Math.cos(a+.32)*s*.6)} 0 0" fill="${c}"/>`; } return `<g transform="translate(${f(x)} ${f(y)})">${p}</g>`; }
function tree(x,y,r,c1,c2){ let p=""; for(let i=0;i<7;i++){ const a=i/7*6.283; p+=`<circle cx="${f(x+Math.cos(a)*r*.55)}" cy="${f(y+Math.sin(a)*r*.55)}" r="${f(r*.55)}" fill="${c1}"/>`; } return p+`<circle cx="${f(x-r*.15)}" cy="${f(y-r*.18)}" r="${f(r*.6)}" fill="${c2}"/><circle cx="${f(x-r*.3)}" cy="${f(y-r*.35)}" r="${f(r*.2)}" fill="#fff" opacity=".13"/>`; }
function shroom(x,y,s,c){ return `<circle cx="${f(x)}" cy="${f(y-s*.5)}" r="${f(s*1.5)}" fill="${c}" opacity=".16"/><path d="M${f(x-s*.18)} ${f(y)}v${f(-s*.6)}h${f(s*.36)}v${f(s*.6)}z" fill="#e8e4f5"/><path d="M${f(x-s*.7)} ${f(y-s*.5)}a${f(s*.7)} ${f(s*.65)} 0 0 1 ${f(s*1.4)} 0z" fill="${c}"/>`; }
function bloom(x,y,s){ let p=""; for(let i=0;i<5;i++) p+=`<ellipse cx="0" cy="${f(-s*.55)}" rx="${f(s*.3)}" ry="${f(s*.5)}" transform="rotate(${i*72})" fill="#eef3ff"/>`; return `<g transform="translate(${f(x)} ${f(y)})"><circle r="${f(s*1.7)}" fill="#cfe0ff" opacity=".14"/>${p}<circle r="${f(s*.25)}" fill="#ffd76b"/></g>`; }
function trail(mask, r){
  let bed="", stones="";
  for(let d=0;d<4;d++) if(M.opens(mask,d)){ const [x,y]=VEC[d];
    bed+=`<path d="M60 60L${60+x*60} ${60+y*60}" stroke-linecap="${x||y?"butt":"round"}"/>`;
    for(let k=17;k<60;k+=14.5){ const j=(r()-.5)*5; stones+=`<ellipse cx="${f(60+x*k+y*j)}" cy="${f(60+y*k+x*j)}" rx="${f(6+r()*1.6)}" ry="${f(5+r()*1.4)}" transform="rotate(${f(r()*60)} ${f(60+x*k)} ${f(60+y*k)})"/>`; } }
  return `<g stroke="#0f1f2e" stroke-width="35" fill="none">${bed}</g><circle cx="60" cy="60" r="17.5" fill="#0f1f2e"/>
    <g stroke="#52607f" stroke-width="28" fill="none">${bed}</g><circle cx="60" cy="60" r="14" fill="#52607f"/>
    <g fill="#c8d3ea">${stones}<ellipse cx="60" cy="60" rx="8" ry="7"/></g>`;
}
A.tile = function(t, cell){
  const r=rng(cell*97+t.mask*13+t.type.length), grounds=["#12403f","#144838","#173c49","#1a4440"];
  let s=`<rect width="120" height="120" fill="${grounds[Math.floor(r()*4)]}"/>`;
  for(let i=0;i<14;i++) s+=fern(r()*110+5, r()*110+8, 6+r()*5, ["#1d5a4c","#215f45","#1b5057"][i%3]);
  s+=trail(t.mask, r);
  const spots=[[22,22],[98,22],[22,98],[98,98]];
  for(let d=0;d<4;d++) if(!M.opens(t.mask,d)) spots.push([60+VEC[d][0]*40, 60+VEC[d][1]*40]);
  spots.forEach(([x,y])=>{ const k=r(), jx=x+(r()-.5)*8, jy=y+(r()-.5)*8;
    if(k<.42) s+=tree(jx,jy,17,"#0f5a45","#1f8260"); else if(k<.6) s+=tree(jx,jy,16,"#1a4f63","#2b7688");
    else if(k<.76) s+=fern(jx-5,jy+9,18,"#2f9468")+shroom(jx+8,jy+10,7,"#ff9ecb"); else if(k<.88) s+=fern(jx,jy+10,17,"#35917d")+bloom(jx+5,jy-3,8);
    else s+=shroom(jx-6,jy+9,9,"#7fe7e0")+shroom(jx+8,jy+4,6,"#7fe7e0"); });
  return s;
};
// Rooms. `n` tells the two of a kind apart.
A.room = function(t, n, cell){
  const r=rng(cell*31+7); let s=`<rect width="120" height="120" fill="#142f3d"/>`;
  for(let i=0;i<12;i++) s+=fern(r()*110+5, r()*110+8, 7+r()*5, "#1b4a50");
  s+=trail(t.mask, r);
  if(t.type==="temple"){ const c=n?["#6b3a3c","#a55a45","#ffb36b"]:["#27486f","#3d6f9e","#8fdcff"];
    s+=`<circle cx="60" cy="60" r="45" fill="#0c1626"/><circle cx="60" cy="60" r="42" fill="${c[0]}"/>`;
    for(let i=0;i<16;i++) s+=`<rect x="56.5" y="19.5" width="7" height="10" rx="2" fill="${c[1]}" transform="rotate(${i*22.5} 60 60)"/>`;
    s+=`<circle cx="60" cy="60" r="29" fill="${c[1]}"/><circle cx="60" cy="60" r="25" fill="#101b30"/><path d="M60 38a22 22 0 1 0 22 22a17 17 0 1 1-22-22z" fill="${c[2]}" opacity=".85"/>`;
    [45,135,225,315].forEach(a=>s+=`<g transform="rotate(${a} 60 60)"><circle cx="60" cy="13" r="8" fill="${c[0]}" stroke="#0c1626" stroke-width="2"/><circle cx="60" cy="13" r="3.5" fill="${c[2]}"/></g>`);
  } else { const c=n?"#7dffb8":"#d6a2ff"; let pts="";
    for(let i=0;i<14;i++){ const a=i/14*6.283, q=41+r()*8; pts+=`${f(60+Math.cos(a)*q)},${f(60+Math.sin(a)*q)} `; }
    s+=`<polygon points="${pts}" fill="#4b5169" stroke="#0c1626" stroke-width="3" stroke-linejoin="round"/>`;
    for(let i=0;i<9;i++){ const a=i/9*6.283+.2; s+=`<ellipse cx="${f(60+Math.cos(a)*36)}" cy="${f(60+Math.sin(a)*36)}" rx="9" ry="6.5" fill="${i%2?"#646b88":"#585f7a"}" transform="rotate(${f(a*57+90)} ${f(60+Math.cos(a)*36)} ${f(60+Math.sin(a)*36)})"/>`; }
    s+=`<circle cx="60" cy="60" r="29" fill="#0a0f1e"/>`;
    for(let i=0;i<8;i++){ const a=i/8*6.283+.5; s+=`<path d="M-4 0L0 -13L4 0z" fill="${c}" opacity="${i%2?.95:.6}" transform="translate(${f(60+Math.cos(a)*30)} ${f(60+Math.sin(a)*30)}) rotate(${f(a*57.3-90)})"/>`; }
  }
  return s;
};

// ---------------------------------------------------------------- CARDS (100 x 100 each)
const eye=(x,y,r=6,c="#ffe37a")=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><ellipse cx="${x}" cy="${y}" rx="${r*.3}" ry="${r*.8}" fill="${INK}"/>`;
const ART = {
// dangers
vine:`<path d="M20 96C10 70 40 74 34 52S58 34 56 24" fill="none" stroke="#0e5b3c" stroke-width="13" stroke-linecap="round"/><path d="M20 96C10 70 40 74 34 52S58 34 56 24" fill="none" stroke="#38b573" stroke-width="7" stroke-linecap="round"/>
  <path d="M30 62Q12 60 8 46Q26 46 32 56zM30 80Q48 84 56 74Q42 66 31 74z" fill="#2a9a60"/>
  <path d="M44 34C38 8 74 0 92 22L62 34z" fill="#e0488a"/><path d="M46 38C50 66 84 66 94 42L62 36z" fill="#b92d6d"/><path d="M58 33L92 23L90 41L62 38z" fill="#4a0d2c"/>
  <path d="M62 32l4 7 4-9 4 8 4-10 4 8 4-10M64 39l4-6 4 7 4-7 4 8 4-7 4 6" fill="#fff" stroke="#fff" stroke-width="1"/><circle cx="60" cy="17" r="3" fill="#ffc6e0"/><circle cx="72" cy="13" r="2.4" fill="#ffc6e0"/>`,
mossback:`<ellipse cx="50" cy="92" rx="42" ry="6" fill="#000" opacity=".25"/><path d="M8 90C4 40 26 14 52 14S96 42 92 90z" fill="#4f7a3c"/><path d="M16 52q6-12 10 0q6-16 12-2q6-18 12 0q6-18 12 0q6-14 12 2q4-10 9 2C80 24 66 14 52 14S20 28 16 52z" fill="#7fb04f"/>
  <path d="M24 60h52q4 26-26 26T24 60z" fill="#c9b48a"/><path d="M24 58l22 8M76 58l-22 8" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>${eye(38,68,5)}${eye(62,68,5)}<path d="M40 80q10-7 20 0" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/><path d="M43 79v-5M57 79v-5" stroke="#fff" stroke-width="4"/>
  <circle cx="34" cy="28" r="5" fill="#ff9ecb"/><circle cx="68" cy="26" r="4" fill="#fff3b0"/>`,
rockslide:`<path d="M4 96L20 60L44 74L58 50L84 66L97 96z" fill="#424a66"/><path d="M12 92l14-26 20 12-8 16zM52 94l6-34 24 12 6 22z" fill="#8088a5"/><path d="M34 48l16-22 24 8 2 22-20 10z" fill="#a4abc4"/><path d="M34 48l16-22 6 18-4 20z" fill="#c4cadd"/><path d="M14 34l10-12 12 6-4 14z" fill="#8f97b3"/><path d="M76 24l8-8 8 8-6 8z" fill="#a4abc4"/>
  <path d="M20 6v10M58 4v14M84 40v8M8 48v8" stroke="#ffd76b" stroke-width="3" stroke-linecap="round"/>`,
idol:`<g transform="rotate(-62 50 56)"><rect x="24" y="6" width="52" height="86" rx="14" fill="#5d7890"/><rect x="24" y="6" width="20" height="86" rx="10" fill="#7d9ab2"/><path d="M32 30h36" stroke="${INK}" stroke-width="5"/><circle cx="40" cy="38" r="5" fill="#7df0d8"/><circle cx="60" cy="38" r="5" fill="#7df0d8"/><path d="M50 40l-6 16h12z" fill="#465d72"/><rect x="36" y="62" width="28" height="10" rx="3" fill="${INK}"/><path d="M42 62v10M50 62v10M58 62v10" stroke="#7d9ab2" stroke-width="2.5"/><path d="M24 18h52" stroke="#e7c05c" stroke-width="5"/></g>
  <path d="M6 92q12-10 24-2t26-1 38 2" fill="none" stroke="#38b573" stroke-width="6" stroke-linecap="round"/>`,
gate:`<path d="M10 96V44a40 36 0 0 1 80 0v52" fill="#565d7a"/><path d="M22 96V46a28 26 0 0 1 56 0v50z" fill="#0a0f1e"/><g stroke="#b7643a" stroke-width="6"><path d="M32 28v60M44 20v68M56 20v68M68 28v60"/><path d="M22 46h56M22 66h56" stroke="#8f4826"/></g><path d="M28 88h8l-4 9zM40 88h8l-4 9zM52 88h8l-4 9zM64 88h8l-4 9z" fill="#d98a55"/><path d="M4 84l-3 6M96 84l3 6" stroke="#ffd76b" stroke-width="3"/>`,
wasps:[[34,36,1],[68,54,.85],[36,76,.7]].map(([x,y,s])=>`<g transform="translate(${x} ${y}) scale(${s}) rotate(-18)"><circle cx="16" r="24" fill="#ffd447" opacity=".22"/><ellipse cx="-4" cy="-15" rx="9" ry="17" fill="#d9f3ff" opacity=".85" transform="rotate(-28)"/><ellipse cx="8" cy="-15" rx="8" ry="16" fill="#eefaff" opacity=".85" transform="rotate(18)"/><ellipse cx="13" rx="17" ry="11" fill="#ffc21f"/><path d="M8-11v22M16-11v22M23-8v16" stroke="${INK}" stroke-width="4"/><path d="M30-3l11 3-11 3z" fill="${INK}"/><circle cx="-10" r="9.5" fill="#59351b"/><circle cx="-13" cy="-2" r="3.4" fill="#ff5d4d"/></g>`).join(""),
mist:`<path d="M10 74a16 16 0 0 1 6-30a22 22 0 0 1 40-14a20 20 0 0 1 32 18a14 14 0 0 1 2 27z" fill="#7a5fa8"/><path d="M18 88a11 11 0 0 1 8-20a18 18 0 0 1 34-2a14 14 0 0 1 24 10a8 8 0 0 1-2 13z" fill="#a98fd6"/><circle cx="40" cy="46" r="7" fill="#1a1030"/><circle cx="64" cy="44" r="7" fill="#1a1030"/><ellipse cx="52" cy="62" rx="7" ry="9" fill="#1a1030"/><path d="M12 24q10-8 20 0M70 16q8-6 16 0" fill="none" stroke="#a98fd6" stroke-width="4" stroke-linecap="round"/>`,
// traps
darts:`<path d="M4 8h22v84H4z" fill="#5d7890"/><path d="M4 8h9v84H4z" fill="#7d9ab2"/><g fill="#0a0f1e"><circle cx="20" cy="24" r="6"/><circle cx="20" cy="50" r="6"/><circle cx="20" cy="76" r="6"/></g>${[[36,24],[50,50],[32,76]].map(([x,y])=>`<path d="M${x} ${y}h30" stroke="#d9a441" stroke-width="5" stroke-linecap="round"/><path d="M${x+28} ${y-7}l18 7-18 7z" fill="#7dff8a"/><path d="M${x} ${y}l-7-7M${x} ${y}l-7 7M${x+7} ${y}l-7-7M${x+7} ${y}l-7 7" stroke="#ff7a66" stroke-width="3.5" stroke-linecap="round"/>`).join("")}`,
spikes:`<path d="M4 34h92v62H4z" fill="#565d7a"/><path d="M14 34h72l-6 58H20z" fill="#0a0f1e"/><path d="M4 26h20l6 10H4zM96 26H76l-6 10h26z" fill="#8088a5"/><g fill="#dfe6f7"><path d="M22 92l7-40 7 40zM36 92l7-48 7 48zM50 92l7-44 7 44zM64 92l7-38 7 38z"/></g><g fill="#8f97b3"><path d="M29 52l7 40h-7zM43 44l7 48h-7zM57 48l7 44h-7zM71 54l7 38h-7z"/></g><path d="M50 4v20M42 17l8 9 8-9" fill="none" stroke="#ff7a66" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
boulder:`<path d="M20 4v18M50 2v12M80 4v18" stroke="#ffd76b" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="52" r="35" fill="#6d7592"/><path d="M50 17A35 35 0 0 0 26 77Q22 40 58 18z" fill="#a4abc4"/><path d="M46 26l8 14-10 10 12 14M66 44l-10 6M34 60l10-4" fill="none" stroke="#2c3350" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 94h88M14 86l-8-6M86 86l8-6" stroke="#ff7a66" stroke-width="5" stroke-linecap="round"/>`,
snakes:`<ellipse cx="50" cy="80" rx="46" ry="16" fill="#0a0f1e" stroke="#585f7a" stroke-width="5"/><g fill="none" stroke-linecap="round"><path d="M30 84Q10 64 30 52T26 26" stroke="#2a9a60" stroke-width="11"/><path d="M70 84Q92 66 70 54T76 30" stroke="#d1693f" stroke-width="11"/><path d="M50 88Q34 70 52 56T50 20" stroke="#ffc247" stroke-width="12"/><path d="M50 60Q53 40 50 22" stroke="#a86d08" stroke-width="3" stroke-dasharray="4 7"/></g><ellipse cx="25" cy="24" rx="11" ry="8" fill="#38b573"/><ellipse cx="77" cy="28" rx="11" ry="8" fill="#e88a5a"/><ellipse cx="50" cy="16" rx="13" ry="10" fill="#ffd76b"/>${eye(45,14,3.4,"#fff")}${eye(56,14,3.4,"#fff")}${eye(21,22,3,"#fff")}${eye(81,26,3,"#fff")}<path d="M50 25v8l-4 5M50 33l4 5" fill="none" stroke="#ff5d5d" stroke-width="2.6" stroke-linecap="round"/>`,
thorns:`<path d="M8 94C30 84 8 60 34 54S50 24 84 10M44 94C48 74 80 84 74 58S88 40 92 34" fill="none" stroke="#3b1a55" stroke-width="13" stroke-linecap="round"/><path d="M8 94C30 84 8 60 34 54S50 24 84 10M44 94C48 74 80 84 74 58S88 40 92 34" fill="none" stroke="#8b4fc4" stroke-width="7" stroke-linecap="round"/><g fill="#f3ecff"><path d="M16 78l-13-5 12-5zM26 58l-6-14 13 8zM44 46l-6-14 14 7zM60 26l-2-15 11 9zM60 78l-3-14 12 8zM78 66l14 2-12 8zM74 50l-14-3 13-7z"/></g><g fill="#7dff8a"><path d="M40 58q-6 9 0 12q6-3 0-12zM84 20q-6 9 0 12q6-3 0-12zM22 88q-5 7 0 10q5-3 0-10z"/></g>`,
flame:`<path d="M22 96L36 70H64L78 96z" fill="#585f7a"/><path d="M36 70L22 96h18l6-26z" fill="#8088a5"/><ellipse cx="50" cy="70" rx="15" ry="5" fill="#0a0f1e"/><path d="M50 72C20 60 26 38 38 26C38 36 44 38 46 34C42 20 52 10 60 2C58 16 78 26 76 46C75 60 66 68 50 72z" fill="#ff6a3c"/><path d="M50 71C32 62 36 46 46 40C46 48 52 48 54 42C54 34 58 30 60 26C62 36 70 42 66 54C64 64 58 68 50 71z" fill="#ffc247"/><path d="M50 70C42 64 44 56 52 50C58 58 60 64 50 70z" fill="#fff6d0"/>`,
// remedies
rope:`<path d="M50 6v14" stroke="#8f97b3" stroke-width="7"/><circle cx="50" cy="34" r="19" fill="#d48a3a"/><circle cx="50" cy="34" r="11" fill="#8a4f16"/><circle cx="50" cy="34" r="4.5" fill="#e9eefb"/><path d="M31 34v44M69 34v30" stroke="#f0d79b" stroke-width="6"/><path d="M31 40v36M69 40v22" stroke="#b58a42" stroke-width="6" stroke-dasharray="3 5"/><path d="M69 64v8a10 10 0 1 1-12 10" fill="none" stroke="#c4cadd" stroke-width="6" stroke-linecap="round"/><ellipse cx="30" cy="84" rx="18" ry="8" fill="none" stroke="#f0d79b" stroke-width="6"/>`,
flare:`<g transform="rotate(24 50 60)"><rect x="41" y="44" width="18" height="48" rx="4" fill="#e2503f"/><path d="M41 58h18M41 70h18" stroke="#fff" stroke-width="5"/><rect x="39" y="40" width="22" height="8" rx="3" fill="#5c1c18"/></g><path d="M60 40C40 34 48 20 44 8C58 12 58 18 64 6C70 16 84 14 86 4C92 26 82 40 64 42z" fill="#ff9d2e"/><path d="M62 38C52 32 56 24 56 18C64 22 68 20 72 14C78 28 74 36 64 40z" fill="#fff0a8"/><path d="M28 22l-10-6M32 38l-14 2M94 40l5 2" stroke="#ffd76b" stroke-width="4" stroke-linecap="round"/>`,
mango:`<path d="M50 24C80 14 96 44 84 68S36 98 20 76S22 32 50 24z" fill="#ff9d2e"/><path d="M50 24C80 14 96 44 84 68C70 86 60 60 66 44S58 28 50 24z" fill="#ef5b4c"/><path d="M28 54q2-14 14-20" fill="none" stroke="#ffe3a1" stroke-width="6" stroke-linecap="round"/><path d="M50 26q-2-10 4-18" fill="none" stroke="#6b4423" stroke-width="5" stroke-linecap="round"/><path d="M53 14Q72 0 90 12Q74 26 53 14z" fill="#38b573"/>`,
pepper:`<path d="M26 44C6 66 14 94 50 94S94 66 74 44z" fill="#9a4a2f"/><path d="M26 44C6 66 14 94 34 93C22 74 28 58 38 44z" fill="#bd6442"/><path d="M24 30q26 12 52 0l-4 14H28z" fill="#bd6442"/><path d="M26 44h48" stroke="#ffd76b" stroke-width="6" stroke-linecap="round"/><path d="M42 62q22-8 20 8q-4 14-22 10q14-4 2-18z" fill="#ff5d4d"/><path d="M60 62q2-6 7-6" stroke="#46d694" stroke-width="4" fill="none" stroke-linecap="round"/><g fill="#ff8d6b"><circle cx="36" cy="18" r="3.5"/><circle cx="52" cy="10" r="3"/><circle cx="64" cy="19" r="3.5"/><circle cx="48" cy="23" r="2.5"/></g>`,
smoke:`<path d="M20 60h60l-6 32H26z" fill="#3d6f9e"/><path d="M20 60h22l2 32H26z" fill="#5c93c4"/><rect x="15" y="52" width="70" height="11" rx="5" fill="#8fc4ec"/><path d="M34 74l6 6 6-6 6 6 6-6 6 6" fill="none" stroke="#ffd76b" stroke-width="3.5"/><path d="M34 50C20 36 44 32 34 14M52 50C40 34 64 28 52 8M68 50C58 38 78 34 70 18" fill="none" stroke="#dfe6f5" stroke-width="7" stroke-linecap="round" opacity=".9"/>`,
// treasures
frog:`<ellipse cx="50" cy="66" rx="38" ry="26" fill="#1fa06a"/><ellipse cx="50" cy="60" rx="32" ry="22" fill="#46d694"/><circle cx="30" cy="36" r="13" fill="#46d694"/><circle cx="70" cy="36" r="13" fill="#46d694"/>${eye(30,35,8)}${eye(70,35,8)}<path d="M32 60q18 14 36 0" fill="none" stroke="#0c5a39" stroke-width="4" stroke-linecap="round"/><path d="M10 90q6-16 20-10M90 90q-6-16-20-10" stroke="#1fa06a" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="50" cy="42" r="4" fill="#d4ffe9"/>`,
crown:`<path d="M12 76L8 34L30 52L50 20L70 52L92 34L88 76z" fill="#ffc247"/><path d="M50 20L70 52L92 34L88 76H50z" fill="#e39d1b"/><rect x="12" y="74" width="76" height="13" rx="4" fill="#fff0a8"/><circle cx="50" cy="56" r="12" fill="#cfe0ff"/><path d="M50 46a10 10 0 1 0 10 10a8 8 0 0 1-10-10z" fill="#8aa4e8"/><circle cx="8" cy="32" r="5" fill="#cfe0ff"/><circle cx="92" cy="32" r="5" fill="#cfe0ff"/><circle cx="50" cy="17" r="6" fill="#cfe0ff"/>`,
urn:`<path d="M36 14h28v12C90 36 88 74 62 92H38C12 74 10 36 36 26z" fill="#d1693f"/><path d="M36 14h12v78H38C12 74 10 36 36 26z" fill="#e88a5a"/><rect x="31" y="8" width="38" height="9" rx="4" fill="#7c321a"/><path d="M19 48q8-10 16 0t16 0 16 0 14 0" fill="none" stroke="#fff0cf" stroke-width="5"/><path d="M20 62h60" stroke="#27486f" stroke-width="7"/><path d="M29 76h42" stroke="#fff0cf" stroke-width="3" stroke-dasharray="5 5"/>`,
chart:`<rect x="14" y="16" width="72" height="68" fill="#1f3a78"/><rect x="8" y="10" width="84" height="12" rx="6" fill="#d9a441"/><rect x="8" y="78" width="84" height="12" rx="6" fill="#d9a441"/><path d="M26 66L38 42L56 50L74 32" fill="none" stroke="#9db8ff" stroke-width="2.5" stroke-dasharray="4 4"/><g fill="#fff0a8"><circle cx="26" cy="66" r="4.5"/><circle cx="38" cy="42" r="5.5"/><circle cx="56" cy="50" r="4"/><circle cx="74" cy="32" r="6"/><circle cx="66" cy="68" r="2"/><circle cx="24" cy="32" r="2"/><circle cx="50" cy="32" r="1.8"/></g>`,
bell:`<path d="M50 12C26 14 30 50 16 74h68C70 50 74 14 50 12z" fill="#e39d1b"/><path d="M50 12C26 14 30 50 16 74h22C44 50 38 24 50 12z" fill="#ffd76b"/><rect x="12" y="72" width="76" height="9" rx="4.5" fill="#a86d08"/><circle cx="50" cy="87" r="8" fill="#ffd76b"/><path d="M42 10a8 8 0 0 1 16 0" fill="none" stroke="#a86d08" stroke-width="5"/><path d="M8 46q-6 10 0 20M92 46q6 10 0 20" fill="none" stroke="#8fdcff" stroke-width="4" stroke-linecap="round"/>`,
mirror:`<rect x="44" y="64" width="12" height="32" rx="5" fill="#a86d08"/><circle cx="50" cy="40" r="35" fill="#d9a441"/><circle cx="50" cy="40" r="27" fill="#14101f"/><path d="M30 46a22 22 0 0 1 24-26" fill="none" stroke="#7d6bb0" stroke-width="6" stroke-linecap="round"/><path d="M60 58l8-8" stroke="#7d6bb0" stroke-width="4" stroke-linecap="round"/><g fill="#7df0d8"><circle cx="50" cy="9" r="4"/><circle cx="19" cy="40" r="4"/><circle cx="81" cy="40" r="4"/></g>`,
seed:`<circle cx="50" cy="56" r="42" fill="#ffd76b" opacity=".16"/><path d="M50 26C78 40 78 82 50 94C22 82 22 40 50 26z" fill="#e39d1b"/><path d="M50 26C36 46 36 76 50 94C22 82 22 40 50 26z" fill="#ffd76b"/><path d="M50 28C48 16 54 10 50 4M50 20Q64 20 70 8Q54 6 50 20zM50 24Q36 24 30 12Q46 10 50 24z" fill="#46d694" stroke="#1fa06a" stroke-width="2"/><path d="M58 44q6 14 0 32" fill="none" stroke="#a86d08" stroke-width="3" stroke-linecap="round"/>`,
beetle:`<g stroke="#a86d08" stroke-width="5" fill="none" stroke-linecap="round"><path d="M24 44L8 34M22 60H4M26 74L12 88M76 44L92 34M78 60H96M74 74L88 88"/><path d="M42 22Q38 8 28 8M58 22Q62 8 72 8"/></g><circle cx="50" cy="28" r="14" fill="#8a4f16"/><ellipse cx="50" cy="60" rx="29" ry="32" fill="#2a8fa0"/><path d="M50 28v64" stroke="#0d4a55" stroke-width="4"/><circle cx="50" cy="58" r="13" fill="#ffd76b"/>${[0,45,90,135].map(a=>`<rect x="47" y="41" width="6" height="34" rx="1" fill="#ffd76b" transform="rotate(${a} 50 58)"/>`).join("")}<circle cx="50" cy="58" r="6" fill="#0d4a55"/><circle cx="44" cy="26" r="3" fill="#7df0d8"/><circle cx="56" cy="26" r="3" fill="#7df0d8"/>`
};
A.has = k => !!ART[k];
A.icon = k => `<svg viewBox="0 0 100 100" aria-hidden="true">${ART[k]}</svg>`;
A.iconAt = (k,x,y,size) => `<svg x="${f(x-size/2)}" y="${f(y-size/2)}" width="${size}" height="${size}" viewBox="0 0 100 100">${ART[k]}</svg>`;
A.cardBack = (x,y) => `<g transform="translate(${x} ${y})"><rect x="-13" y="-17" width="26" height="34" rx="4" fill="#26305c" stroke="#e6ebff" stroke-width="1.6"/><path d="M0 -8a8 8 0 1 0 8 8a6 6 0 0 1-8-8z" fill="#ffd76b"/></g>`;

// ---------------------------------------------------------------- EXPLORERS: feet at 0,0. Each colour has its own hat.
const HAT = {
  coral:c=>`<ellipse cy="-34" rx="12" ry="3.4" fill="${c}"/><path d="M-7-35q0-9 7-9t7 9z" fill="${c}"/>`,
  amber:c=>`<path d="M-9-34q0-11 9-11t9 11z" fill="${c}"/><rect x="-11" y="-36" width="22" height="3.6" rx="1.8" fill="${c}"/><circle cy="-40" r="2.6" fill="#fff"/>`,
  jade:c=>`<path d="M-9-33L2-50L9-33z" fill="${c}"/><path d="M4-44q8-4 9-10q-9 1-9 10z" fill="#fff"/>`,
  violet:c=>`<path d="M-9-31q-2-14 9-14t9 14l-3-5h-12z" fill="${c}"/><path d="M7-37l8 5-8 2z" fill="${c}"/>`
};
A.pawn = c => `<ellipse rx="13" ry="4.6" fill="#000" opacity=".35" cy="1.5"/><ellipse rx="11.5" ry="4.4" fill="${DARK[c]}"/><ellipse rx="11.5" ry="4.4" cy="-2.4" fill="${A.HEX[c]}" stroke="${INK}" stroke-width="1"/>
  <g stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"><path d="M-4-4L-9.5-19Q-8-26 0-26T9.5-19L4-4z" fill="${A.HEX[c]}"/><path d="M-1.5-4L0-25L7-24Q9-22 9.5-19L4-4z" fill="${DARK[c]}" opacity=".55" stroke="none"/><rect x="-8" y="-17.5" width="16" height="3" fill="#5b3b20"/><circle cy="-30.5" r="6" fill="#d9a679"/>${HAT[c](A.HEX[c])}</g><circle cx="-2.2" cy="-30" r=".9" fill="${INK}"/><circle cx="2.2" cy="-30" r=".9" fill="${INK}"/>`;
A.pawnIcon = c => `<svg viewBox="-16 -56 32 64" aria-hidden="true">${A.pawn(c)}</svg>`;
A.tent = `<path d="M8 96L56 14L104 96z" fill="#c95b45"/><path d="M56 14L104 96H72z" fill="#93382b"/><path d="M56 40L38 96H74z" fill="#1a1530"/><path d="M56 14V2l14 5-14 5" fill="#ffd76b" stroke="#ffd76b"/><path d="M30 60l-9 15M82 60l9 15" stroke="#ffd76b" stroke-width="3" opacity=".6"/>`;
root.MoonArt = A;
})(window);
