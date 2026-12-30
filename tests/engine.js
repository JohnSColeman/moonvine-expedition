// Map, rules and whole-game tests. With no argument it runs every part; the parts are independent,
// so they can run side by side:  node tests/engine.js maps | rules | thief | traps | balance | bot | random
const assert=require('assert'), M=require('../map.js'), E=require('../engine.js'), bot=require('./bot.js');
const PART=process.argv[2], part=(name,fn)=>{ if(!PART || PART===name){ fn(); console.log(name+': passed'); } };
const rng=s=>()=>{ s|=0; s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const team=n=>Array.from({length:n},(_,i)=>({name:'P'+i, colour:E.COLOURS[i]}));

part('maps',()=>{
const dist={served:{},exits:{},dead:{},stranded:{},joined:{}}, shapes=new Set(); const t0=Date.now(), MAPS=600; let slow=0;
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
assert.deepStrictEqual(Object.keys(dist.joined),['4'],'all rooms are joined without leaving the map');
});

part('rules',()=>{
// ---- deck
const deck=E.deck(); assert.strictEqual(deck.length,18); assert.strictEqual(deck.filter(E.isTreasure).length,8); assert.strictEqual(new Set(deck).size,18);

// ---- rules on a set position
const setUp=(cards,opts)=>{ const G=E.newGame(team(2),opts,rng(3)); G.order=[0,1]; G.rooms.forEach(r=>r.traps=[]); const r=G.rooms.find(r=>r.kind==='cave'); if(cards) r.pile=cards; return {G,r}; };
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
{ // once on the map, stay on it: no going home early, and no going round the outside
  const {G}=setUp(), rooms=G.rooms.map(r=>r.cell), [a,b]=rooms;
  assert(!E.destinations(G,E.CAMP).includes(E.CAMP)); assert.deepStrictEqual(E.destinations(G,E.CAMP).sort(),rooms.slice().sort(),'any room from camp');
  E.apply(G,0,{type:'move',to:a}); E.apply(G,0,{type:'end'}); E.apply(G,1,{type:'end'});
  assert(!E.destinations(G,a).includes(E.CAMP)); assert(/until all 8/.test(E.apply(G,0,{type:'move',to:E.CAMP}).err)); assert.strictEqual(G.players[0].at,a);
  for(const x of rooms) for(const y of rooms) if(x!==y) assert(!E.route(G,x,y).some(s=>s.to===E.CAMP),'routes stay on the map');
  // two halves that join only outside the map: the left and right columns of a hand-made jungle
  const T=(type,rot)=>({type,rot,mask:M.maskOf(type,rot)}), v=()=>T('straight',0), t=Array.from({length:16},v); [0,5,10,15].forEach((c,i)=>t[c]=T(i%3?'temple':'cave',i%3?0:i?3:1));
  const H=E.newGame(team(2),{}); H.order=[0,1]; H.tiles=t; H.rooms.forEach((r,i)=>{ r.cell=[0,5,10,15][i]; r.kind=t[r.cell].type; r.pile=[]; }); H.players[0].at=5;
  assert(E.walks(H,5).has(E.CAMP) && E.walks(H,E.CAMP).has(10)); assert(!E.walks(H,5).has(10)); assert.strictEqual(E.route(H,5,10),null); assert(!E.apply(H,0,{type:'move',to:10}).ok,'no way round the outside');
  H.remedies=[]; H.rooms[2].pile=['t:frog']; assert(E.hopeful(H),'the explorer still at camp can fetch it'); H.players[1].at=5; assert(!E.hopeful(H),'nobody can reach it'); H.rooms[2].pile=[]; H.rooms[1].pile=['t:frog']; assert(E.hopeful(H));
  H.rooms[2].pile=['t:bell']; H.players=[{name:'x',at:E.CAMP}]; assert(!E.hopeful(H),'one explorer cannot enter both halves'); }
{ const {G,r}=setUp(['d:gate:0']); E.apply(G,0,{type:'move',to:r.cell}); E.apply(G,0,{type:'search'});
  assert(!E.apply(G,0,{type:'drop',seat:0}).ok); assert(E.apply(G,-1,{type:'drop',seat:0}).ok); assert(!G.pending && E.cur(G)===1); E.apply(G,1,{type:'end'}); assert.strictEqual(E.cur(G),1); }

});

part('thief',()=>{
  const T=E.deck().filter(E.isTreasure), blockCave=(G,r,n)=>[0,1,2,3].filter(d=>M.linked(G.tiles,r.cell,d)).slice(0,n).forEach((d,i)=>{ G.blocks[r.cell+':'+d]='d:vine:'+i; });
  const fresh={}, start=(n,held)=>{ const G=JSON.parse(fresh[n]=fresh[n]||JSON.stringify(E.newGame(team(n),{},rng(7)))); /* one map, copied */ G.order=G.order.map((_,i)=>i); G.rooms.forEach(r=>r.traps=[]); G.found=T.slice(0,held); G.rooms.forEach(r=>r.pile=r.pile.filter(c=>!G.found.includes(c))); return G; };
  const caves=G=>G.rooms.filter(r=>r.kind==='cave'), temple=G=>G.rooms.find(r=>r.kind==='temple').cell, sure=()=>0;
  const round=(G,rnd,walk)=>G.players.forEach((_,i)=>{ if(walk&&i===0) assert(E.apply(G,i,{type:'move',to:G.players[i].at===E.CAMP?temple(G):E.CAMP},rnd).ok); assert(E.apply(G,i,{type:'end'},rnd).ok); });
  // the chance: 5% for each treasure held, none at 0 or 8
  for(const held of [0,1,4,7,8]){ const rnd=rng(held+1), N=6000; let hits=0; for(let i=0;i<N;i++){ const G=start(1,held); G.opts.quick=false; round(G,rnd,true); if(G.found.length<held){ hits++; assert.strictEqual(G.found.length,held-1); } }
    const want=held===8?0:held*.05; assert(Math.abs(hits/N-want)<.02,`${held} held: ${hits/N}`); console.log(`  ${held} held: stolen in ${(100*hits/N).toFixed(1)}% of rounds (expected ${(100*want).toFixed(0)}%)`); }
  { // only when the round ends, once, only if somebody moved, and in silence
    const G=start(3,5); const before=G.log.length; E.apply(G,0,{type:'move',to:temple(G)},sure); E.apply(G,0,{type:'end'},sure); E.apply(G,1,{type:'end'},sure); assert.strictEqual(G.found.length,5,'not before everyone has acted');
    const r=E.apply(G,2,{type:'end'},sure); assert.strictEqual(G.found.length,4,'one at the end of the round'); assert.deepStrictEqual(r.fx.map(f=>f.k),['turn']); assert.strictEqual(G.log.length,before+1,'only the walk is in the journal');
    round(G,sure,false); assert.strictEqual(G.found.length,4,'nobody moved, no thief');
    const v=E.viewFor(G); assert(!JSON.stringify(v).includes('"pile"')); assert(!/thief|stolen/i.test(JSON.stringify(v)),'nothing gives the thief away'); }
  { const G=start(3,5); E.apply(G,0,{type:'move',to:temple(G)},sure); E.apply(G,0,{type:'end'},sure); E.apply(G,-1,{type:'drop',seat:2},sure); E.apply(G,1,{type:'end'},sure); assert.strictEqual(G.found.length,4,'a round still ends when a player has left'); }
  // which cave, at the bottom of its pile
  const lands=(set,rnd)=>{ const G=start(2,4), [a,b]=caves(G); a.pile=['d:mist:0']; b.pile=['d:gate:0']; set(G,a,b); const had=G.found.slice(); G.walked=true; G.turn=1; E.apply(G,1,{type:'end'},rnd||sure); const gone=had.find(c=>!G.found.includes(c)); const at=[a,b].findIndex(r=>r.pile.includes(gone)); if(at>=0) assert.strictEqual([a,b][at].pile.slice(-1)[0],gone); return at; };
  for(const w of [0,1]){ const pick=(a,b)=>w?[b,a]:[a,b];
    assert.strictEqual(lands((G,a,b)=>{ const [x,y]=pick(a,b); blockCave(G,x,1); G.players[0].at=x.cell; y.pile=['d:mist:0','d:gate:0']; }),w,'a: most dangers beats the rest');
    assert.strictEqual(lands((G,a,b)=>{ const [x,y]=pick(a,b); G.players[0].at=y.cell; y.pile=['d:mist:0','d:gate:0']; }),w,'b: nobody inside beats more cards');
    assert.strictEqual(lands((G,a,b)=>{ const [x]=pick(a,b); x.pile=['d:mist:0','d:gate:0']; }),w,'c: more cards');
    assert.strictEqual(lands((G,a,b)=>{ const [x,y]=pick(a,b); G.remedies=[]; blockCave(G,x,2); x.pile=[]; }),w,'even a cave that is sealed for good');
    assert.strictEqual(lands((G,a,b)=>{ const [x]=pick(a,b); G.remedies=['mango','pepper']; blockCave(G,x,2); }),w,'a sealed cave the remedies can open is fair game'); }
  { const G=start(2,4), [a]=caves(G); G.remedies=[]; G.rooms.forEach(r=>r.pile=[]); blockCave(G,a,2); G.walked=true; G.turn=1; E.apply(G,1,{type:'end'},sure); assert(G.over&&!G.over.win,'a treasure hidden out of reach loses the game'); }
  const rnd=rng(5); let first=0, n=0; for(let i=0;i<8000;i++){ const at=lands(()=>{},rnd); if(at>=0){ n++; first+=at===0?1:0; } } assert(Math.abs(first/n-.5)<.05); console.log(`  d: level caves are picked ${(100*first/n).toFixed(0)}% / ${(100-100*first/n).toFixed(0)}%`);
});

part('traps',()=>{
  const start=n=>{ const G=E.newGame(team(n),{},rng(11)); G.order=G.order.map((_,i)=>i); return G; }, kind=(G,k)=>G.rooms.find(r=>r.kind===k), dice=(...v)=>()=>v.length?v.shift():.99, sure=()=>0, never=()=>.99;
  const names={temple:{darts:1,spikes:2,boulder:3},cave:{snakes:1,thorns:2,flame:3}};
  { const G=start(4); [10,6,5,4].forEach((h,i)=>{ const g=E.newGame(team(i+1)); assert.strictEqual(g.health,h); assert(g.players.every(p=>p.health===h)); assert.strictEqual(E.viewFor(g).health,h); }); G.rooms.forEach(r=>assert.deepStrictEqual(r.traps,Object.keys(names[r.kind])));
    for(const k in E.TRAPS) assert.strictEqual(E.TRAPS[k].hurt,names[E.TRAPS[k].room][k]); }
  // each trap: right damage, used up, one per entry, in the journal; the turn goes on
  const fresh=JSON.stringify(start(2)), copy=()=>JSON.parse(fresh);
  for(const k in names) Object.keys(names[k]).forEach((id,i)=>{ const G=copy(), r=kind(G,k), x=E.apply(G,0,{type:'move',to:r.cell},dice(.2499,(i+.5)/3));
    assert.deepStrictEqual(x.fx.map(f=>f.k),['walk','trap']); assert.deepStrictEqual(x.fx[1],{k:'trap',seat:0,id,health:6-names[k][id]}); assert.strictEqual(G.players[0].health,6-names[k][id]); assert.strictEqual(G.players[1].health,6);
    assert(!r.traps.includes(id)&&r.traps.length===2); assert(G.log[G.log.length-1].text.includes(E.TRAPS[id].name)); assert.strictEqual(E.cur(G),0); assert(E.apply(G,0,{type:'search'}).ok); });
  { const G=copy(); E.apply(G,0,{type:'move',to:G.rooms[0].cell},dice(.25)); assert.strictEqual(G.players[0].health,6,'25% exactly is a miss'); }
  { // how often, and which: 25% in all, each trap equally
    const rnd=rng(77), n={}, N=12000; for(let i=0;i<N;i++){ const G=copy(), x=E.apply(G,0,{type:'move',to:kind(G,'cave').cell},rnd), t=x.fx.find(f=>f.k==='trap'); if(t) n[t.id]=(n[t.id]||0)+1; }
    const all=Object.values(n).reduce((a,b)=>a+b); assert(Math.abs(all/N-.25)<.015); assert(Object.values(n).length===3&&Object.values(n).every(v=>Math.abs(v/all-1/3)<.04)); console.log(`  a trap went off on ${(100*all/N).toFixed(1)}% of entries`, JSON.stringify(n)); }
  { // only where they stop: walking through a room is safe. And three entries use up three traps for good.
    let through=0; for(let s=0;s<60&&!through;s++){ const G=E.newGame(team(1),{},rng(s)); for(const a of G.rooms) for(const b of G.rooms) if(a!==b&&!through&&E.route(G,a.cell,b.cell).slice(0,-1).some(p=>E.roomAt(G,p.to))){ through=1; G.players[0].at=a.cell; b.traps=[]; E.apply(G,0,{type:'move',to:b.cell},sure); assert.strictEqual(G.players[0].health,10); assert(G.rooms.every(r=>r===b||r.traps.length===3)); } } assert(through);
    const G=start(3), r=kind(G,'temple'); [0,1,2].forEach(i=>{ E.apply(G,i,{type:'move',to:r.cell},sure); E.apply(G,i,{type:'end'},never); }); assert.deepStrictEqual(r.traps,[]); assert.deepStrictEqual(G.players.map(p=>p.health),[4,3,2]); G.players[0].at=E.CAMP; assert.deepStrictEqual(E.apply(G,0,{type:'move',to:r.cell},sure).fx.map(f=>f.k),['walk'],'nothing left to go off'); }
  { // knocked out: health stops at 0, turn passes at once, later turns are skipped, they stay put, and may still point
    const G=start(3), r=kind(G,'cave'); G.players[1].health=1; E.apply(G,0,{type:'end'},never); const x=E.apply(G,1,{type:'move',to:r.cell},dice(0,.99)); assert.deepStrictEqual(x.fx.map(f=>f.k),['walk','trap','turn']); assert.strictEqual(G.players[1].health,0); assert.strictEqual(E.cur(G),2); assert(!G.moved&&!G.searched);
    assert(!E.apply(G,1,{type:'search'}).ok); E.apply(G,2,{type:'end'},never); E.apply(G,0,{type:'end'},never); assert.strictEqual(E.cur(G),2,'skipped'); assert.strictEqual(G.players[1].at,r.cell); assert(E.apply(G,1,{type:'point',cell:3}).ok); assert(!G.over);
    // the others win without them, even if the fallen are sealed in
    G.found=E.deck().filter(E.isTreasure); G.rooms.forEach(q=>q.pile=[]); G.remedies=[]; [0,1,2,3].filter(d=>M.linked(G.tiles,r.cell,d)).forEach((d,i)=>{ G.blocks[r.cell+':'+d]='d:vine:'+i; }); E.apply(G,2,{type:'end'},never); assert(G.over&&G.over.win); }
  { // the last to be knocked out in a round still ends the round, so the thief may come
    const G=start(2); G.rooms.forEach(q=>q.pile=q.pile.filter(c=>c!=='t:frog')); G.found=['t:frog']; G.players[1].health=1; E.apply(G,0,{type:'end'},never); E.apply(G,1,{type:'move',to:G.rooms[0].cell},sure); assert.strictEqual(E.cur(G),0); assert.strictEqual(G.found.length,0); }
  { const G=start(2); G.players[0].health=0; G.players[1].health=1; G.turn=1; E.apply(G,1,{type:'move',to:G.rooms[0].cell},sure); assert.deepStrictEqual(G.over,{win:false,down:true}); }
  { const G=start(2); G.players[0].health=0; G.turn=1; E.apply(G,-1,{type:'drop',seat:1}); assert(G.over&&G.over.down,'the last one standing goes home'); }
});

// Traps should be about as deadly for each explorer whatever the size of the team. Players who sometimes
// stay put and sometimes roam; one team size only:  node tests/engine.js balance 2
part('balance',()=>{ const only=+process.argv[3], N=400;
  for(const n of only?[only]:[1,2,3,4]){ let down=0, wins=0; for(let g=0;g<N;g++) for(const remedies of [5,3,1]){ const r=rng(g*41+remedies*1e5+n*1e7), G=E.newGame(team(n),{remedies},r); let turn=0, stay=2, steps=0;
      while(!G.over && steps++<1500){ if(G.turnNo!==turn){ turn=G.turnNo; stay=r()<.5?2:-3; } E.apply(G,E.cur(G),bot(G,stay),r); } down+=G.players.filter(p=>!p.health).length; wins+=G.over&&G.over.win?1:0; }
    const c=down/(N*3*n); console.log(`  ${n} players, ${E.HEALTH[n-1]} health: each explorer knocked out in ${(100*c).toFixed(1)}% of games; ${(100*wins/N/3).toFixed(0)}% won`); assert(c>.08&&c<.18); }
});

// ---- whole games: the bot, and random moves. After every move the cards must all be accounted for.
const all=G=>[...G.rooms.flatMap(r=>r.pile),...Object.values(G.blocks),...G.found,...G.cleared,...(G.pending?[G.pending.card]:[])].sort().join();
const want=E.deck().sort().join(), firsts=[0,0,0,0];
let thefts=0, downs=0, wiped=0;
const play=(G,next,cap)=>{ let steps=0;
  while(!G.over && steps++<cap){
    const a=next(G), had=G.found.length, r=E.apply(G,E.cur(G),a); if(G.found.length<had) thefts++; if(next===bot) assert(r.ok,JSON.stringify([a,r]));
    assert.strictEqual(all(G),want);
    if(!G.over) assert(!JSON.stringify(E.viewFor(G)).includes('"pile"'),'face-down cards never leave the host');
  }
  if(G.over && G.over.win) assert.strictEqual(G.found.length,8);
};
part('bot',()=>{
  for(const remedies of [5,3,1]){ let wins=0, turns=0; const N=600;
    for(let g=0;g<N;g++){ const n=1+g%4, G=E.newGame(team(n),{remedies},rng(g*31+remedies)); if(n===4) firsts[E.cur(G)]++;
      assert.strictEqual(G.remedies.length,remedies); play(G,bot,3000); assert(G.over); wins+=G.over.win?1:0; turns+=G.turnNo; downs+=G.players.filter(p=>!p.health).length; wiped+=G.over.down?1:0; }
    console.log(`  ${(downs/N).toFixed(2)} knocked out a game, everyone in ${(100*wiped/N).toFixed(0)}%`); downs=wiped=0;
    console.log(`  ${(thefts/N).toFixed(2)} thefts a game`); thefts=0;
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
