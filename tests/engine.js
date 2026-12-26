// Map, rules and whole-game tests. With no argument it runs every part; the parts are independent,
// so they can run side by side:  node tests/engine.js maps | rules | bot | random
const assert=require('assert'), M=require('../map.js'), E=require('../engine.js'), bot=require('./bot.js');
const PART=process.argv[2], part=(name,fn)=>{ if(!PART || PART===name){ fn(); console.log(name+': passed'); } };
const rng=s=>()=>{ s|=0; s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const team=n=>Array.from({length:n},(_,i)=>({name:'P'+i, colour:E.COLOURS[i]}));

part('maps',()=>{
const dist={served:{},exits:{},dead:{},stranded:{}}, shapes=new Set(); const t0=Date.now(), MAPS=600; let slow=0;
for(let i=0;i<MAPS;i++) for(const exits of [4,5,6]){
  const t=Date.now(), tiles=M.generate(rng(i*7+exits+1000),{exits}), a=M.assess(tiles); slow=Math.max(slow,Date.now()-t);
  const n={}; tiles.forEach(x=>n[x.type]=(n[x.type]||0)+1);
  assert.deepStrictEqual(n,Object.assign({},n,{cross:3,tee:3,turn:3,straight:3,temple:2,cave:2}));
  const at=k=>tiles.map((x,c)=>x.type===k?c:-1).filter(c=>c>=0).join();
  assert(['0,15','3,12'].includes(at('cave'))); assert(['5,10','6,9'].includes(at('temple')));
  assert.strictEqual(a.entrances,12); assert(a.exits>=1);
  shapes.add(tiles.map(x=>x.type[0]+x.type[1]+x.rot).join());
  for(const k in dist){ const v=k==='exits'?`${exits}->${a[k]}`:a[k]; dist[k][v]=(dist[k][v]||0)+1; }
}
console.log('maps', MAPS*3, 'different', shapes.size, 'avg ms', ((Date.now()-t0)/MAPS/3).toFixed(1), 'slowest', slow, JSON.stringify(dist));
assert.deepStrictEqual(Object.keys(dist.served),['12'],'every room entrance is joined to a way out');
});

part('rules',()=>{
// ---- deck
const deck=E.deck(); assert.strictEqual(deck.length,18); assert.strictEqual(deck.filter(E.isTreasure).length,8); assert.strictEqual(new Set(deck).size,18);

// ---- rules on a set position
const setUp=(cards,opts)=>{ const G=E.newGame(team(2),opts,rng(3)); G.order=[0,1]; const r=G.rooms.find(r=>r.kind==='cave'); if(cards) r.pile=cards; return {G,r}; };
{ const {G,r}=setUp(['d:vine:0','t:frog']);
  assert(!E.apply(G,1,{type:'end'}).ok,'not your turn');
  assert(!E.apply(G,0,{type:'search'}).ok,'camp has nothing to search');
  assert(E.apply(G,0,{type:'move',to:r.cell}).ok); assert(!E.apply(G,0,{type:'move',to:E.CAMP}).ok,'one move a turn');
  assert(E.apply(G,0,{type:'search'}).ok); assert(G.pending && G.pending.options.length===2);
  assert(!E.apply(G,0,{type:'end'}).ok,'danger first');
  assert(!E.apply(G,0,{type:'remedy',id:'rope',at:'pending'}).ok,'wrong remedy');
  const d=G.pending.options[0]; assert(E.apply(G,0,{type:'place',dir:d}).ok); assert(G.blocks[r.cell+':'+d]);
  assert(!E.openEntrances(G,r.cell).includes(d)); assert(!E.apply(G,0,{type:'search'}).ok,'one search a turn');
  assert(E.apply(G,0,{type:'remedy',id:'mango',at:r.cell+':'+d}).ok); assert(!G.blocks[r.cell+':'+d] && !G.remedies.includes('mango'));
  assert(!E.apply(G,0,{type:'remedy',id:'pepper',at:'constructor'}).ok);
  assert(E.apply(G,0,{type:'end'}).ok); assert.strictEqual(E.cur(G),1); }
{ // sealed in with the right remedy: play on; with none: lost
  for(const have of [['rope'],['smoke']]){ const {G,r}=setUp(['d:idol:0','t:frog']); G.remedies=have; const [x,y]=E.openEntrances(G,r.cell);
    G.blocks[r.cell+':'+x]='d:vine:1'; E.apply(G,0,{type:'move',to:r.cell}); E.apply(G,0,{type:'search'}); assert(!G.over);
    assert(E.apply(G,0,{type:'place',dir:y}).ok);
    if(have[0]==='rope') assert(!G.over); else assert(G.over && !G.over.win && G.over.stuck.includes(0)); } }
{ // the 8th treasure: quick games end there, others when everybody is home
  for(const quick of [true,false]){ const {G,r}=setUp(['t:frog'],{quick}); G.found=E.deck().filter(E.isTreasure).filter(c=>c!=='t:frog'); G.rooms.forEach(x=>{ if(x!==r) x.pile=[]; });
    E.apply(G,0,{type:'move',to:r.cell}); E.apply(G,0,{type:'search'}); assert.strictEqual(!!G.over,quick);
    if(!quick){ E.apply(G,0,{type:'end'}); assert(!G.over); E.apply(G,1,{type:'end'}); E.apply(G,0,{type:'move',to:E.CAMP}); assert(G.over.win); } } }
{ const {G,r}=setUp(['d:gate:0']); E.apply(G,0,{type:'move',to:r.cell}); E.apply(G,0,{type:'search'});
  assert(!E.apply(G,0,{type:'drop',seat:0}).ok); assert(E.apply(G,-1,{type:'drop',seat:0}).ok); assert(!G.pending && E.cur(G)===1); E.apply(G,1,{type:'end'}); assert.strictEqual(E.cur(G),1); }

});

// ---- whole games: the bot, and random moves. After every move the cards must all be accounted for.
const all=G=>[...G.rooms.flatMap(r=>r.pile),...Object.values(G.blocks),...G.found,...G.cleared,...(G.pending?[G.pending.card]:[])].sort().join();
const want=E.deck().sort().join(), firsts=[0,0,0,0];
const play=(G,next,cap)=>{ let steps=0;
  while(!G.over && steps++<cap){
    const a=next(G), r=E.apply(G,E.cur(G),a); if(next===bot) assert(r.ok,JSON.stringify([a,r]));
    assert.strictEqual(all(G),want);
    if(!G.over) assert(!JSON.stringify(E.viewFor(G)).includes('"pile"'),'face-down cards never leave the host');
  }
  if(G.over && G.over.win) assert.strictEqual(G.found.length,8);
};
part('bot',()=>{
  for(const remedies of [5,3,1]){ let wins=0, turns=0; const N=600;
    for(let g=0;g<N;g++){ const n=1+g%4, G=E.newGame(team(n),{remedies},rng(g*31+remedies)); if(n===4) firsts[E.cur(G)]++;
      assert.strictEqual(G.remedies.length,remedies); play(G,bot,3000); assert(G.over); wins+=G.over.win?1:0; turns+=G.turnNo; }
    console.log(`  ${remedies} remedies: ${N} games, won ${(100*wins/N).toFixed(0)}%, average ${(turns/N).toFixed(1)} turns`); }
  console.log('  first player by seat (4 players):', firsts.join(' ')); assert(firsts.every(n=>n>70),'turn order is random');
});
// Random moves, legal or not: nothing may break. Aimless players can wander for a very
// long time, so an unfinished game is handed to the bot, which must be able to finish it.
part('random',()=>{ let ended=0, wins=0; const N=200;
  for(let g=0;g<N;g++){ const rnd=rng(g*17+5), G=E.newGame(team(1+g%4),{},rnd), ids=Object.keys(E.REMEDIES), p=x=>x[Math.floor(rnd()*x.length)];
    play(G,()=>p([{type:'move',to:p([-1,...G.rooms.map(r=>r.cell)])},{type:'search'},{type:'search'},{type:'place',dir:p([0,1,2,3])},{type:'end'},
      {type:'remedy',id:p(ids),at:p(Object.keys(G.blocks).concat('pending'))},{type:'nonsense'},{type:'move',to:'x'},null]),2000);
    if(G.over) ended++; else play(G,bot,500);
    assert(G.over,'no dead ends'); wins+=G.over.win?1:0; }
  console.log(`  ${N} games, ${ended} ended by themselves, ${wins} won`);
});
