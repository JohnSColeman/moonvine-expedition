/* =====================================================================
   MOONVINE EXPEDITION — rules engine (no page code)
   The host's phone holds the game state G. Every move is E.apply(G, seat, action), which checks
   the move and returns {ok, fx} or {ok:false, err}. Phones only ever see E.viewFor(G): the cards
   still face down in the rooms are counted, never named.

   Camp is only a way in: once on the map, explorers stay on it, and rooms are reached across the map.
   They can go back to camp when all 8 treasures are found. An explorer with no health left is knocked
   out: they stay where they fell, their turns are skipped, and the team can win without them.
   A turn: one move and one search, in either order, then End turn. Remedies can be used at any
   point in your turn. Actions: move {to}, search, place {dir}, remedy {id, at}, end,
   point {cell} (any player, any time: just a marker), drop {seat} (host only).
   Works in the browser as window.MoonEngine and in Node.
   ===================================================================== */
(function(root){
"use strict";
const M = typeof module!=="undefined" && module.exports ? require("./map.js") : root.MoonMap;
const E = {};
const CAMP = E.CAMP = M.CAMP;
E.COLOURS = ["coral","amber","jade","violet"];
E.TREASURES = {
  frog:"Jade Frog", crown:"Moonstone Crown", urn:"Painted Urn", chart:"Star Chart",
  bell:"Singing Bell", mirror:"Obsidian Mirror", seed:"Golden Seed", beetle:"Clockwork Beetle"
};
// n: how many of each are in the deck (10 dangers in all)
E.DANGERS = {
  vine:{name:"Snapping Vine", n:3, text:"All teeth, no manners."},
  mossback:{name:"Grumbling Mossback", n:2, text:"It was asleep. It isn't now."},
  rockslide:{name:"Rockslide", n:1, text:"The ceiling has come to meet you."},
  idol:{name:"Toppled Idol", n:1, text:"Four tonnes of disapproving stone."},
  gate:{name:"Rusted Gate", n:1, text:"It drops with a very final clang."},
  wasps:{name:"Lantern Wasps", n:1, text:"Pretty lights. Sharp ends."},
  mist:{name:"Choking Mist", n:1, text:"You can't see your own boots."}
};
E.REMEDIES = {
  rope:{name:"Rope and Pulley", clears:["rockslide","idol","gate"]},
  flare:{name:"Storm Flare", clears:["wasps","mist","mossback"]},
  mango:{name:"Ripe Mango", clears:["vine","mossback"]},
  pepper:{name:"Pepper Pouch", clears:["vine","mossback"]},
  smoke:{name:"Smoke Pot", clears:["wasps"]}
};
// Each room starts with the three traps of its kind. When an explorer stops in a room there is one
// 25% roll; if it hits, one of the traps left there goes off, at random, and is used up.
// Health for each explorer, by team size: 1, 2, 3 or 4 players. Smaller teams visit more rooms each, so they
// need more. Set from simulated games (tests/engine.js balance) so that an explorer's chance of being knocked
// out is about the same, roughly 1 in 8, whatever the size of the team.
E.HEALTH = [10, 6, 5, 4];
E.TRAP_CHANCE = 0.25;
E.TRAPS = {
  darts:{name:"Poison Darts", room:"temple", hurt:1, text:"Something in the wall goes pfft."},
  spikes:{name:"Spiked Pit", room:"temple", hurt:2, text:"The floor was only pretending."},
  boulder:{name:"Falling Boulder", room:"temple", hurt:3, text:"It has waited centuries for this."},
  snakes:{name:"Snake Pit", room:"cave", hurt:1, text:"They were having a quiet evening."},
  thorns:{name:"Poisonous Vine", room:"cave", hurt:2, text:"It only wanted a hug."},
  flame:{name:"Flaming Funnel", room:"cave", hurt:3, text:"A roar, then a great deal of light."}
};
// Still on their feet: neither gone home nor knocked out
E.standing = p => !p.gone && p.health>0;
const kindOf = E.kindOf = card => card.split(":")[1];             // "d:vine:2" -> "vine"
const isTreasure = E.isTreasure = card => card[0]==="t";
E.canClear = (remedy, card) => !!E.REMEDIES[remedy] && E.REMEDIES[remedy].clears.includes(kindOf(card));
E.nameOf = card => isTreasure(card) ? E.TREASURES[kindOf(card)] : E.DANGERS[kindOf(card)].name;
E.deck = () => Object.keys(E.TREASURES).map(k=>"t:"+k)
  .concat(...Object.entries(E.DANGERS).map(([k,d])=>Array.from({length:d.n},(_,i)=>"d:"+k+":"+i)));
const shuffle = (a, rnd) => { for(let i=a.length-1;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };

const pack = (n, rnd) => { const all=Object.keys(E.REMEDIES), some=shuffle(all.slice(),rnd).slice(0, Number.isInteger(n)?n:5); return all.filter(r=>some.includes(r)); };
// players: [{name, colour}] by seat. opts: exits (ways in and out of the map; 4 to 6 at random if not given),
// remedies (how many the team packs, 5 if not given; fewer is harder), quick (win on the 8th treasure,
// without walking home).
E.newGame = function(players, opts, rnd){
  rnd = rnd || Math.random; opts = opts || {};
  const tiles=M.generate(rnd, {exits:opts.exits||4+Math.floor(rnd()*3)}), deck=shuffle(E.deck(), rnd);
  const count={temple:0, cave:0}, health=E.HEALTH[players.length-1];
  const rooms=tiles.map((t,c)=>({t,c})).filter(x=>M.isRoom(x.t)).map(({t,c})=>{
    const n=count[t.type]++, name=(t.type==="temple" ? ["Temple of Tides","Temple of Embers"] : ["Whisper Cave","Hollow Cave"])[n];
    return {cell:c, kind:t.type, name, pile:deck.splice(0, t.type==="temple"?5:4),
      traps:Object.keys(E.TRAPS).filter(k=>E.TRAPS[k].room===t.type)}; });
  return {v:1, health, tiles, rooms, blocks:{}, remedies:pack(opts.remedies, rnd), found:[], cleared:[],
    players:players.map(p=>({name:p.name, colour:p.colour, at:CAMP, health, gone:false})),
    order:shuffle(players.map((_,i)=>i), rnd), turn:0, turnNo:1, moved:false, searched:false, walked:false, pending:null,
    opts:{quick:!!opts.quick}, log:[], over:null};
};
E.cur = G => G.order[G.turn];
E.roomAt = (G, cell) => G.rooms.find(r=>r.cell===cell) || null;

// ---------------------------------------------------------------- GETTING ABOUT
const key = E.blockKey = (cell, dir) => cell+":"+dir;
const open = (G, c, d, blocks) => M.linked(G.tiles,c,d) && !blocks[key(c,d)] && !blocks[key(M.next(c,d),M.opposite(d))];
// Every place one step away. Camp is outside the map and touches every way in.
function neighbours(G, at, blocks){
  if(at===CAMP) return M.exits(G.tiles).map(x=>({to:x.cell, dir:x.dir}));
  const out=[];
  for(let d=0;d<4;d++){
    if(M.next(at,d)<0){ if(M.opens(G.tiles[at].mask,d)) out.push({to:CAMP, dir:d}); }
    else if(open(G,at,d,blocks)) out.push({to:M.next(at,d), dir:d});
  }
  return out;
}
// Shortest walks from `from`: Map of place -> {prev, dir}. Camp can be the start or the end of a walk,
// never a way through.
E.walks = function(G, from, blocks){
  blocks = blocks || G.blocks;
  const seen=new Map([[from,null]]), queue=[from];
  while(queue.length){ const at=queue.shift(); if(at===CAMP && from!==CAMP) continue;
    for(const n of neighbours(G,at,blocks)) if(!seen.has(n.to)){ seen.set(n.to,{prev:at, dir:n.dir}); queue.push(n.to); } }
  return seen;
};
E.route = function(G, from, to){
  const seen=E.walks(G,from); if(!seen.has(to)) return null;
  const path=[]; for(let at=to; at!==from; at=seen.get(at).prev) path.unshift({to:at, dir:seen.get(at).dir});
  return path;
};
// Where a player can go: rooms, and camp once every treasure is found.
E.canGoHome = G => G.found.length===8;
E.destinations = (G, from) => { const seen=E.walks(G,from); return (E.canGoHome(G)?[CAMP]:[]).concat(G.rooms.map(r=>r.cell)).filter(c=>c!==from && seen.has(c)); };
// Entrances of a room that lead somewhere and are not blocked
E.openEntrances = (G, cell) => [0,1,2,3].filter(d=>open(G,cell,d,G.blocks));

// ---------------------------------------------------------------- CAN IT STILL BE DONE?
// True if, for some way of spending the remaining remedies, every explorer still standing on the map has a way out and
// somebody can get to every room that still hides a treasure. Blocked entrances can split the map into
// parts: a part with treasure needs an explorer in it already, or one still at camp to walk in.
E.hopeful = function(G){
  const team=G.players.filter(E.standing), out=team.filter(p=>p.at!==CAMP).map(p=>p.at), atCamp=team.length-out.length;
  const hiding=G.rooms.filter(r=>r.pile.some(isTreasure)).map(r=>r.cell);
  const fine=blocks=>{
    const reach=new Set(); for(const at of out) if(!reach.has(at)){ const seen=E.walks(G,at,blocks); if(!seen.has(CAMP)) return false; seen.forEach((_,c)=>reach.add(c)); }
    let spare=atCamp;
    for(const c of hiding) if(!reach.has(c)){ const seen=E.walks(G,c,blocks); if(!seen.has(CAMP) || !spare--) return false; seen.forEach((_,x)=>reach.add(x)); }
    return true;
  };
  const tryFrom=(i, blocks)=>{
    if(fine(blocks)) return true;
    if(i>=G.remedies.length) return false;
    for(const k in blocks) if(E.canClear(G.remedies[i], blocks[k])){ const b=Object.assign({},blocks); delete b[k]; if(tryFrom(i+1,b)) return true; }
    return tryFrom(i+1, blocks);
  };
  return tryFrom(0, G.blocks);
};
function settle(G, fx){
  if(G.over || G.pending) return;
  const team=G.players.filter(E.standing);
  if(!team.length) G.over={win:false, down:true};
  else if(G.found.length===8 && (G.opts.quick || team.every(p=>p.at===CAMP))) G.over={win:true};
  else if(!E.hopeful(G)){
    const seen=E.walks(G,CAMP), stuck=G.players.map((p,i)=>i).filter(i=>E.standing(G.players[i]) && !seen.has(G.players[i].at));
    G.over={win:false, stuck};
  }
  if(G.over) fx.push({k:"over", win:G.over.win});
}

// ---------------------------------------------------------------- MOVES
const DIRS=E.DIRS=["north","east","south","west"];
const no = err => ({ok:false, err});
const say = (G, seat, text) => { G.log.push({seat, text}); if(G.log.length>60) G.log.shift(); };
const placeName = E.placeName = (G, at) => at===CAMP ? "base camp" : (E.roomAt(G,at)||{name:"the trail"}).name;

// ---------------------------------------------------------------- THE SNEAKY THIEF
// At the end of a round in which somebody walked, a thief may take one treasure from camp: a 5% chance
// for each treasure the team has, and never once it has all 8. The treasure goes to the bottom of a
// cave's pile. Nothing is announced: no effect, no journal entry.
E.THIEF_CHANCE = 0.05;
// Which of these caves the thief uses: most dangers at its entrances, then nobody inside, then most
// cards left, then either one at random.
E.thiefCave = function(G, caves, rnd){
  const dangers=r=>Object.keys(G.blocks).filter(k=>k.split(":")[0]===String(r.cell)).length;
  const empty=r=>G.players.some(p=>!p.gone && p.at===r.cell) ? 0 : 1;
  for(const rank of [dangers, empty, r=>r.pile.length]){ const best=Math.max(...caves.map(rank)); caves=caves.filter(r=>rank(r)===best); }
  return caves[Math.floor(rnd()*caves.length)];
};
function thief(G, rnd){
  const n=G.found.length;
  if(G.over || !n || n>=8 || rnd()>=n*E.THIEF_CHANCE) return;
  const card=G.found[Math.floor(rnd()*n)];
  // Any cave will do, even one that is sealed for good: not every game can be won.
  E.thiefCave(G, G.rooms.filter(r=>r.kind==="cave"), rnd).pile.push(card); G.found=G.found.filter(c=>c!==card);
}

// ---------------------------------------------------------------- TRAPS
function trap(G, seat, room, fx, rnd){
  if(!room.traps.length || rnd()>=E.TRAP_CHANCE) return;
  const me=G.players[seat], id=room.traps.splice(Math.floor(rnd()*room.traps.length),1)[0], T=E.TRAPS[id];
  me.health=Math.max(0, me.health-T.hurt);
  say(G,seat,"set off a trap in "+room.name+": "+T.name+", "+T.hurt+" health lost"+(me.health?"":". Knocked out!"));
  fx.push({k:"trap", seat, id, health:me.health});
  if(!me.health && G.players.some(E.standing)) nextTurn(G,fx,rnd);
}

function nextTurn(G, fx, rnd){
  const was=G.turn;
  for(let i=0;i<G.order.length;i++){ G.turn=(G.turn+1)%G.order.length; if(E.standing(G.players[E.cur(G)])) break; }
  if(G.turn<=was){ if(G.walked) thief(G, rnd); G.walked=false; }   // everyone has had a turn: the round is over
  G.turnNo++; G.moved=false; G.searched=false; fx.push({k:"turn", seat:E.cur(G)});
}
// rnd: random numbers, for tests
E.apply = function(G, seat, a, rnd){
  rnd = rnd || Math.random;
  const fx=[], done=()=>{ settle(G,fx); return {ok:true, fx}; };
  if(!a || typeof a!=="object") return no("That move wasn't understood.");
  if(a.type==="point"){
    if(!G.players[seat] || !Number.isInteger(a.cell) || a.cell<CAMP || a.cell>15) return no("You can't point there.");
    return {ok:true, fx:[{k:"point", seat, cell:a.cell}], quiet:true};
  }
  if(G.over) return no("The expedition is over.");
  if(a.type==="drop"){   // the host carries on without a player who has left
    const p=G.players[a.seat]; if(seat!==-1 || !p || p.gone) return no("That player can't be dropped.");
    if(E.cur(G)===a.seat && G.pending){ G.blocks[key(G.pending.cell,G.pending.options[0])]=G.pending.card; G.pending=null; }
    p.gone=true; p.at=CAMP; say(G,a.seat,"went home early");
    if(E.cur(G)===a.seat) nextTurn(G,fx,rnd);
    return done();
  }
  if(seat!==E.cur(G)) return no("It isn't your turn.");
  const me=G.players[seat], room=E.roomAt(G,me.at);

  if(a.type==="remedy"){
    if(!G.remedies.includes(a.id)) return no("That remedy has been used.");
    const now=a.at==="pending", card=now ? G.pending&&G.pending.card : typeof a.at==="string" && Object.hasOwn(G.blocks,a.at) && G.blocks[a.at];
    if(!card) return no("There's no danger there.");
    if(!E.canClear(a.id,card)) return no(E.REMEDIES[a.id].name+" doesn't work on "+E.nameOf(card)+".");
    G.remedies=G.remedies.filter(r=>r!==a.id); G.cleared.push(card);
    if(now) G.pending=null; else delete G.blocks[a.at];
    say(G,seat,"used the "+E.REMEDIES[a.id].name+" on the "+E.nameOf(card)); fx.push({k:"remedy", id:a.id, card});
    return done();
  }
  if(G.pending){
    if(a.type!=="place") return no("Deal with the danger first.");
    if(!G.pending.options.includes(a.dir)) return no("That entrance can't be blocked.");
    const {card,cell}=G.pending; G.blocks[key(cell,a.dir)]=card; G.pending=null;
    say(G,seat,"let the "+E.nameOf(card)+" block the "+DIRS[a.dir]+" side of "+placeName(G,cell)); fx.push({k:"block", cell, dir:a.dir, card});
    return done();
  }
  switch(a.type){
    case "move": {
      if(G.moved) return no("You've already moved this turn.");
      if(a.to!==CAMP && !E.roomAt(G,a.to)) return no("Move to a room or to base camp.");
      if(a.to===me.at) return no("You're already there.");
      if(a.to===CAMP && !E.canGoHome(G)) return no("Nobody goes back to camp until all 8 treasures are found.");
      const path=E.route(G,me.at,a.to); if(!path) return no("There's no open way there across the map.");
      fx.push({k:"walk", seat, from:me.at, path}); me.at=a.to; G.moved=true; G.walked=true; say(G,seat,"walked to "+placeName(G,a.to));
      if(a.to!==CAMP) trap(G,seat,E.roomAt(G,a.to),fx,rnd);
      return done();
    }
    case "search": {
      if(!room) return no("There's nothing to search here.");
      if(G.searched) return no("You've already searched this turn.");
      if(!room.pile.length) return no("This room is empty.");
      const card=room.pile.shift(); G.searched=true;
      if(isTreasure(card)){ G.found.push(card); say(G,seat,"found the "+E.nameOf(card)+" in "+room.name); }
      else {
        const options=E.openEntrances(G,room.cell);
        say(G,seat,"met a danger in "+room.name+": "+E.nameOf(card));
        if(options.length) G.pending={card, cell:room.cell, options};
        else { G.cleared.push(card); say(G,seat,"saw it leave: every entrance is already blocked"); }
      }
      fx.push({k:"card", seat, card});
      return done();
    }
    case "end": nextTurn(G,fx,rnd); return done();
  }
  return no("That move wasn't understood.");
};

// What every phone may see. The game is cooperative, so all seats share one view.
E.viewFor = function(G){
  const V=JSON.parse(JSON.stringify(G));
  V.rooms.forEach(r=>{ r.left=r.pile.length; if(!G.over) delete r.pile; });
  return V;
};
if(typeof module!=="undefined" && module.exports) module.exports=E; else root.MoonEngine=E;
})(typeof window!=="undefined" ? window : this);
