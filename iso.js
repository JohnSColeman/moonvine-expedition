/* =====================================================================
   MOONVINE EXPEDITION — isometric renderer
   Solid shapes are filled with voxels and seen from a fixed corner: x runs down-right (east),
   y down-left (south), z up. Every pixel is either black or one ink. Shading is an ordered dither.
   A depth is kept for each pixel, so objects pass behind and in front of each other correctly, and
   nearer objects get a black outline against whatever is behind them.
   ===================================================================== */
(function(root){
"use strict";
const I = {};
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>(v+.5)/16);
const LIGHT=[.16,.5,.86];                         // right faces, left faces, tops
I.INKS=[[0,0,0]]; const names={};
I.ink=(name,hex)=>{ if(hex){ names[name]=I.INKS.length; I.INKS.push([1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))); } return names[name]; };

// ---------------------------------------------------------------- SHAPES
// m: brightness (0 black, 1 normal, 2 always lit). cut(x,y,z): true where the shape is hollow.
I.box=(x0,y0,z0,x1,y1,z1,m,o)=>Object.assign({t:"box",a:[x0,y0,z0],b:[x1,y1,z1],m:m==null?1:m},o);
I.ball=(x,y,z,rx,ry,rz,m,o)=>Object.assign({t:"ball",c:[x,y,z],r:[rx,ry==null?rx:ry,rz==null?rx:rz],m:m==null?1:m},o);
I.cone=(x,y,z0,z1,r0,r1,m,o)=>Object.assign({t:"cone",c:[x,y],z:[z0,z1],r0,r1,m:m==null?1:m},o);
I.rod=(p,q,r,m,o)=>Object.assign({t:"rod",p,q,r,m:m==null?1:m},o);
const lit=(x,y,z)=>{ const l=Math.hypot(x,y,z)||1; return Math.max(.07,Math.min(1.1,((x*LIGHT[0]+y*LIGHT[1]+z*LIGHT[2])/l-.12)*1.45)); };
function shape(p,s,turn){
  const f=v=>v*s, sw=a=>turn?[a[1],a[0],a[2]]:a; let bb, inside, shade;
  if(p.t==="box"){ const a=sw(p.a).map(v=>Math.round(v*s)), b=sw(p.b).map((v,i)=>Math.max(a[i]+1,Math.round(v*s))); bb=[a,b.map(v=>v-1)];
    inside=(x,y,z)=>x>=a[0]&&x<b[0]&&y>=a[1]&&y<b[1]&&z>=a[2]&&z<b[2];
    shade=(x,y,z)=>{ const X=x===b[0]-1, Y=y===b[1]-1, Z=z===b[2]-1;
      if(!p.plain && (X&&Y||X&&Z||Y&&Z||Z&&(x===a[0]||y===a[1])||(X&&y===a[1])||(Y&&x===a[0]))) return 1;
      return Z?LIGHT[2]*.8:Y?LIGHT[1]:LIGHT[0]; }; }
  else if(p.t==="ball"){ const c=sw(p.c).map(f), r=sw(p.r).map(v=>Math.max(.6,v*s)); bb=[c.map((v,i)=>Math.floor(v-r[i])),c.map((v,i)=>Math.ceil(v+r[i]))];
    inside=(x,y,z)=>((x-c[0])/r[0])**2+((y-c[1])/r[1])**2+((z-c[2])/r[2])**2<=1; shade=(x,y,z)=>lit((x-c[0])/r[0]**2,(y-c[1])/r[1]**2,(z-c[2])/r[2]**2); }
  else if(p.t==="cone"){ const c=sw([p.c[0],p.c[1],0]).map(f), z0=Math.round(p.z[0]*s), z1=Math.max(z0+1,Math.round(p.z[1]*s)), R=Math.max(p.r0,p.r1)*s, at=z=>s*(p.r0+(p.r1-p.r0)*(z-z0)/(z1-z0)), k=s*(p.r0-p.r1)/(z1-z0);
    bb=[[Math.floor(c[0]-R),Math.floor(c[1]-R),z0],[Math.ceil(c[0]+R),Math.ceil(c[1]+R),z1-1]];
    inside=(x,y,z)=>z>=z0&&z<z1&&Math.hypot(x-c[0],y-c[1])<=at(z)+.01; shade=(x,y,z)=>z===z1-1&&p.r1*s>1?LIGHT[2]*.8:lit((x-c[0]),(y-c[1]),k*at(z)); }
  else { const P=sw(p.p).map(f), Q=sw(p.q).map(f), r=Math.max(.6,p.r*s), d=Q.map((v,i)=>v-P[i]), L=d[0]**2+d[1]**2+d[2]**2||1;
    const near=(x,y,z)=>{ const k=Math.min(1,Math.max(0,((x-P[0])*d[0]+(y-P[1])*d[1]+(z-P[2])*d[2])/L)); return [x-P[0]-k*d[0],y-P[1]-k*d[1],z-P[2]-k*d[2]]; };
    bb=[P.map((v,i)=>Math.floor(Math.min(v,Q[i])-r)),P.map((v,i)=>Math.ceil(Math.max(v,Q[i])+r))]; inside=(x,y,z)=>{ const n=near(x,y,z); return n[0]**2+n[1]**2+n[2]**2<=r*r; }; shade=(x,y,z)=>lit(...near(x,y,z)); }
  if(p.cut){ const solid=inside; inside=(x,y,z)=>solid(x,y,z)&&!p.cut(x/s,y/s,z/s); }
  return {bb,inside,shade};
}
// Calls put(sx, sy, depth, lit) for every visible voxel of a list of shapes.
function raster(shapes,s,turn,put){
  for(const p of shapes){ const {bb:[a,b],inside,shade}=shape(p,s,turn);
    for(let z=a[2];z<=b[2];z++) for(let y=a[1];y<=b[1];y++) for(let x=a[0];x<=b[0];x++){
      if(!inside(x,y,z)||(inside(x+1,y,z)&&inside(x,y+1,z)&&inside(x,y,z+1))) continue;
      const sx=x-y, sy=((x+y)>>1)-z, base=p.m===0?0:p.m>=2?2:(p.paint?p.paint(Math.floor(x/s),Math.floor(y/s),Math.floor(z/s),shade(x,y,z)):shade(x,y,z))*p.m;
      for(let i=0;i<2;i++) put(sx+i,sy,x+y+z,base>BAYER[((sy&3)<<2)+((sx+i)&3)]?1:0); } }
}

// ---------------------------------------------------------------- SPRITES AND SCREENS
I.sprite=function(shapes,scale,turn){
  const m=new Map(); raster(shapes,scale||1,turn,(x,y,d,l)=>{ const k=(y+2048)*4096+x+2048, o=m.get(k); if(!o||d>=o[2]) m.set(k,[x,y,d,l]); });
  const n=m.size, S={n,x:new Int16Array(n),y:new Int16Array(n),d:new Int16Array(n),l:new Uint8Array(n),bb:[1e4,1e4,-1e4,-1e4]}; let i=0;
  for(const [x,y,d,l] of m.values()){ S.x[i]=x; S.y[i]=y; S.d[i]=d; S.l[i++]=l; S.bb=[Math.min(S.bb[0],x),Math.min(S.bb[1],y),Math.max(S.bb[2],x),Math.max(S.bb[3],y)]; }
  return S;
};
// q: pixels per model unit. Positions are always given in model units.
I.Screen=function(w,h,ox,oy,q){ q=q||1; w=Math.round(w*q); h=Math.round(h*q); Object.assign(this,{w,h,q,ox:Math.round(ox*q),oy:Math.round(oy*q),d:new Int16Array(w*h).fill(-9999),k:new Uint8Array(w*h)}); };
const SP=I.Screen.prototype;
SP.copy=function(o){ this.d.set(o.d); this.k.set(o.k); };
SP.add=function(shapes,ink){ const {w,h,ox,oy,d,k}=this; raster(shapes,this.q,false,(x,y,dd,l)=>{ x+=ox; y+=oy; if(x<0||y<0||x>=w||y>=h) return; const i=y*w+x; if(dd>=d[i]){ d[i]=dd; k[i]=l?ink:0; } }); };
SP.put=function(S,x,y,z,ink){ x*=this.q; y*=this.q; z*=this.q; const X=Math.round(x-y)+this.ox, Y=Math.round((x+y)/2-z)+this.oy, D=Math.round(x+y+z), {w,h,d,k}=this;
  for(let i=0;i<S.n;i++){ const px=S.x[i]+X, py=S.y[i]+Y; if(px<0||py<0||px>=w||py>=h) continue; const j=py*w+px, dd=S.d[i]+D; if(dd>=d[j]){ d[j]=dd; k[j]=S.l[i]?ink:0; } } };
// Paint to a canvas, enlarged by whole pixels so that the dither stays even.
SP.show=function(canvas,zoom){
  const {w,h,d,k}=this, c=this.tmp||(this.tmp=Object.assign(document.createElement("canvas"),{width:w,height:h})), g=c.getContext("2d"), im=this.im||(this.im=g.createImageData(w,h)), a=im.data;
  for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i++){ let c=k[i];
    if(c){ const e=d[i]+7; if((x>0&&d[i-1]>e)||(x<w-1&&d[i+1]>e)||(y>0&&d[i-w]>e)||(y<h-1&&d[i+w]>e)) c=0; }
    const q=I.INKS[c], j=i*4; a[j]=q[0]; a[j+1]=q[1]; a[j+2]=q[2]; a[j+3]=c||d[i]>-9999||!this.clear?255:0; }
  g.putImageData(im,0,0); if(canvas.width!==w*zoom){ canvas.width=w*zoom; canvas.height=h*zoom; }
  const G=canvas.getContext("2d"); G.imageSmoothingEnabled=false; G.clearRect(0,0,w*zoom,h*zoom); G.drawImage(c,0,0,w*zoom,h*zoom);
};
// One object as a picture for buttons and cards
I.picture=function(S,ink,w,h){ const [a,b,c,e]=S.bb, W=w||Math.max(c-a,e-b)+3, H=h||W, s=new I.Screen(W,H,Math.round((W-(c-a+1))/2)-a,h?H-2-e:Math.round((H-(e-b+1))/2)-b); s.clear=true; s.put(S,0,0,0,ink);
  const cv=document.createElement("canvas"); s.show(cv,4); return cv.toDataURL(); };
root.Iso=I;
})(window);
