// A sensible player, for tests and for measuring how hard the game is. It never looks at face-down cards.
const E=require('../engine.js'), M=require('../map.js');
module.exports=function choose(G){
  const seat=E.cur(G), me=G.players[seat], openAt=c=>E.openEntrances(G,c).length;
  if(G.pending){
    const {card,cell,options}=G.pending, cures=G.remedies.filter(r=>E.canClear(r,card)).sort((a,b)=>E.REMEDIES[a].clears.length-E.REMEDIES[b].clears.length);
    const left=E.roomAt(G,cell).pile.length;
    // keep two ways out while there are cards to turn
    if(cures.length && (options.length===1 || (options.length===2 && left>1 && G.found.length>3))) return {type:'remedy', id:cures[0], at:'pending'};
    // block the entrance whose loss leaves most of the map joined up
    const worth=d=>{ const b=Object.assign({},G.blocks,{[E.blockKey(cell,d)]:card}); const s=E.walks(G,E.CAMP,b); return (s.has(cell)?100:0)+s.size; };
    return {type:'place', dir:options.slice().sort((a,b)=>worth(b)-worth(a))[0]};
  }
  const home=E.walks(G,E.CAMP);
  const trapped=G.players.some(p=>!p.gone&&!home.has(p.at)) || G.rooms.some(r=>r.pile.length&&!home.has(r.cell));
  if(trapped) for(const id of G.remedies) for(const at in G.blocks) if(E.canClear(id,G.blocks[at])){
    const b=Object.assign({},G.blocks); delete b[at]; if(E.walks(G,E.CAMP,b).size>home.size) return {type:'remedy', id, at}; }
  if(G.found.length===8){ if(me.at!==E.CAMP && !G.moved && home.has(me.at)) return {type:'move', to:E.CAMP}; return {type:'end'}; }
  const room=E.roomAt(G,me.at), value=r=>r.pile.length?openAt(r.cell)*2-(openAt(r.cell)===1?10:0)+r.pile.length*0.1:-99;
  if(!G.searched){
    const best=G.rooms.filter(r=>r.pile.length&&(r.cell===me.at||(!G.moved&&E.route(G,me.at,r.cell)))).sort((a,b)=>value(b)-value(a))[0];
    if(best) return best.cell===me.at ? {type:'search'} : {type:'move', to:best.cell};
  }
  return {type:'end'};
};
