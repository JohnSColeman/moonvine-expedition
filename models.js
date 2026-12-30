/* =====================================================================
   MOONVINE EXPEDITION — models: explorers, dangers, remedies, treasures and scenery, built from
   simple solids (see iso.js). About 28 units tall, standing on z = 0, facing the viewer.
   ===================================================================== */
(function(root){
"use strict";
const {box,ball,cone,rod}=Iso, A={};
A.HEX={coral:"#ff7a66",amber:"#ffc247",jade:"#4fe39c",violet:"#b99fff"};
Object.entries(A.HEX).forEach(([k,v])=>Iso.ink(k,v));
Object.entries({bone:"#f2eddc",tides:"#5fe3ff",embers:"#ffb03b",whisper:"#e58cff",hollow:"#8dff6e",trail:"#7fd8a4",camp:"#ffe06b",danger:"#ff6a5c",treasure:"#ffd84a",remedy:"#6fe8df"}).forEach(([k,v])=>Iso.ink(k,v));
// f(a, r, z): a point at distance r from the middle; a=0 faces the viewer, positive to the right
const at=(a,r,z)=>[r*Math.cos(Math.PI/4-a),r*Math.sin(Math.PI/4-a),z];
const eye=(a,r,z,s)=>{ const p=at(a,r,z); return ball(p[0],p[1],p[2],s,s,s*1.2,0); }, spot=(a,r,z,s,m)=>{ const p=at(a,r,z); return ball(p[0],p[1],p[2],s,s,s,m==null?2:m); };
const ring=(z,r,t,n,m,flat)=>Array.from({length:n},(_,i)=>{ const a=i/n*6.283,b=(i+1)/n*6.283; return flat?rod([r*Math.cos(a),r*Math.sin(a),z],[r*Math.cos(b),r*Math.sin(b),z],t,m):rod([r*.7*Math.cos(a),-r*.7*Math.cos(a),z+r*Math.sin(a)],[r*.7*Math.cos(b),-r*.7*Math.cos(b),z+r*Math.sin(b)],t,m); });

const HAT={
  coral:[cone(0,0,25,26.5,8.5,8.5),cone(0,0,26,31,5,4)],
  amber:[ball(0,0,25,6.6,6.6,5.5),cone(0,0,24.5,26,7.6,7.6,.7),spot(0,6.2,27.5,2)],
  jade:[cone(0,0,24.5,36,6.8,.6),rod([-3,3,27],[-7,5,36],1,2)],
  violet:[ball(0,0,24.5,6.4,6.4,4.6),ball(-6,-1,23,4,2.4,1.6),ball(-1,-6,22,2.4,4,1.6)]};
A.explorer=(c,back,step)=>[cone(0,0,0,2,8,8,.8),rod([2.6,-2.6,2+(step?1.5:0)],[2,-2,8],2.2,.6),rod([-2.6,2.6,2+(step?0:1.5)],[-2,2,8],2.2,.6),
  cone(0,0,6,17,6.6,4.2),cone(0,0,9.5,11,6.6,6.4,0),rod([5,-5,9+(step?2:0)],[3.4,-3.4,15.5],1.7),rod([-5,5,9+(step?0:2)],[-3.4,3.4,15.5],1.7),
  ball(0,0,21,5.3,5.3,5,2),...(back?[box(1,1,8,6.5,6.5,17,.9)]:[eye(-.42,5.3,21.5,1.05),eye(.42,5.3,21.5,1.05)]),...HAT[c]];
// Knocked out: flat on the ground, hat still on
A.lying=c=>[ball(-1,1,3.2,8,8,3.4,1),ball(0,0,3.4,4.5,8,3.6,1),rod([-5,6,2],[-11,11,1.6],2.2,.6),rod([-2,8,2],[-7,14,1.6],2.2,.6),ball(7,-7,4.4,5,5,4.4,2),rod([9,-4,7.4],[11,-6,6.4],.7,0),rod([5,-2,7],[8,-3,6],.7,0),cone(10,-10,1,9,5.5,4.5),rod([4,0,2],[9,4,1.6],1.7)];
A.MODELS={
vine:[rod([0,0,0],[-4,-2,7],2.4),rod([-4,-2,7],[-2,-4,13],2.2),rod([-2,-4,13],[0,0,17],2),ball(-8,2,5,6,3,1.4),ball(2,-8,7,3,6,1.4),
  ball(2,2,20,9,9,8),box(2,2,19,13,13,22,0,{plain:1}),...[-.95,-.55,-.18,.18,.55,.95].flatMap(a=>{ const p=at(a,8.6,0); return [cone(2+p[0],2+p[1],20.5,23,.3,1.3,2),cone(2+p[0],2+p[1],18.5,20.5,1.3,.3,2)]; }),ball(-1,4,27,1.8,1.8,1.4,2),ball(4,-1,27,1.8,1.8,1.4,2)],
mossback:[ball(0,0,11,12,12,13,.75),...Array.from({length:22},(_,i)=>{ const a=i*2.4,z=9+(i*5)%15,r=12*Math.sqrt(Math.max(0,1-((z-11)/13)**2)); return rod([r*.9*Math.cos(a),r*.9*Math.sin(a),z],[r*1.12*Math.cos(a),r*1.12*Math.sin(a),z-4],1.1,1.3); }),
  ball(5.6,5.6,12,5.4,5.4,5.6,2),eye(-.27,13,14,1.6),eye(.27,13,14,1.6),rod(at(-.55,13,17.5),at(-.1,14,15.5),.9,0),rod(at(.55,13,17.5),at(.1,14,15.5),.9,0),rod(at(-.25,13.4,8.5),at(.25,13.4,8.5),.8,0),spot(-.16,13.8,9.6,.8),spot(.16,13.8,9.6,.8),
  ball(9,-5,1.5,4,3,2.5),ball(-5,9,1.5,3,4,2.5),cone(-3,3,22,26,1,1),ball(-3,3,27,3,3,2,2)],
rockslide:[box(-13,-4,0,-1,8,9,.9),box(-2,-13,0,9,-1,8,.7),box(0,1,0,13,13,10,1),box(-6,-7,8,5,4,17,1.1),box(-1,-2,16,6,5,22,.9),box(9,-11,0,14,-6,4),box(-12,9,0,-6,14,5)],
idol:[box(-14,-5,0,14,5,4,.5),box(-7,-6,3,7,7,12,.8),box(-8,-7,12,8,8,25),box(8,1,19,9,6,22,0,{plain:1}),box(1,8,19,6,9,22,0,{plain:1}),box(8,-5,19,9,-1,22,0,{plain:1}),box(-5,8,19,-1,9,22,0,{plain:1}),box(7,7,16,10,10,21,1.4),box(8,-4,14,9,5,15,0,{plain:1}),box(-4,8,14,5,9,15,0,{plain:1}),box(-9,-8,25,9,9,28),box(10,-9,3,15,-2,8,.8)],
gate:[box(-15,-3,0,-11,3,30),box(11,-3,0,15,3,30),box(-15,-3,30,15,3,34),...[-7.5,-2.5,2.5,7.5].map(x=>rod([x,0,3],[x,0,30],1.3,1.7)),rod([-11,1,11],[11,1,11],1.2,1.4),rod([-11,1,22],[11,1,22],1.2,1.4),...[-7.5,-2.5,2.5,7.5].map(x=>cone(x,0,0,3,.2,1.8,2))],
wasps:[[-6,4,20],[7,-3,13],[2,9,7]].flatMap(([x,y,z])=>[ball(x,y,z,6,3.6,3.6,1.3),box(x-1.5,y-4,z-4,x,y+4,z+4,0,{plain:1}),box(x-4.5,y-3,z-3,x-3.2,y+3.4,z+3.4,0,{plain:1}),ball(x+6,y,z,2.8,2.8,2.8,.6),ball(x+7.6,y+1.8,z+.6,1,1,1,2),ball(x-1,y-3,z+5,2.4,1,4.5,2),ball(x-1,y+3,z+5,2.4,1,4.5,2),cone(x-6.5,y,z-3,z,.3,1,2)]),
mist:[ball(-6,-4,7,8,8,7,.55),ball(5,-6,6,8,7,6,.55),ball(-5,6,5,7,8,5,.6),ball(6,5,6,8,8,6,.6),ball(0,0,14,9,9,8,.75),ball(-3,-3,21,5,5,5,.5),eye(-.36,9,16,2),eye(.36,9,16,2),ball(6.2,6.2,10.5,1.8,1.8,2.6,0)],
darts:[box(-14,-14,0,-6,14,30,.8),...[[-8,24],[4,16],[-3,8]].flatMap(([y,z])=>[ball(-6,y,z,1.4,2.6,2.6,0),rod([0,y,z],[10,y,z],1,1.3),cone(0,0,0,.1,.1,.1),...[4,3,2,1].map((r,i)=>ball(10+i*1.7,y,z,1.2,r*.8,r*.8,2)),box(-2,y-3,z-.6,1,y+3,z+.6,2),box(-2,y-.6,z-3,1,y+.6,z+3,2)])],
spikes:[box(-15,-15,0,15,15,7,.7,{cut:(x,y,z)=>Math.abs(x)<11&&Math.abs(y)<11&&z>0}),box(-11,-11,0,11,11,1,0,{plain:1}),...[-7,0,7].flatMap(x=>[-7,0,7].map(y=>cone(x,y,1,19+(x===0&&y===0?6:0),2.6,.3,1.5)))],
boulder:[ball(0,0,17,12,12,12,.85),rod([4,10,24],[8,8,17],.8,0),rod([8,8,17],[4,11,11],.8,0),rod([8,8,17],[12,3,14],.8,0),...[[-8,8],[0,0],[8,-8]].map(([x,y])=>rod([x,y,31],[x,y,36],.8,2)),...[[12,4],[4,12],[12,-8],[-8,12]].map(([x,y])=>box(x-2,y-2,0,x+2,y+2,3))],
snakes:[...ring(1.5,14,2.4,22,.9,1),cone(0,0,0,.8,12,12,0),...[[-4,4,19,1.2],[5,-5,17,.7],[4,4,26,1.5]].flatMap(([x,y,h,m])=>[rod([x*.6,y*.6,1],[x+3,y-3,h*.35],2.1,m),rod([x+3,y-3,h*.35],[x-1.5,y+1.5,h*.7],2,m),rod([x-1.5,y+1.5,h*.7],[x,y,h],1.9,m),ball(x+.8,y+.8,h+1,3.6,3.6,2.7,m),ball(x+4,y+1.6,h+2,.9,.9,1,0),ball(x+1.6,y+4,h+2,.9,.9,1,0),rod([x+3.5,y+3.5,h],[x+6,y+6,h-2],.6,2)])],
thorns:[...[[[-9,9,0],[-3,3,8],[-10,8,16],[-3,0,24],[4,-4,30]],[[9,-9,0],[8,-2,7],[2,3,13],[9,-3,19],[8,-9,26]]].flatMap(P=>P.slice(1).flatMap((q,i)=>{ const p=P[i], m=p.map((v,j)=>(v+q[j])/2); return [rod(p,q,1.9,.75),rod(m,[m[0]+4,m[1]+1,m[2]+3],.8,2),rod(m,[m[0]+1,m[1]+4,m[2]+3],.8,2),rod(q,[q[0]-3,q[1]+2,q[2]+3],.8,2)]; })),ball(4,3,6,1.4,1.4,2,2),ball(1,6,19,1.4,1.4,2,2)],
flame:[cone(0,0,0,9,11,5,.7),cone(0,0,8.4,9.4,4,4,0),cone(0,0,9,16,3,7.5,2),cone(0,0,16,30,7.5,.4,1.6),cone(4,-4,15,25,3,.3,2),cone(-4,4,15,23,3,.3,2),ball(4,4,15,3,3,4,0)],
rope:[...ring(2,9,2,14,1.2,1),...ring(5,8,2,14,1,1),cone(0,0,6,8,3,3),...ring(18,7,2.2,14,1.2),ball(0,0,18,3,3,3,1.6),rod([0,0,25],[0,0,30],1.4,2),rod([5,-5,18],[6,-6,5],1,1.6)],
flare:[rod([-4,4,2],[1,-1,17],3.4,1),rod([-2.8,2.8,5],[-2.2,2.2,7],3.8,0),rod([-1,1,11],[-.4,.4,13],3.8,0),cone(2,-2,17,31,5,.3,2),cone(2,-2,16,22,3,6,2),rod([8,-8,22],[10,-10,25],.8,2),rod([-4,4,24],[-7,7,27],.8,2)],
mango:[ball(0,0,10,9,8,10,1.1),ball(3,-3,8,7,6,7,.8),rod([0,0,19],[1,-1,24],1.1,.8),ball(5,-5,23,6,2.4,1.5,1.5),spot(-.5,8.2,14,1.3)],
pepper:[ball(0,0,8,10,10,8.5,.9),cone(0,0,14,19,4.5,7,1),cone(0,0,14.5,16,5.6,5.6,2),cone(0,0,18.4,19.3,5,5,0),rod(at(-.4,9.6,9),at(.25,10,6),1.8,2),spot(0,3,23,1),spot(1,4,26,1),spot(-1.2,4,25,1)],
smoke:[cone(0,0,0,11,6.5,9,.9),cone(0,0,11,13,10,10,1.2),cone(0,0,12.4,13.4,7.5,7.5,0),ball(0,0,17,4,4,3,.8),ball(-2,2,22,5,5,4,.6),ball(2,-1,28,6,6,4.5,.45),...[-.8,-.4,0,.4,.8].map((a,i)=>spot(a,8.2,i%2?7:4.5,1.2))],
frog:[ball(0,0,7,11,11,7),ball(-3,4,14,3.8,3.8,4,1.2),ball(4,-3,14,3.8,3.8,4,1.2),eye(.36,9,15.5,1.6),eye(-.36,9,15.5,1.6),rod(at(-.5,10.7,8),at(0,11.6,6.5),.7,0),rod(at(0,11.6,6.5),at(.5,10.7,8),.7,0),ball(10,-6,2,5,3,2),ball(-6,10,2,3,5,2),ball(-9,-2,3,4,4,4,.8)],
crown:[...ring(3,10,2.4,20,1.3,1),...ring(6,10,1.8,20,.9,1),...Array.from({length:7},(_,i)=>{ const a=i/7*6.283+.78,x=10*Math.cos(a),y=10*Math.sin(a); return [cone(x,y,6,17,3.4,.6,1.2),ball(x*1.03,y*1.03,18,1.9,1.9,1.9,2)]; }).flat(),ball(8.2,8.2,6,2.6,2.6,3,2),eye(0,12.6,6,1.2)],
urn:[cone(0,0,0,2,5,5),cone(0,0,2,12,5,10.5,.9),cone(0,0,12,19,10.5,5,1),cone(0,0,19,23,4,4,.8),cone(0,0,23,25,6.5,6.5,1.3),cone(0,0,24.2,25.2,4.4,4.4,0),cone(0,0,11,13.4,10.9,10.9,0),...[-1,-.6,-.2,.2,.6,1].map(a=>spot(a,10.9,12.2,1.2)),rod([9,-9,15],[5,-5,21],1.2),rod([-9,9,15],[-5,5,21],1.2)],
chart:[box(-9,-11,2,9,11,4,1.3),rod([-9,-12,4],[-9,12,4],3,1),rod([9,-12,4],[9,12,4],3,1),...[[-4,-7],[1,-3],[-1,3],[4,7]].map(([x,y])=>ball(x,y,4,1.7,1.7,.8,0)),rod([-4,-7,4],[1,-3,4],.6,0),rod([1,-3,4],[-1,3,4],.6,0),rod([-1,3,4],[4,7,4],.6,0)],
bell:[ball(0,0,2,2.6,2.6,2.4,2),cone(0,0,3,5,11,11,1.3),cone(0,0,5,18,10,5.5),ball(0,0,18,5.6,5.6,4),cone(0,0,9,10.4,9.4,9,0),...ring(24,3,1.1,10,1.3)],
mirror:[cone(0,0,0,2,7,6),rod([0,0,2],[0,0,10],1.8),...ring(19,9.5,2,18,1.4),ball(0,0,19,6.4,6.4,8.6,.12),rod([1,7.5,20],[4.6,4.6,25],.8,2)],
seed:[cone(0,0,0,3,7,8,.7),ball(0,0,11,8,8,10,1.15),rod([5.5,5.5,5],[5.5,5.5,17],.7,0),rod([0,0,20],[0,0,26],1.2,.9),ball(4,-4,26,5,2.6,1.6,1.4),ball(-4,4,28,2.6,5,1.6,1.4)],
beetle:[ball(0,0,7,11,11,7.5,.8),rod([0,0,14.6],[10,10,8],.7,0),ball(10,10,5,4.5,4.5,4,1),spot(-.2,18,7,1.3),spot(.2,18,7,1.3),...ring(12.5,5,1.2,12,2,1),...[[12,-4],[4,-12],[-4,12],[4,14],[14,3],[-12,4]].map(([x,y])=>rod([x*.7,y*.7,6],[x*1.1,y*1.1,0],1,1.2)),rod([12,9,8],[17,9,14],.6,1.6),rod([9,12,8],[9,17,14],.6,1.6)]
};
// ---------------------------------------------------------------- PICTURES FOR BUTTONS AND CARDS
const cache={}, once=(k,f)=>cache[k]||(cache[k]=f()), kind=k=>MoonEngine.TREASURES[k]?"treasure":MoonEngine.REMEDIES[k]?"remedy":"danger";
A.inkOf=k=>Iso.ink(kind(k));
A.sprite=(k,s,turn)=>once(`${k}/${s}/${turn?1:0}`,()=>Iso.sprite(A.MODELS[k],s,turn));
A.pawn=(c,s,back,step)=>once(`p${c}/${s}/${back?1:0}/${step?1:0}`,()=>Iso.sprite(A.explorer(c,back,step),s));
A.fallen=(c,s)=>once(`d${c}/${s}`,()=>Iso.sprite(A.lying(c),s));
A.icon=k=>`<img class="px" alt="" src="${once("i"+k,()=>Iso.picture(A.sprite(k,2),A.inkOf(k)))}">`;
A.pawnIcon=c=>`<img class="px" alt="" src="${once("q"+c,()=>Iso.picture(A.pawn(c,1.5),Iso.ink(c),32,64))}">`;

// ---------------------------------------------------------------- SCENERY
const rng=s=>()=>{ s|=0; s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const Q=A.Q=1.5, M=MoonMap, S=A.S=128, H=S/2, DX=[0,1,0,-1], DY=[-1,0,1,0];
const tree=(x,y,h,r)=>[rod([x,y,0],[x,y,h],r*.22,.8),ball(x,y,h,r,r,r*.8,.8),ball(x+r*.5,y-r*.4,h+r*.45,r*.65,r*.65,r*.55,.95),ball(x-r*.4,y+r*.5,h+r*.3,r*.6,r*.6,r*.5,.9)];
const fern=(x,y,h)=>[0,1.05,2.1,3.14,4.2,5.2].map(a=>rod([x,y,0],[x+h*.75*Math.cos(a),y+h*.75*Math.sin(a),h*(.7+.3*Math.sin(a*2))],1,1.2));
const shroom=(x,y,s)=>[cone(x,y,0,s,s*.28,s*.22,1.3),ball(x,y,s,s*.8,s*.8,s*.5,1.1),ball(x+s*.3,y+s*.3,s*1.35,s*.14,s*.14,s*.12,0)];
const flower=(x,y)=>[rod([x,y,0],[x,y,8],.7,1),...[0,1.57,3.14,4.71].map(a=>ball(x+2.2*Math.cos(a),y+2.2*Math.sin(a),9,1.7,1.7,1,2)),ball(x,y,9.6,1,1,1,0)];
const arch=(d,wide)=>{ const c=v=>{ const u=Math.abs(v-H); return u<15 && (z=>z<22+Math.sqrt(Math.max(0,225-u*u))); };   // d: which side; a round-topped doorway in the middle
  const along=d%2?1:0, cut=(x,y,z)=>{ const f=c(along?y:x); return !!f&&f(z); }, near=d===0||d===3, lo=near?0:S-7, hi=near?7:S, a=wide?0:H-23, b=wide?S:H+23, top=wide?54:46;
  const paint=(x,y,z,l)=>{ const u=along?y:x, row=Math.floor(z/9), rim=Math.abs(Math.hypot(u-H,Math.max(0,z-22))-17)<1.4&&Math.abs(u-H)<19; if(rim) return 1; if(z%9===0||(u+row%2*9)%18===0) return 0; return Math.max(l,.24)*((row*7+Math.floor((u+row%2*9)/18)*5)%4===0?1.3:.75); };
  return along?box(lo,a,0,hi,b,top,1,{cut,paint}):box(a,lo,0,b,hi,top,1,{cut,paint}); };
A.DOOR=[[H,4],[S-4,H],[H,S-4],[4,H]];
A.INDOOR=[[H,14],[S+5,H],[H,S+5],[14,H]];   // where a danger stands: always on the viewer's side of the arch
A.SPOT=[[76,105],[105,76],[93,93],[113,113]];
A.CAMPSPOT=[[52,104],[82,108],[108,84],[104,52]];
const floor=(speck,edge)=>box(0,0,-2,S,S,0,1,{plain:1,paint:(x,y,z)=>x===S-1||y===S-1?1:edge&&(x%32===0||y%32===0)?((x+y)%4<2?.9:0):((x*7+y*13)%speck===0?1:0)});
// A close-up of one square of the map. Rooms get walls and doorways, trails get trees.
A.scene=function(tiles,cell,n){
  const scr=new Iso.Screen(300,200,149,64,Q), r=rng(cell*53+9);
  if(cell<0){ const ink=Iso.ink("camp"); scr.add([floor(47)],ink);
    const c=(x,y,z)=>z>44-Math.abs(y-34)*1.55; scr.add([box(8,8,0,58,60,45,1,{plain:1,cut:c,paint:(x,y,z,l)=>x>=57?(Math.abs(y-34)<z*-.33+11?0:(y%9===0?1:.35)):(x%11===0?1:.62)}),rod([8,34,44],[60,34,44],1.2,2),rod([58,34,44],[58,34,56],.8,2),box(57,30,50,58,34,56,2)],ink);
    scr.add([...[0,1,2,3,4,5].map(i=>ball(82+8*Math.cos(i*1.05),76+8*Math.sin(i*1.05),1,3,3,2.4,1)),rod([77,72,2],[87,80,3],1.6,.8),rod([87,72,2],[77,80,3],1.6,.8)],ink);
    scr.add([...tree(84,8,34,14),...tree(112,6,26,12),...tree(6,92,30,13),...tree(8,118,22,11)],Iso.ink("trail")); return scr; }
  const t=tiles[cell], open=d=>M.opens(t.mask,d);
  if(t.type==="temple"){ const ink=Iso.ink(n?"embers":"tides"); scr.add([floor(61,1),arch(0,1),arch(3,1),arch(1),arch(2),box(H-17,H-17,0,H+17,H+17,5,.8),box(H-12,H-12,5,H+12,H+12,13,1)],ink);
    [[13,13],[S-12,13],[13,S-12]].forEach(([x,y])=>scr.add([box(x-6,y-6,0,x+6,y+6,5),cone(x,y,5,50,4.4,3.8,1,{paint:(X,Y,z,l)=>z%12===0?0:l}),box(x-6,y-6,50,x+6,y+6,56),...(n?[cone(x,y,56,66,3.5,.3,2)]:[ball(x,y,61,4.5,4.5,4.5,1.4)])],ink)); }
  else if(t.type==="cave"){ const ink=Iso.ink(n?"hollow":"whisper"), rock=(x,y,s,h)=>ball(x,y,h*.35,s,s,h*.65,.7+r()*.4); scr.add([floor(29)],ink);
    for(let d=0;d<4;d++){ const back=d===0||d===3; for(let u=6;u<S;u+=11){ const gap=open(d)&&Math.abs(u-H)<19, x=d===3?5:d===1?S-5:u, y=d===0?5:d===2?S-5:u; if(gap) continue; const near=open(d)&&Math.abs(u-H)<34; scr.add([rock(x,y,9+r()*3,back?44+r()*18:near?34:5+r()*5)],ink); }
      if(open(d)) scr.add([-14,-5,5,14].map((u,i)=>{ const x=d===3?6:d===1?S-6:H+u, y=d===0?6:d===2?S-6:H+u; return ball(x,y,i%3?41:36,8,8,6,.9); }),ink); }
    [[24,60],[62,22],[22,112],[112,20]].forEach(([x,y])=>{ for(let i=0;i<4;i++) scr.add([cone(x+(r()-.5)*10,y+(r()-.5)*10,0,10+r()*18,3.4,.3,1.5)],ink); });
    scr.add([ball(H,H,3,17,17,6,.8),cone(H,H,5,13,14,12,.9)],ink); }
  else { const ink=Iso.ink("trail"); scr.add([floor(53)],ink);
    const slab=(x,y,s)=>scr.add([cone(x,y,0,2,s,s*.92,1.1)],Iso.ink("bone")); slab(H,H,10);
    for(let d=0;d<4;d++) if(open(d)) for(let k=21;k<=H-4;k+=15) slab(H+DX[d]*k+DY[d]*(r()-.5)*6,H+DY[d]*k+DX[d]*(r()-.5)*6,6+r()*2);
    for(let u=8;u<S;u+=17) for(const d of [0,3]){ if(open(d)&&Math.abs(u-H)<20) continue; const j=6+r()*6; scr.add(tree(d?j:u,d?u:j,24+r()*16,11+r()*4),ink); }
    [[28,28],[100,28],[28,100],[100,100],[34,46],[96,H],[H,98],[46,30]].forEach(([x,y])=>{ if((x===96&&open(1))||(y===98&&open(2))) return; const k=r(), X=x+(r()-.5)*10, Y=y+(r()-.5)*10; scr.add(k<.4?fern(X,Y,12):k<.7?[...shroom(X,Y,9),...shroom(X+9,Y-4,5)]:[...flower(X,Y),...flower(X-7,Y+5)],ink); }); }
  return scr;
};
// The whole jungle as a model on a table, with base camp in front of it.
const C=A.C=36, N=C*4;
A.MAP={w:308,h:190,ox:153,oy:32}; A.CAMPMAP=[72,176];
A.mid=c=>c<0?A.CAMPMAP:[(c%4)*C+18,Math.floor(c/4)*C+18];
A.mapScene=function(tiles){
  const scr=new Iso.Screen(A.MAP.w,A.MAP.h,A.MAP.ox,A.MAP.oy,Q), count={temple:0,cave:0};
  tiles.forEach((t,c)=>{ const r=rng(c*71+t.mask), [x,y]=A.mid(c), x0=x-18, y0=y-18, open=d=>M.opens(t.mask,d), room=M.isRoom(t), n=room?count[t.type]++:0, ink=Iso.ink(room?(t.type==="temple"?["tides","embers"]:["whisper","hollow"])[n]:"trail");
    scr.add([box(x0,y0,-7,x0+C,y0+C,0,1,{plain:1,paint:(X,Y,z,l)=>z<-1?(z===-7||z===-2&&0?1:l*.7):X===N-1||Y===N-1?1:(X*7+Y*13)%23===0?1:0})],ink);
    const bone=Iso.ink("bone"); for(let d=0;d<4;d++) if(open(d)){ const X=DX[d], Y=DY[d]; scr.add([box(X>0?x-5:X<0?x0:x-5,Y>0?y-5:Y<0?y0:y-5,0,X<0?x+5:X>0?x0+C:x+5,Y<0?y+5:Y>0?y0+C:y+5,1,1.15,{plain:1})],bone); }
    if(t.type==="temple") scr.add([box(x-11,y-11,0,x+11,y+11,3),box(x-8,y-8,3,x+8,y+8,6),...[[-9,-9],[9,-9],[-9,9],[9,9]].flatMap(([a,b])=>[box(x+a-1.5,y+b-1.5,3,x+a+1.5,y+b+1.5,15),ball(x+a,y+b,16,2.2,2.2,2,2)])],ink);
    else if(t.type==="cave"){ scr.add([ball(x,y,1,12.5,12.5,13,.85),ball(x-7,y-7,2,8,8,10,.7),ball(x+8,y-8,1,6,6,7,.8),ball(x-8,y+8,1,6,6,7,.8)],ink); for(let d=0;d<4;d++) if(open(d)) scr.add([ball(x+DX[d]*10.5,y+DY[d]*10.5,2,DX[d]?3.5:4.5,DY[d]?3.5:4.5,7,0)],ink); }
    else { const spots=[[29,6],[6,29],[30,30]]; for(let d=0;d<4;d++) if(!open(d)) spots.push([18+DX[d]*12,18+DY[d]*12]);   // low plants, so that no trail is hidden
      scr.add(tree(x0+6,y0+6,8+r()*3,4.4),ink);
      spots.forEach(([a,b])=>{ const k=r(), X=x0+a+(r()-.5)*2, Y=y0+b+(r()-.5)*2; scr.add(k<.5?[ball(X,Y,1,3.6,3.6,3.4,.9)]:k<.75?fern(X,Y,4.5):shroom(X,Y,3.4),ink); }); } });
  const [x,y]=A.CAMPMAP, ink=Iso.ink("camp"); scr.add([box(x-24,y-20,-3,x+24,y+20,0,1,{plain:1,paint:(X,Y,z,l)=>z<-1?l:(X*7+Y*13)%31===0?1:0}),box(x-18,y-15,0,x+2,y+5,17,1,{plain:1,cut:(X,Y,z)=>z>16-Math.abs(Y-(y-5))*1.6,paint:(X,Y,z)=>X>=x+1?(Math.abs(Y-(y-5))<4-z*.35?0:.8):X%5===0?1:.6})],ink);
  return scr;
};
// Small sprites for the map and the camp fire
A.flame=i=>once("f"+i,()=>Iso.sprite([cone(0,0,2,i?17:14,4,.3,2),cone(i?2:-2,i?-1:1,2,i?10:12,3,.3,1.4),ball(0,0,4,3,3,3,2)],Q));
A.cards=n=>once("c"+n,()=>Iso.sprite(Array.from({length:n},(_,i)=>box(-7+(i%2),-5-(i%2),i*3,7+(i%2),5-(i%2),i*3+2,1.3)),Q));
A.cardsSmall=n=>once("d"+n,()=>Iso.sprite(Array.from({length:n},(_,i)=>box(-4,-3,i*2,4,3,i*2+1,1.6)),Q));
root.MoonArt=A;
})(window);
