// A sensible player, for tests and for measuring how hard the game is. It never looks at face-down cards.
const E=require('../engine.js');
module.exports=function choose(G, stay=2){
  const seat=E.cur(G), me=G.players[seat], openAt=c=>E.openEntrances(G,c).length;
  const cures=card=>G.remedies.filter(r=>E.canClear(r,card)).sort((a,b)=>E.REMEDIES[a].clears.length-E.REMEDIES[b].clears.length);
  // how well the team can still get about: explorers with a way out, then rooms with cards somebody can reach
  const worth=blocks=>{ const reach=new Set(); let free=0, size=0;
    for(const p of G.players) if(E.standing(p)){ const s=E.walks(G,p.at,blocks); if(s.has(E.CAMP)) free++; size=Math.max(size,s.size); s.forEach((_,c)=>reach.add(c)); }
    return free*1000+G.rooms.filter(r=>r.pile.length&&reach.has(r.cell)).length*100+size; };
  const now=worth(G.blocks);
  if(G.pending){
    const {card,cell,options}=G.pending, ids=cures(card), left=E.roomAt(G,cell).pile.length;
    const scored=options.map(d=>({d,w:worth(Object.assign({},G.blocks,{[E.blockKey(cell,d)]:card}))})).sort((a,b)=>b.w-a.w);
    const splits=Math.floor(scored[0].w/100)<Math.floor(now/100);
    if(ids.length && (splits || (options.length===2 && left>1 && G.found.length>3))) return {type:'remedy', id:ids[0], at:'pending'};
    return {type:'place', dir:scored[0].d};
  }
  const best=[]; for(const at in G.blocks) for(const id of cures(G.blocks[at])){ const b=Object.assign({},G.blocks); delete b[at]; best.push({id,at,w:worth(b)}); }
  best.sort((a,b)=>b.w-a.w); if(best[0] && Math.floor(best[0].w/100)>Math.floor(now/100)) return {type:'remedy', id:best[0].id, at:best[0].at};
  const dest=G.moved?[]:E.destinations(G,me.at);
  if(G.found.length===8) return dest.includes(E.CAMP) ? {type:'move', to:E.CAMP} : {type:'end'};
  // stay: how much it prefers the room it is in, which avoids the risk of a trap
  const value=r=>(r.cell===me.at?stay:0)+openAt(r.cell)*2-(openAt(r.cell)===1?10:0)+r.pile.length*0.1;
  if(!G.searched){
    const to=G.rooms.filter(r=>r.pile.length&&(r.cell===me.at||dest.includes(r.cell))).sort((a,b)=>value(b)-value(a))[0];
    if(to) return to.cell===me.at ? {type:'search'} : {type:'move', to:to.cell};
  }
  // Nothing to do here. If somebody is cut off, look for remedies that only help together.
  if(!G.searched){ let top={w:now,first:null};
    const plan=(i,blocks,first)=>{ const w=worth(blocks); if(first && Math.floor(w/100)>Math.floor(top.w/100)) top={w,first}; if(i<G.remedies.length){ plan(i+1,blocks,first);
      for(const at in blocks) if(E.canClear(G.remedies[i],blocks[at])){ const b=Object.assign({},blocks); delete b[at]; plan(i+1,b,first||{type:'remedy',id:G.remedies[i],at}); } } };
    plan(0,G.blocks,null); if(top.first) return top.first; }
  return {type:'end'};
};
