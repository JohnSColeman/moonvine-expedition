/* =====================================================================
   MOONVINE EXPEDITION — map generator (no page code)
   The jungle is a 4x4 grid. Cells are numbered 0..15, row by row.
   Directions: 0 north, 1 east, 2 south, 3 west. A tile's openings are a bit mask.

   - Two caves sit on opposite corners. Each has two openings on adjacent sides, facing inward.
   - Two temples sit on opposite centre squares. Each has an opening on all four sides.
   - The other 12 squares take 3 crossroads, 3 T-junctions, 3 turns and 3 straights.

   generate() starts from a random deal and improves it by swapping and turning tiles until:
     1. every room entrance (12 in all) has a trail leading from it to an edge of the map,
        without going through another room;
     2. every room can be reached from every other without leaving the map (sometimes by way of
        another room);
     3. the number of ways in and out is what was asked for;
     4. few trails run into solid jungle or stop at the wall of a room.
   Works in the browser as window.MoonMap and in Node.
   ===================================================================== */
(function(root){
"use strict";
const M = {};
M.SIZE = 4; M.CAMP = -1;
const BASE = {cross:0b1111, tee:0b1110, turn:0b0011, straight:0b0101, temple:0b1111, cave:0b0011};
M.TURNS = {cross:1, tee:4, turn:4, straight:2};   // how many different ways each tile can be laid
M.DECK = ["cross","cross","cross","tee","tee","tee","turn","turn","turn","straight","straight","straight"];
const rotate = (mask, r) => ((mask<<r) | (mask>>(4-r))) & 15;
M.maskOf = (type, rot) => rotate(BASE[type], rot);
M.opens = (mask, d) => !!(mask>>d & 1);
M.opposite = d => (d+2)%4;
M.isRoom = t => t.type==="temple" || t.type==="cave";
// The cell next door in direction d, or -1 (off the map).
M.next = (c, d) => { const r=Math.floor(c/4), k=c%4;
  return d===0 ? (r>0?c-4:-1) : d===1 ? (k<3?c+1:-1) : d===2 ? (r<3?c+4:-1) : (k>0?c-1:-1); };
// Whether the opening on side d of cell c meets an opening next door.
M.linked = (tiles, c, d) => { const n=M.next(c,d); return n>=0 && M.opens(tiles[c].mask,d) && M.opens(tiles[n].mask,M.opposite(d)); };
// Ways in and out: trail openings on the edge of the map.
M.exits = tiles => { const out=[]; tiles.forEach((t,c)=>{ for(let d=0;d<4;d++) if(M.opens(t.mask,d) && M.next(c,d)<0) out.push({cell:c, dir:d}); }); return out; };

const cells = Array.from({length:16},(_,i)=>i);
const NEXT = cells.map(c=>[0,1,2,3].map(d=>M.next(c,d)));
// What is good and bad about a layout.
M.assess = function(tiles){
  const seen=new Set(), queue=[]; let exits=0, dead=0, entrances=0, served=0;
  const sides=new Set();
  for(const c of cells){
    const t=tiles[c];
    for(let d=0;d<4;d++){
      if(!M.opens(t.mask,d)) continue;
      const n=NEXT[c][d];
      if(n<0){ exits++; sides.add(d); if(!seen.has(c)){ seen.add(c); queue.push(c); } }
      else if(!M.opens(tiles[n].mask,M.opposite(d))) dead++;
    }
  }
  while(queue.length){ const c=queue.pop();
    for(let d=0;d<4;d++){ const n=NEXT[c][d]; if(n<0 || seen.has(n) || M.isRoom(tiles[n]) || !M.linked(tiles,c,d)) continue; seen.add(n); queue.push(n); } }
  // rooms that can be reached from the first one without leaving the map (other rooms may be on the way)
  const rooms=cells.filter(c=>M.isRoom(tiles[c])), met=new Set([rooms[0]]), q=[rooms[0]];
  while(q.length){ const at=q.pop(); for(let d=0;d<4;d++){ const n=NEXT[at][d]; if(n>=0 && !met.has(n) && M.linked(tiles,at,d)){ met.add(n); q.push(n); } } }
  const joined=rooms.filter(c=>met.has(c)).length;
  const stranded=cells.filter(c=>!M.isRoom(tiles[c]) && !seen.has(c)).length;
  for(const c of cells) if(M.isRoom(tiles[c])) for(let d=0;d<4;d++) if(M.opens(tiles[c].mask,d)){
    entrances++; if(M.linked(tiles,c,d) && seen.has(NEXT[c][d])) served++; }
  return {entrances, served, exits, exitSides:sides.size, dead, stranded, joined};
};
const scoreOf = (a, wantExits) => a.served*100 - Math.abs(a.exits-wantExits)*12 - a.dead*5 - a.stranded*20 - (4-a.joined)*150 + a.exitSides*4;

// rnd() gives numbers in [0,1). opts.exits: how many ways in and out to aim for.
M.generate = function(rnd, opts){
  rnd = rnd || Math.random;
  const want=(opts&&opts.exits)||4, pick=n=>Math.floor(rnd()*n);
  const tile=(type,rot)=>({type, rot, mask:M.maskOf(type,rot)});
  let best=null;
  for(let start=0; start<12; start++){
    const tiles=Array(16).fill(null);
    // caves: north-west + south-east corners, or north-east + south-west; openings face inward
    if(rnd()<0.5){ tiles[0]=tile("cave",1); tiles[15]=tile("cave",3); } else { tiles[3]=tile("cave",2); tiles[12]=tile("cave",0); }
    (rnd()<0.5 ? [5,10] : [6,9]).forEach(c=>{ tiles[c]=tile("temple",0); });
    const free=cells.filter(c=>!tiles[c]), deck=M.DECK.slice();
    for(let i=deck.length-1;i>0;i--){ const j=pick(i+1); [deck[i],deck[j]]=[deck[j],deck[i]]; }
    free.forEach((c,i)=>{ tiles[c]=tile(deck[i], pick(M.TURNS[deck[i]])); });
    let score=scoreOf(M.assess(tiles), want);
    for(let step=0, heat=60; step<1500; step++, heat*=0.996){
      const a=free[pick(12)], b=free[pick(12)], oldA=tiles[a], oldB=tiles[b];
      if(rnd()<0.5 && a!==b){ tiles[a]=tile(oldB.type, pick(M.TURNS[oldB.type])); tiles[b]=tile(oldA.type, pick(M.TURNS[oldA.type])); }
      else tiles[a]=tile(oldA.type, pick(M.TURNS[oldA.type]));
      const s=scoreOf(M.assess(tiles), want);
      if(s>=score || rnd()<Math.exp((s-score)/heat)) score=s; else { tiles[a]=oldA; tiles[b]=oldB; }
    }
    if(!best || score>best.score) best={tiles, score};
    const a=M.assess(best.tiles);
    if(a.served===a.entrances && a.exits===want && !a.stranded && a.joined===4 && a.dead<=4) break;
  }
  return best.tiles;
};
if(typeof module!=="undefined" && module.exports) module.exports=M; else root.MoonMap=M;
})(typeof window!=="undefined" ? window : this);
