/* =====================================================================
   MOONVINE EXPEDITION — the page: lobby, pairing, board and turns.
   The networking follows Hot Off The Press! (own-phone edition): net.js opens the connections; the
   host's phone runs the engine, saves after every move and sends every phone the new view.
     guest -> host: hello, colour, action      host -> guest: welcome, reject, lobby, up, fx, status, err, bye
   ===================================================================== */
"use strict";
const NET=HotNet, E=MoonEngine, M=MoonMap, ART=MoonArt, CAMP=E.CAMP;
const APP="moonvine", APP_VERSION="4";     // host and guests must match
const HOST_KEY="moonvine-host", CLIENT_KEY="moonvine-client", NAME_KEY="moonvine-name", RELAY_KEY="moonvine-relay", HOTPRESS_RELAY_KEY="hotpress-p2p-relay", SOUND_KEY="moonvine-sound";
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store={get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }, del(k){ try{ localStorage.removeItem(k); }catch(e){} }};
let mode=null, mySeat=0, G=null, V=null;   // G: the full game (host only). V: what this phone may see.
const net={lobby:[], rev:0, gid:null, seq:0, link:null, pairing:null, joining:null, missing:[], ended:false};
const clientId=store.get(CLIENT_KEY)||(()=>{ const id="k"+Math.random().toString(36).slice(2,10)+Date.now().toString(36); store.set(CLIENT_KEY,id); return id; })();
const myName=()=>$("#my-name").value.trim();
const list=a=>a.length<2 ? a.join("") : a.slice(0,-1).join(", ")+" and "+a[a.length-1];
const inGame=()=>!$("#game").classList.contains("hidden");
const calm=()=>matchMedia("(prefers-reduced-motion:reduce)").matches;

const ERR={
  code:"That isn't a game code. Check it and try again.", notOffer:"That's a reply code. Scan the code on the host's phone.",
  notAnswer:"That's a host's code. Scan the code on the new player's phone.", version:"The phones have different versions of the game. Reload the page on both.",
  otherGame:"That code is for a different game.",
  connect:"The phones couldn't connect. Are they on the same Wi-Fi? Guest and office Wi-Fi often block this: try a phone's hotspot.",
  full:"That expedition already has 4 explorers.", started:"That expedition has already left.", paused:"The game is paused until everyone is back.", lostHost:"Lost the connection to the host."};
const netErr=e=>ERR[e&&e.message]||ERR.connect;
let flashTimer=null;
function flash(msg){ const f=$("#flash"); f.textContent=msg; f.classList.add("on"); clearTimeout(flashTimer); flashTimer=setTimeout(()=>f.classList.remove("on"), 3200); }
let modalBack=null;
function openModal(html){ modalBack=document.activeElement; $("#modal-body").innerHTML=html; $("#modal").classList.remove("hidden"); const b=$("#modal-body button"); if(b) b.focus({preventScroll:true}); }
function closeModal(){ $("#modal").classList.add("hidden"); $("#modal-body").innerHTML=""; if(modalBack&&modalBack.isConnected) modalBack.focus({preventScroll:true}); }

// ================= LOBBY
// The relay login typed here or, until one is, the login Hot Off The Press! saved on this phone (both games
// are published on the same site, so they share browser storage). Clearing the boxes turns the relay off here only.
function getRelay(){ try{ const r=JSON.parse(store.get(RELAY_KEY)||store.get(HOTPRESS_RELAY_KEY)); return r&&r.u&&r.c?r:null; }catch(e){ return null; } }
function showRelay(){ $("#relay-state").textContent=getRelay()?"on":"off"; }
function saveRelay(){ const u=$("#relay-user").value.trim(), c=$("#relay-pass").value.trim(); if(u&&c) store.set(RELAY_KEY,JSON.stringify({u,c})); else store.set(RELAY_KEY,"{}"); showRelay(); }
$("#relay-user").onchange=saveRelay; $("#relay-pass").onchange=saveRelay;
function showLobby(){
  keepAwake(); $("#mode-box").classList.add("hidden"); $("#lobby").classList.remove("hidden");
  const host=mode==="host"; $("#lobby-title").textContent=host?"Your expedition":"Joining an expedition";
  ["#host-opts","#btn-add","#btn-start"].forEach(s=>$(s).classList.toggle("hidden",!host)); $("#join-box").classList.toggle("hidden",host);
}
function needName(){ if(myName()){ store.set(NAME_KEY,myName()); return true; } flash("Please type your name first."); $("#my-name").focus(); return false; }
const live=p=>!!(p&&p.link&&!p.link.closed);
const freeColour=want=>{ const used=net.lobby.map(p=>p.colour); return want&&E.COLOURS.includes(want)&&!used.includes(want) ? want : E.COLOURS.find(c=>!used.includes(c)); };
const ROUTE={direct:"connected directly", public:"connected via the router", relay:"connected via the relay"};
const lobbyPlayers=()=>net.lobby.map((p,i)=>({name:p.name, colour:p.colour, on:i===0||live(p), route:i&&live(p)?p.link.route:null}));
function renderLobby(L){
  $("#lobby-list").innerHTML=L.map((p,i)=>`<div class="lob-row">${ART.pawnIcon(p.colour)}<b>${esc(p.name)}</b>${i===mySeat?" (you)":""}<span class="st">${i===0?"host":p.on?ROUTE[p.route]||"connected":"disconnected"}</span></div>`).join("");
  $("#colour-box").classList.toggle("hidden",!L[mySeat]);
  if(L[mySeat]){ $("#colours").innerHTML=E.COLOURS.map(c=>`<button data-c="${c}" aria-pressed="${L[mySeat].colour===c}" ${L.some((p,i)=>i!==mySeat&&p.colour===c)?"disabled":""}>${ART.pawnIcon(c)}${c}</button>`).join("");
    $("#colours").querySelectorAll("button").forEach(b=>b.onclick=()=>{ if(mode==="host") setColour(0,b.dataset.c); else if(net.link) net.link.send({t:"colour",c:b.dataset.c}); }); }
  if(mode==="host"){ $("#btn-add").disabled=net.lobby.length>=4||!!net.pairing; $("#btn-start").disabled=!!net.pairing; $("#btn-start").textContent=net.lobby.length>1?"Start the expedition":"Start alone"; }
}
function setColour(seat,c){ if(G||!E.COLOURS.includes(c)||net.lobby.some((p,i)=>i!==seat&&p.colour===c)) return; net.lobby[seat].colour=c; broadcastLobby(); }
const toAll=m=>net.lobby.forEach(p=>{ if(live(p)) p.link.send(m); });
function broadcastLobby(){ const players=lobbyPlayers(); toAll({t:"lobby",players}); renderLobby(players); }

// ================= HOST
$("#btn-host").onclick=()=>{ if(!needName()) return;
  mode="host"; mySeat=0; net.gid="g"+Math.random().toString(36).slice(2,8); net.lobby=[{name:myName(), colour:"coral", link:null, clientId}];
  const r=getRelay(); $("#relay-user").value=r?r.u:""; $("#relay-pass").value=r?r.c:""; showRelay(); showLobby(); renderLobby(lobbyPlayers()); };
const hostUI=()=>G?renderPause():renderLobby(lobbyPlayers());
// Pair one phone, drawing the steps into `box`. `seat` is set for a rejoin code.
async function hostPair(box, seat){
  if(net.pairing||net.preparing) return; net.preparing=true;
  box.innerHTML=`<p>Preparing a code (the camera may turn on for a moment, to find this phone's Wi-Fi address)…</p>`;
  let pairing; const release=await cameraOn();
  try{ pairing=await NET.hostOffer({g:APP, gid:net.gid, host:net.lobby[0].name, v:APP_VERSION}, getRelay()); }
  catch(e){ box.innerHTML=""; flash(netErr(e)); return; } finally{ release(); net.preparing=false; }
  net.pairing=pairing; hostUI();
  box.innerHTML=`<div class="pair"><p>${seat==null?"On the new player's phone: open this page, type a name, tap <b>Join a game</b> and scan this code.":`On ${esc(net.lobby[seat].name)}'s phone: scan this code to come back.`}</p>
    <div class="qr">${NET.qrSVG(pairing.code)}</div>${codeTextHTML("offer-text",pairing.code)}
    <p>Their phone then shows a code of its own.</p><button class="primary" id="btn-scan-reply">Scan their reply</button>
    ${pasteHTML("reply-paste","btn-use-reply","…or paste their reply code")}<div class="row"><button id="btn-pair-cancel">Cancel</button></div></div>`;
  wireCopy("offer-text"); const q=s=>box.querySelector(s);
  const done=()=>{ if(net.pairing===pairing){ net.pairing=null; box.innerHTML=""; } hostUI(); };
  const useReply=async code=>{
    try{ await pairing.accept(code); }catch(e){ flash(netErr(e)); return; }
    box.innerHTML="<p>Connecting…</p>"; let timer;
    const fail=()=>{ if(net.pairing!==pairing) return; clearTimeout(timer); const d=pairing.diag(); pairing.cancel(); done(); box.innerHTML=failHTML(d)+`<button class="primary pf-retry">Try again</button>`; q(".pf-retry").onclick=()=>hostPair(box,seat); };
    timer=setTimeout(fail,20000);
    pairing.pc.addEventListener("iceconnectionstatechange",()=>{ if(pairing.pc.iceConnectionState==="failed") fail(); });
    pairing.link.then(link=>{ clearTimeout(timer); done(); hostAdopt(link,seat); },()=>{});
  };
  q("#btn-scan-reply").onclick=()=>scanCode(useReply); q("#btn-use-reply").onclick=()=>useReply(q("#reply-paste").value);
  q("#btn-pair-cancel").onclick=()=>{ pairing.cancel(); done(); };
}
$("#btn-add").onclick=()=>hostPair($("#pair-box"));
const refuse=(link,why)=>{ link.send({t:"reject",why}); setTimeout(()=>link.close(),500); };
function hostAdopt(link, seatFor){
  link.onmessage=m=>{
    const seat=net.lobby.findIndex(p=>p.link===link);
    if(m.t==="hello" && seat<0){
      if(m.g!==APP||m.v!==APP_VERSION) return refuse(link,"version");
      if(G) return hostRejoin(link,m,seatFor);
      if(net.lobby.length>=4) return refuse(link,"full");
      const base=String(m.name||"").trim().slice(0,16)||"Explorer"; let name=base;
      for(let k=2; net.lobby.some(p=>p.name.toLowerCase()===name.toLowerCase()); k++) name=base.slice(0,13)+" "+k;
      net.lobby.push({name, colour:freeColour(), link, clientId:m.clientId});
      link.send({t:"welcome", seat:net.lobby.length-1, gid:net.gid}); broadcastLobby();
      NET.route(link.pc).then(r=>{ link.route=r; if(!G) broadcastLobby(); });
    }
    else if(m.t==="colour" && seat>0) setColour(seat,m.c);
    else if(m.t==="action" && G && seat>0) hostApply(seat,m.a);
  };
  link.onclose=()=>{
    const i=net.lobby.findIndex(p=>p.link===link); if(i<0) return;
    if(!G){ net.lobby.splice(i,1); net.lobby.forEach((p,k)=>{ if(live(p)) p.link.send({t:"welcome",seat:k,gid:net.gid}); }); broadcastLobby(); return; }
    if(!G.over && !G.players[i].gone) flash(net.lobby[i].name+" has lost the connection.");
    hostStatus();
  };
}
// Back in mid-game: to the seat the rejoin code was made for, or the missing seat this phone held before.
function hostRejoin(link, m, seatFor){
  const gone=missingSeats(), seat=seatFor!=null?seatFor:net.lobby.findIndex((p,i)=>p.clientId===m.clientId&&gone.includes(i));
  if(!gone.includes(seat)) return refuse(link,"started");
  Object.assign(net.lobby[seat],{link,clientId:m.clientId}); link.send({t:"welcome",seat,gid:net.gid}); save(); hostStatus();
}
const missingSeats=()=>G&&!G.over ? net.lobby.map((_,i)=>i).filter(i=>i>0&&!live(net.lobby[i])&&!G.players[i].gone) : [];
function hostStatus(){ toAll({t:"status", missing:missingSeats().map(i=>net.lobby[i].name)}); net.rev++; hostSend([]); renderPause(); }
function startGame(){
  G=E.newGame(net.lobby.map(p=>({name:p.name,colour:p.colour})), {remedies:+$("#opt-remedies").value, quick:$("#opt-end").value==="quick"});
  G.id=Math.random().toString(36).slice(2); net.rev++; save(); enterGame(); toAll({t:"status",missing:[]}); hostSend([{k:"start"}]);
}
$("#btn-start").onclick=()=>{ if(!net.pairing&&!net.preparing) startGame(); };
function hostApply(seat, a){
  const bad=err=>{ if(seat<=0) flash(err); else if(live(net.lobby[seat])) net.lobby[seat].link.send({t:"err",err}); };
  if(missingSeats().length && seat!==-1) return bad(ERR.paused);
  const r=E.apply(G,seat,a); if(!r.ok) return bad(r.err);
  if(r.quiet){ toAll({t:"fx",fx:r.fx}); playFx(r.fx); return; }
  net.rev++; save(); hostSend(r.fx);
}
function hostSend(fx){ const v=E.viewFor(G); toAll({t:"up",rev:net.rev,v,fx}); show(v,fx); }
function save(){ if(mode==="host"&&G) store.set(HOST_KEY, JSON.stringify({av:APP_VERSION,G,gid:net.gid,rev:net.rev,seats:net.lobby.map(p=>({name:p.name,colour:p.colour,clientId:p.clientId}))})); }
$("#btn-host-resume").onclick=()=>{
  let s=null; try{ s=JSON.parse(store.get(HOST_KEY)); }catch(e){}
  if(!s||s.av!==APP_VERSION||!s.G||!s.seats){ store.del(HOST_KEY); $("#host-resume").classList.add("hidden"); flash("That saved game can't be opened."); return; }
  mode="host"; mySeat=0; G=s.G; net.gid=s.gid; net.rev=s.rev+1; net.lobby=s.seats.map(p=>Object.assign(p,{link:null})); enterGame(); hostSend([]); renderPause(); };
$("#btn-host-discard").onclick=()=>{ store.del(HOST_KEY); $("#host-resume").classList.add("hidden"); };
// Another expedition with whoever is still connected
function playAgain(){
  net.lobby=net.lobby.filter((p,i)=>i===0||live(p));
  net.lobby.forEach((p,i)=>{ if(live(p)) p.link.send({t:"welcome",seat:i,gid:net.gid}); });
  startGame();
}

// ================= GUEST
$("#btn-join").onclick=()=>{ if(!needName()) return; mode="guest"; mySeat=-1; showLobby(); guestPair($("#join-box"),"Ask the host to tap <b>Add a player</b>, then scan the code on their phone."); };
const rejoinLobby=()=>{ $("#lobby-list").innerHTML=""; $("#colour-box").classList.add("hidden"); guestPair($("#join-box"),"Ask the host to tap <b>Add a player</b>, then scan the code on their phone."); };
function guestPair(box, intro){
  box.innerHTML=`<p>${intro}</p><button class="primary" id="btn-scan-offer">Scan the host's code</button>${pasteHTML("offer-paste","btn-use-offer","…or paste the host's code")}`;
  const again=()=>guestPair(box,intro), q=s=>box.querySelector(s);
  const useOffer=async(code,release)=>{
    box.innerHTML="<p>Preparing your reply…</p>"; let ans;
    try{ const o=await NET.decode(code); if(o.k==="o"&&o.g!==APP) throw new Error("otherGame"); if(o.k==="o"&&o.v!==APP_VERSION) throw new Error("version");
      if(!release) release=await cameraOn(); ans=await NET.guestAnswer(code); }
    catch(e){ flash(netErr(e)); again(); return; } finally{ if(release) release(); }
    net.joining=ans;
    box.innerHTML=`<div class="pair"><p>Now show this code to ${esc(ans.offer.host||"the host")}, who taps <b>Scan their reply</b>.</p><div class="qr">${NET.qrSVG(ans.code)}</div>${codeTextHTML("answer-text",ans.code)}<button id="btn-join-again">Start again</button></div>`;
    wireCopy("answer-text"); q("#btn-join-again").onclick=()=>{ ans.cancel(); net.joining=null; again(); };
    const failed=()=>{ if(net.joining===ans&&!q(".pair-fail")) q(".pair").insertAdjacentHTML("beforeend",failHTML(ans.diag())); };
    const slow=setTimeout(failed,60000); ans.pc.addEventListener("iceconnectionstatechange",()=>{ if(ans.pc.iceConnectionState==="failed") failed(); });
    ans.link.then(link=>{ clearTimeout(slow); if(net.joining!==ans){ link.close(); return; }
      net.link=link; net.joining=null; net.ended=false; box.innerHTML="<p>Connected. Saying hello…</p>"; link.onmessage=guestMessage;
      link.onclose=()=>{ if(net.link!==link) return; net.link=null; if(!net.ended) flash(ERR.lostHost); if(!inGame()) rejoinLobby(); else { render(); renderPause(); } };
      link.send({t:"hello",g:APP,v:APP_VERSION,clientId,name:myName()}); },()=>clearTimeout(slow));
  };
  q("#btn-scan-offer").onclick=()=>scanCode(useOffer,true); q("#btn-use-offer").onclick=()=>useOffer(q("#offer-paste").value);
}
function guestMessage(m){
  if(m.t==="welcome"){ mySeat=m.seat; if(m.gid!==net.gid){ net.gid=m.gid; } net.rev=0; }
  else if(m.t==="reject"){ net.ended=true; flash(ERR[m.why]||ERR.connect); if(net.link) net.link.close(); }
  else if(m.t==="lobby"){ $("#join-box").innerHTML=`<p>You're in. Waiting for ${esc(m.players[0].name)} to start…</p>`; renderLobby(m.players); }
  else if(m.t==="err") flash(m.err);
  else if(m.t==="status"){ net.missing=m.missing||[]; renderPause(); }
  else if(m.t==="bye"){ net.ended=true; renderPause(); }
  else if(m.t==="fx") playFx(m.fx);
  else if(m.t==="up" && m.rev>net.rev){ net.rev=m.rev; if(!inGame()) enterGame(); show(m.v,m.fx||[]); renderPause(); }
}

// ================= PAIRING HELPERS
// While a page uses the camera, browsers put the phone's real Wi-Fi address into its code, which other
// phones can reach more reliably than a .local name. So the camera is on while a code is made.
async function cameraOn(){ if(!NET.canScan()) return ()=>{};
  try{ const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false}); return ()=>st.getTracks().forEach(t=>t.stop()); }catch(e){ return ()=>{}; } }
function failHTML(d){ const k=c=>c?`${c.ip} local, ${c.mdns} .local, ${c.pub} public, ${c.relay} relay`:"none"; return `<div class="pair-fail"><p><b>${ERR.connect}</b></p><p class="small">This phone: ${k(d.mine)}. Other phone: ${k(d.theirs)}. ${esc(d.ice)}.</p></div>`; }
const codeTextHTML=(id,code)=>`<details class="code-text"><summary>Can't scan? Send the code as text</summary><textarea id="${id}" readonly rows="4" aria-label="Code">${esc(code)}</textarea><button id="${id}-copy">Copy</button></details>`;
const pasteHTML=(id,btn,label)=>`<label for="${id}">${label}</label><textarea id="${id}" rows="2" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea><button id="${btn}">Use this code</button>`;
function wireCopy(id){ $("#"+id+"-copy").onclick=async()=>{ const t=$("#"+id); t.select(); try{ await navigator.clipboard.writeText(t.value); flash("Copied."); }catch(e){ flash(document.execCommand("copy")?"Copied.":"Select the text and copy it."); } }; }
function scanCode(onCode, hold){
  const none="No camera available. Use the text code instead."; if(!NET.canScan()){ flash(none); return; }
  openModal(`<h2>Scan the code</h2><p>Hold the phone so the whole code fills the picture.</p><video id="scan-video" class="scan-video" playsinline muted></video><div class="row"><button id="scan-cancel">Cancel</button></div>`);
  let scanner=null, done=false; const finish=()=>{ done=true; if(scanner) scanner.stop(); closeModal(); }; $("#scan-cancel").onclick=finish;
  NET.scan($("#scan-video"),(code,release)=>{ if(done){ release(); return; } done=true; closeModal(); onCode(code,release); },hold).then(s=>{ scanner=s; if(done&&!hold) s.stop(); },()=>{ finish(); flash(none); });
}
function renderPause(){
  let msg="", btns=""; const guestLost=mode==="guest"&&inGame()&&!(V&&V.over)&&!net.link;
  if(mode==="host"){ const gone=missingSeats(); if(gone.length){ msg=`<h2>Waiting for ${esc(list(gone.map(i=>net.lobby[i].name)))}</h2><p>Show them a rejoin code, or carry on without them.</p>`;
    btns=gone.map(i=>`<button class="primary" data-rj="${i}">Rejoin code for ${esc(net.lobby[i].name)}</button><button data-drop="${i}">Carry on without ${esc(net.lobby[i].name)}</button>`).join(""); } }
  else if(mode==="guest"&&inGame()&&!(V&&V.over)){
    if(net.ended){ msg="<h2>The host has ended the expedition</h2>"; btns=`<button class="primary" id="btn-home">Back to the start</button>`; }
    else if(guestLost) msg=`<h2>${ERR.lostHost}</h2>`;
    else if(net.missing.length) msg=`<h2>Waiting for ${esc(list(net.missing))}</h2><p>The game carries on when they're back.</p>`; }
  $("#pause").classList.toggle("hidden",!msg); const rj=$("#pause-rejoin");
  if(!msg){ rj.innerHTML=""; return; }
  $("#pause-msg").innerHTML=msg; $("#pause-btns").innerHTML=net.pairing||net.preparing?"":btns;
  $("#pause-btns").querySelectorAll("[data-rj]").forEach(b=>b.onclick=()=>{ $("#pause-btns").innerHTML=""; hostPair(rj,+b.dataset.rj); });
  $("#pause-btns").querySelectorAll("[data-drop]").forEach(b=>b.onclick=()=>{ hostApply(-1,{type:"drop",seat:+b.dataset.drop}); hostStatus(); });
  const h=$("#btn-home"); if(h) h.onclick=()=>location.reload();
  if(guestLost&&!net.ended){ if(!net.joining&&!rj.querySelector("#btn-scan-offer")) guestPair(rj,"Ask the host for a rejoin code, then scan it here."); } else if(mode==="guest") rj.innerHTML="";
}
$("#btn-lobby-back").onclick=()=>{ if(mode==="host"&&net.lobby.length>1&&!confirm("Leave? The other players will be disconnected.")) return; location.reload(); };
$("#btn-quit").onclick=()=>{ if(!V.over&&!confirm(mode==="host"?"Leave? You can resume this expedition from the start page.":"Leave the expedition?")) return; if(mode==="host"&&V.over){ toAll({t:"bye"}); store.del(HOST_KEY); } setTimeout(()=>location.reload(),100); };

// ================= THE BOARD
const cx=c=>30+(c%4)*120+60, cy=c=>30+Math.floor(c/4)*120+60, VX=[0,1,0,-1], VY=[-1,0,1,0];
const SPOT=[[-37,-16],[37,-16],[-37,46],[37,46]];
const pawnAt=(at,seat)=>at===CAMP?[152+(seat%2)*34, 585+Math.floor(seat/2)*56]:[cx(at)+SPOT[seat][0], cy(at)+SPOT[seat][1]];
let selRemedy=null, drawnFor=null, walking=null, shownOver=false;
function drawMap(){
  const count={temple:0,cave:0};
  let s=`<defs><clipPath id="tc"><rect width="120" height="120" rx="7"/></clipPath></defs><rect x="22" y="22" width="496" height="496" rx="14" fill="#060d19"/>`;
  V.tiles.forEach((t,c)=>{ s+=`<svg x="${cx(c)-60}" y="${cy(c)-60}" width="120" height="120" viewBox="0 0 120 120"><g clip-path="url(#tc)">${M.isRoom(t)?ART.room(t,count[t.type]++,c):ART.tile(t,c)}</g></svg>`; });
  M.exits(V.tiles).forEach(({cell,dir})=>{ s+=`<g transform="translate(${cx(cell)+VX[dir]*74} ${cy(cell)+VY[dir]*74}) rotate(${dir*90})"><rect x="-15" y="-8" width="30" height="15" rx="5" fill="#ffd76b"/><path d="M-6 3L0-4L6 3" stroke="#3a2a08" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`; });
  s+=`<rect x="22" y="532" width="496" height="126" rx="14" fill="#1d3036"/><svg x="26" y="548" width="106" height="98" viewBox="0 0 112 104">${ART.tent}</svg>`;
  $("#g-map").innerHTML=s; $("#g-pawns").innerHTML=V.players.map((p,i)=>`<g class="pawn" id="pawn${i}">${ART.pawn(p.colour)}</g>`).join("");
}
const ringed=(x,y,r,col)=>`<circle class="ring" cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${col}" stroke-width="4"/>`;
const hot=(attrs,label,inner)=>`<g class="hot" role="button" tabindex="0" ${attrs} aria-label="${esc(label)}">${inner}</g>`;
const mine=()=>V&&!V.over&&E.cur(V)===mySeat;
function drawLive(){
  let s=""; const me=V.players[mySeat], dest=mine()&&!V.moved&&!V.pending?E.destinations(V,me.at):[];
  for(let c=0;c<16;c++) if(!dest.includes(c)) s+=`<rect data-point="${c}" x="${cx(c)-60}" y="${cy(c)-60}" width="120" height="120" fill="transparent"/>`;
  V.rooms.forEach(r=>{ const x=cx(r.cell), y=cy(r.cell); let g="";
    for(let i=0;i<Math.min(r.left,5);i++) g+=ART.cardBack(x-4+i*2,y+3-i*2);
    g+=r.left?`<circle cx="${x+16}" cy="${y+18}" r="9.5" fill="#ffd76b"/><text x="${x+16}" y="${y+22.5}" text-anchor="middle" font-size="13" font-weight="700" style="fill:#221a04">${r.left}</text>`:`<text x="${x}" y="${y+5}" text-anchor="middle" font-size="13">empty</text>`;
    g=`<g pointer-events="none">${g}</g>`;
    s+=dest.includes(r.cell)?hot(`data-go="${r.cell}"`,`Go to ${r.name}, ${r.left} cards left`,`<rect x="${x-60}" y="${y-60}" width="120" height="120" fill="transparent"/>${ringed(x,y,52,"#ffd76b")}${g}`):g; });
  const campHot=dest.includes(CAMP);
  s+=campHot?hot(`data-go="-1"`,"Go back to base camp",`<rect x="22" y="532" width="190" height="126" rx="14" fill="transparent" class="ring" stroke="#ffd76b" stroke-width="4"/>`):`<rect data-point="-1" x="22" y="532" width="190" height="126" fill="transparent"/>`;
  Object.keys(E.TREASURES).forEach((k,i)=>{ const x=258+(i%4)*68, y=566+Math.floor(i/4)*58, got=V.found.includes("t:"+k);
    s+=`<rect x="${x-30}" y="${y-26}" width="60" height="52" rx="8" fill="${got?"#f7edcf":"#14242a"}"/>`+(got?`<g><title>${E.TREASURES[k]}</title>${ART.iconAt(k,x,y,44)}</g>`:`<text x="${x}" y="${y+7}" text-anchor="middle" font-size="19" style="fill:#5f7d83">?</text>`); });
  Object.entries(V.blocks).forEach(([k,card])=>{ const [c,d]=k.split(":").map(Number), x=cx(c)+VX[d]*57, y=cy(c)+VY[d]*57, can=mine()&&selRemedy&&E.canClear(selRemedy,card);
    s+=hot(can?`data-clear="${k}"`:`data-info="${k}"`,`${E.nameOf(card)} blocking the ${E.DIRS[d]} side of ${E.roomAt(V,c).name}`,`<circle cx="${x}" cy="${y}" r="20" fill="#3b1a35" stroke="#ff7a66" stroke-width="3"/>${ART.iconAt(E.kindOf(card),x,y,29)}${can?ringed(x,y,25,"#7df0d8"):""}`); });
  if(V.pending&&mine()) V.pending.options.forEach(d=>{ const x=cx(V.pending.cell)+VX[d]*57, y=cy(V.pending.cell)+VY[d]*57;
    s+=hot(`data-place="${d}"`,`Block the ${E.DIRS[d]} entrance`,`<circle cx="${x}" cy="${y}" r="30" fill="transparent"/><circle cx="${x}" cy="${y}" r="17" fill="#ff7a66" opacity=".55"/>${ringed(x,y,21,"#ff7a66")}`); });
  $("#g-live").innerHTML=s;
}
function placePawns(){ V.players.forEach((p,i)=>{ if(walking&&walking.seat===i) return; const g=$("#pawn"+i), [x,y]=pawnAt(p.at,i), out=!p.gone&&!p.health; g.style.transform=`translate(${x}px,${y}px)`+(out?" rotate(82deg)":""); g.classList.toggle("out",out); g.style.opacity=p.gone?0:1; }); }
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function walk(f){
  const me=walking={seat:f.seat}, g=$("#pawn"+f.seat), off=SPOT[f.seat], put=(x,y)=>{ g.style.transform=`translate(${x}px,${y}px)`; };
  const edge=(c,d)=>[cx(c)+VX[d]*78, cy(c)+VY[d]*78+14]; let at=f.from;
  for(const s of f.path){ if(calm()||walking!==me) break;
    if(at===CAMP){ put(...edge(s.to,s.dir)); await wait(300); if(walking!==me) return; }
    if(s.to===CAMP){ put(...edge(at,s.dir)); await wait(260); break; }
    put(cx(s.to)+off[0]*.2, cy(s.to)+off[1]*.2+12); at=s.to; await wait(240); }
  if(walking===me){ walking=null; placePawns(); }
}
function act(a){ if(mode==="host") hostApply(mySeat,a); else if(net.link) net.link.send({t:"action",seq:++net.seq,a}); else flash(ERR.lostHost); }
function useRemedy(id,at){ selRemedy=null; act({type:"remedy",id,at}); }
function boardTap(e){
  const t=e.target.closest("[data-go],[data-place],[data-clear],[data-info],[data-point]"); if(!t||V.over) return; const d=t.dataset;
  if(d.go) act({type:"move",to:+d.go}); else if(d.place) act({type:"place",dir:+d.place}); else if(d.clear) useRemedy(selRemedy,d.clear);
  else if(d.info){ const card=V.blocks[d.info], c=Object.keys(E.REMEDIES).filter(r=>E.canClear(r,card)); flash(`${E.nameOf(card)}: cleared by ${list(c.map(r=>E.REMEDIES[r].name)).replace(" and "," or ")}.`); }
  else if(d.point) act({type:"point",cell:+d.point});
}
$("#board").addEventListener("click",boardTap);
$("#board").addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); boardTap(e); } });

// ================= HEALTH AND TRAPS
// While an explorer walks into a trap, their old health is shown until they get there.
let hurting=null, trapDue=false;
const HEART="M5 9L1.2 5.2Q-.4 3 1.2 1.4Q3.4-.2 5 2.2Q6.6-.2 8.8 1.4Q10.4 3 8.8 5.2z";
const hearts=n=>`<svg class="hp" viewBox="0 0 ${V.health*11} 10" role="img" aria-label="${n} of ${V.health} health">${Array.from({length:V.health},(_,i)=>`<path transform="translate(${i*11+.5} 0)" d="${HEART}" class="${i<n?"on":"off"}"/>`).join("")}</svg>`;
const healthOf=i=>hurting&&hurting.seat===i?hurting.was:V.players[i].health;
const points=n=>n+(n===1?" health point":" health points");
function afterWalk(fn){ const id=V.id, go=()=>{ if(!V||V.id!==id) return; if(walking) setTimeout(go,60); else fn(); }; go(); }
function springTrap(f){
  const T=E.TRAPS[f.id], me=f.seat===mySeat, name=V.players[f.seat].name; if(me) trapDue=true;
  const h=hurting={seat:f.seat,was:Math.min(V.health,f.health+T.hurt)}; if(f.health===0) h.was=null;
  afterWalk(()=>{ if(hurting===h) hurting=null; render(); sound("trap");
    if(!me){ reveal("danger",f.id,T.name,`${esc(name)} loses ${points(T.hurt)}${f.health?`, ${f.health} left`:" and is knocked out"}.`); return; }
    try{ if(navigator.vibrate) navigator.vibrate([80,60,160]); }catch(e){}
    openModal(`<div class="trap">${ART.icon(f.id)}<h2>It's a trap!</h2><h3>${T.name}</h3><p>${T.text}</p><p class="hurt">You lose ${points(T.hurt)}.</p>${hearts(f.health)}<p>${f.health?`You have ${f.health} left.`:V.over?"You're knocked out.":"You're knocked out. Your team carries on without you, and you can still tap the map to point things out."}</p><button class="primary" id="btn-trap">${f.health?"Carry on":"Close"}</button></div>`);
    $("#btn-trap").onclick=()=>{ trapDue=false; closeModal(); }; });
}

// ================= TURN PANEL
function render(){
  if(!V) return; const cur=E.cur(V), me=mine(), who=V.players[cur], room=E.roomAt(V,who.at), box=$("#turn");
  if(!me||(selRemedy&&!V.remedies.includes(selRemedy))) selRemedy=null;
  $("#players").innerHTML=V.order.map(i=>{ const p=V.players[i]; return `<span class="pl${i===cur&&!V.over?" now":""}${p.gone?" gone":healthOf(i)?"":" out"}">${ART.pawnIcon(p.colour)}<span>${esc(p.name)}${i===mySeat&&V.players.length>1?" (you)":""}${p.gone?"":hearts(healthOf(i))}</span></span>`; }).join("");
  drawLive(); placePawns();
  let h=""; const left=8-V.found.length;
  if(V.over) h=`<h2>${V.over.win?"Expedition complete":"The jungle wins"}</h2><div class="go"><button class="wide" id="btn-result">See the result</button></div>`;
  else if(V.pending){ const card=V.pending.card, k=E.kindOf(card), cures=V.remedies.filter(r=>E.canClear(r,card));
    h=`<div class="danger-row">${ART.icon(k)}<div><h2>${E.nameOf(card)}!</h2><p>${me?`Choose an entrance for it to block${cures.length?", or use a remedy on it now":". Nothing left in the pack will stop it"}.`:`${esc(who.name)} is choosing which entrance it blocks. Tap the map to suggest one.`}</p></div></div>`;
    if(me) h+=`<div class="go">${V.pending.options.map(d=>`<button data-place="${d}">Block the ${E.DIRS[d]} entrance</button>`).join("")}${cures.map(r=>`<button class="primary" data-cure="${r}">Use ${E.REMEDIES[r].name}</button>`).join("")}</div>`; }
  else if(me){ const can=room&&room.left&&!V.searched, dest=V.moved?[]:E.destinations(V,who.at);
    h=`<h2>${V.players.length>1?"Your turn, "+esc(who.name):"Turn "+V.turnNo}</h2><p>${!left?(who.at===CAMP?"You're safe at camp. Wait for the others.":"All 8 treasures found. Get back to camp!"):can?`You're at ${room.name}. Turn over a card?`:V.searched?(V.moved?"You've moved and searched. End your turn.":dest.length?"You can still move, or end your turn.":"No open trail leads to another room. Use a remedy, or end your turn."):V.moved?"Nothing to search here. End your turn.":dest.length?"Move to a room, then turn over a card.":"No open trail leads to another room. Use a remedy, or end your turn."}</p><div class="go">`;
    if(can) h+=`<button class="primary wide" id="btn-search">Turn over a card <small>${room.left} left at ${room.name}</small></button>`;
    dest.forEach(c=>{ const r=E.roomAt(V,c); h+=`<button data-go="${c}">${r?r.name:"Base camp"}<small>${r?(r.left?r.left+(r.left>1?" cards":" card"):"empty")+", "+E.openEntrances(V,c).length+" open, "+(r.traps.length||"no")+(r.traps.length===1?" trap":" traps"):"everyone meets here"}</small></button>`; });
    h+=`<button class="wide ${can?"":V.moved||V.searched?"primary":""}" id="btn-end">End turn</button></div>`; }
  else h=`<h2>${esc(who.name)}'s turn</h2><p>${left?left+(left>1?" treasures":" treasure")+" still to find.":"All 8 treasures found. Everyone back to camp!"} Tap the map to point something out.</p>`;
  const my=V.players[mySeat], hp=my?healthOf(mySeat):0;
  if(my&&!V.over) h+=`<p class="my-hp"><b>Your health</b> ${hearts(hp)} ${hp?`${hp} of ${V.health}`:"Knocked out: your turns are skipped"}</p>`;
  box.innerHTML=h; box.classList.toggle("mine",me);
  box.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>act({type:"move",to:+b.dataset.go}));
  box.querySelectorAll("[data-place]").forEach(b=>b.onclick=()=>act({type:"place",dir:+b.dataset.place}));
  box.querySelectorAll("[data-cure]").forEach(b=>b.onclick=()=>useRemedy(b.dataset.cure,"pending"));
  const on=(s,fn)=>{ const b=$(s); if(b) b.onclick=fn; }; on("#btn-search",()=>act({type:"search"})); on("#btn-end",()=>act({type:"end"})); on("#btn-result",showResult);
  $("#remedies").innerHTML=Object.keys(E.REMEDIES).map(r=>`<button class="rem${selRemedy===r?" sel":""}" data-r="${r}" aria-pressed="${selRemedy===r}" ${V.remedies.includes(r)?"":"disabled"}>${ART.icon(r)}${E.REMEDIES[r].name}</button>`).join("");
  const clears=r=>list(E.REMEDIES[r].clears.map(k=>E.DANGERS[k].name)).replace(" and "," or ");
  const tip=r=>{ $("#pack-tip").textContent=`${E.REMEDIES[r].name} clears a ${clears(r)}.`+(selRemedy===r?(Object.values(V.blocks).some(c=>E.canClear(r,c))?" Tap a glowing danger on the map.":" None of those are blocking the map."):""); };
  if(selRemedy) tip(selRemedy); else $("#pack-tip").textContent=me?"Tap a remedy to see what it clears and to use it on the map.":"Tap a remedy to see what it clears.";
  $("#remedies").querySelectorAll("button").forEach(b=>b.onclick=()=>{ const r=b.dataset.r; if(!mine()){ tip(r); return; } selRemedy=selRemedy===r?null:r; render(); const n=$(`#remedies [data-r="${r}"]`); if(n) n.focus({preventScroll:true}); });
  $("#log").innerHTML=V.log.slice().reverse().map(l=>`<li><b style="color:${ART.HEX[V.players[l.seat].colour]}">${esc(V.players[l.seat].name)}</b> ${esc(l.text)}</li>`).join("");
}
// Every change arrives here, on the host and on guests alike.
function show(v, fx){
  V=v; if(drawnFor!==V.id){ drawnFor=V.id; walking=null; shownOver=false; selRemedy=null; hurting=null; trapDue=false; $("#reveal").classList.add("hidden"); closeModal(); drawMap(); }
  const w=fx.find(f=>f.k==="walk"); if(w) walk(w);
  render(); playFx(fx);
  if(V.over&&!shownOver){ shownOver=true; const due=()=>{ if(!V||!V.over) return; if(walking||trapDue) setTimeout(due,250); else showResult(); }; setTimeout(due, fx.length?1700:0); }
}
let revealTimer=null;
function reveal(kind,k,title,text){ const r=$("#reveal"); r.className=kind; r.innerHTML=`${ART.icon(k)}<h3>${title}</h3><p>${text}</p>`; r.style.animation="none"; void r.offsetWidth; r.style.animation=""; clearTimeout(revealTimer); revealTimer=setTimeout(()=>r.classList.add("hidden"),2000); }
$("#reveal").onclick=()=>$("#reveal").classList.add("hidden");
function playFx(fx){ for(const f of fx){
  if(f.k==="card"){ const k=E.kindOf(f.card); if(E.isTreasure(f.card)){ reveal("treasure",k,E.nameOf(f.card),`${V.found.length} of 8 treasures`); sound("good"); } else { reveal("danger",k,E.nameOf(f.card),E.DANGERS[k].text); sound("bad"); } }
  else if(f.k==="remedy"){ reveal("remedy",f.id,E.REMEDIES[f.id].name,`The ${E.nameOf(f.card)} is gone.`); sound("cure"); }
  else if(f.k==="trap") springTrap(f);
  else if(f.k==="walk") sound("step"); else if(f.k==="over") sound(f.win?"win":"lose");
  else if((f.k==="turn"||f.k==="start")&&mine()&&V.players.length>1){ sound("turn"); try{ if(navigator.vibrate) navigator.vibrate(150); }catch(e){} }
  else if(f.k==="point"){ const p=V.players[f.seat], x=f.cell===CAMP?116:cx(f.cell), y=f.cell===CAMP?590:cy(f.cell), g=document.createElementNS("http://www.w3.org/2000/svg","g");
    g.setAttribute("class","point"); g.setAttribute("pointer-events","none"); g.innerHTML=`<circle cx="${x}" cy="${y}" r="40" fill="none" stroke="${ART.HEX[p.colour]}" stroke-width="6"/><rect x="${x-46}" y="${y-60}" width="92" height="22" rx="11" fill="${ART.HEX[p.colour]}"/><text x="${x}" y="${y-44.5}" text-anchor="middle" font-size="13" font-weight="700" style="fill:#10182b">${esc(p.name.length>12?p.name.slice(0,11)+"…":p.name)}</text>`;
    $("#g-points").append(g); setTimeout(()=>g.remove(),2600); }
} }
function showResult(){
  if(!V.over) return; const win=V.over.win, stuck=(V.over.stuck||[]).map(i=>i===mySeat?"you":V.players[i].name), lost=V.rooms.flatMap(r=>(r.pile||[]).filter(E.isTreasure).map(c=>({c,r})));
  const fell=V.players.map((p,i)=>!p.gone&&!p.health?(i===mySeat?"You":p.name):"").filter(Boolean).sort((a,b)=>(b==="You")-(a==="You"));
  const icons=a=>`<div class="cards">${a.map(c=>`<div>${ART.icon(E.kindOf(c))}${E.nameOf(c)}</div>`).join("")}</div>`;
  openModal(`<h2>${win?"Expedition complete!":"The jungle wins"}</h2><p>${win?`All 8 treasures recovered in ${V.turnNo} turns.`:V.over.down?"Nobody is left standing.":stuck.length?`The way out is sealed for ${esc(list(stuck))}, and no remedy left in the pack can open it.`:"Nobody can reach a room that still hides treasure, and no remedy left in the pack can open the way."}${!V.over.down&&fell.length?` ${esc(list(fell))} ${fell.length>1||fell[0]==="You"?"were":"was"} knocked out on the way.`:""}</p>
    ${V.found.length?`<h3>Recovered</h3>${icons(V.found)}`:""}${lost.length?`<h3>Left behind</h3>${icons(lost.map(x=>x.c))}`:""}
    <div class="row">${mode==="host"?`<button class="primary" id="btn-again">New expedition, same team</button>`:""}<button id="btn-close">Look at the map</button></div>${mode==="guest"?`<p class="small">The host can start another expedition with the same team.</p>`:""}`);
  $("#btn-close").onclick=closeModal; const a=$("#btn-again"); if(a) a.onclick=()=>{ closeModal(); playAgain(); };
}
function showRules(){
  const row=o=>`<div class="cards">${Object.entries(o).map(([k,d])=>`<div>${ART.icon(k)}${d.name||d}${d.n>1?" × "+d.n:""}</div>`).join("")}</div>`;
  const traps=k=>`<div class="cards">${Object.entries(E.TRAPS).filter(([,t])=>t.room===k).map(([id,t])=>`<div>${ART.icon(id)}${t.name}, −${t.hurt}</div>`).join("")}</div>`;
  openModal(`<h2>How to play</h2><p>You're one team. Find all 8 treasures and bring everyone still standing back to base camp. You win or lose together.</p>
  <h3>The map</h3><p>Two caves and two temples lie among the trails. Each cave hides 4 cards and each temple 5: the 8 treasures and 10 dangers, shuffled. Yellow arrows mark the ways in and out. You can enter by any of them, but once you're on the map you stay on it until all 8 treasures are found. Then everyone heads back to camp.</p>
  <h3>On your turn</h3><ul><li><b>Move</b> once, to any room you can reach by an open trail across the map. You can't go round the outside.</li><li><b>Turn over one card</b> in the room you're in, before or after moving.</li><li><b>Use remedies</b> whenever you like, on any danger on the map.</li><li>Then <b>End turn</b>.</li></ul>
  <h3>Cards</h3><ul><li>A <b>treasure</b> goes straight to camp.</li><li>A <b>danger</b> blocks an open entrance of that room, and you choose which. Nobody can pass it. Or stop it at once with a remedy that works on it.</li></ul>
  <h3>Remedies: the team shares them, and each works once</h3><ul>${Object.values(E.REMEDIES).map(r=>`<li><b>${r.name}</b>: ${list(r.clears.map(k=>E.DANGERS[k].name)).replace(" and "," or ")}</li>`).join("")}</ul>
  <h3>Dangers</h3>${row(E.DANGERS)}<h3>Treasures</h3>${row(E.TREASURES)}
  <h3>Health and traps</h3><p>How much health each explorer starts with depends on the size of the team: ${E.HEALTH.map((h,i)=>`${h} points ${i?`with ${i+1} players`:"if you play alone"}`).join(", ")}. Smaller teams get more because each explorer visits more rooms. There's no way to get it back. Each room hides three traps. Whenever you stop in a room there's a 1 in 4 chance of setting one off, picked at random from those left. Walking through is safe, and a trap works only once.</p>
  <h4>In temples</h4>${traps("temple")}<h4>In caves</h4>${traps("cave")}
  <p>With no health left you're knocked out. You stay where you fell and your turns are skipped, but the team can still win without you.</p>
  <h3>The sneaky thief</h3><p>While you're out exploring, a thief may slip into camp and hide one of your treasures at the bottom of a cave's cards. The more treasures you have, the likelier it is, and nobody will tell you. Keep an eye on your treasures! Once all 8 are at camp, they're safe.</p>
  <h3>Losing</h3><p>The game is lost if an explorer has no way out, or nobody can reach a room that still hides treasure, and the remedies left can't open the way. Dangers can cut the map in two, so choose carefully what they block. It's also lost if everyone is knocked out.</p>
  <h3>Playing together</h3><p>When it isn't your turn, tap the map to point something out to everyone.</p><div class="row"><button class="primary" id="btn-close">Close</button></div>`);
  $("#modal").scrollTop=0; $("#btn-close").onclick=closeModal;
}
$("#btn-rules1").onclick=showRules; $("#btn-rules2").onclick=showRules;
document.addEventListener("keydown",e=>{ if(e.key!=="Escape") return; if($("#btn-trap")) $("#btn-trap").click(); else if($("#btn-close")) closeModal(); });
function enterGame(){ keepAwake(); $("#setup").classList.add("hidden"); $("#game").classList.remove("hidden"); $("#pair-box").innerHTML=""; $("#join-box").innerHTML=""; window.scrollTo(0,0); }

// ================= SOUND AND SCREEN
let soundOn=store.get(SOUND_KEY)!=="off", ac=null;
const TUNES={good:[[660,0],[880,.1],[1320,.2]], trap:[[110,0,"sawtooth"],[92,.1,"sawtooth"],[62,.22,"sawtooth"]], bad:[[196,0,"sawtooth"],[147,.16,"sawtooth"]], cure:[[523,0],[784,.1]], step:[[240,0,"triangle"],[200,.14,"triangle"]], turn:[[587,0],[784,.14]], win:[[523,0],[659,.14],[784,.28],[1047,.42]], lose:[[330,0],[262,.2],[196,.4]]};
function sound(k){ if(!soundOn) return; try{ ac=ac||new (window.AudioContext||window.webkitAudioContext)(); if(ac.state==="suspended") ac.resume();
  TUNES[k].forEach(([f,at,type])=>{ const o=ac.createOscillator(), g=ac.createGain(), t=ac.currentTime+at; o.type=type||"sine"; o.frequency.value=f; g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(type==="sawtooth"?.05:.13,t+.02); g.gain.exponentialRampToValueAtTime(.0001,t+.3); o.connect(g).connect(ac.destination); o.start(t); o.stop(t+.32); }); }catch(e){} }
function drawSound(){ $("#btn-sound").textContent=soundOn?"Sound on":"Sound off"; $("#btn-sound").setAttribute("aria-pressed",soundOn); }
$("#btn-sound").onclick=()=>{ soundOn=!soundOn; store.set(SOUND_KEY,soundOn?"on":"off"); drawSound(); }; drawSound();
let wakeLock=null;
async function keepAwake(){ try{ if("wakeLock" in navigator&&!wakeLock&&document.visibilityState==="visible"){ wakeLock=await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release",()=>wakeLock=null); } }catch(e){} }
document.addEventListener("visibilitychange",()=>{ if(mode&&!(V&&V.over)) keepAwake(); });

$("#my-name").value=store.get(NAME_KEY)||"";
if(store.get(HOST_KEY)) $("#host-resume").classList.remove("hidden");
$("#title-art").innerHTML=`<svg viewBox="0 0 340 120"><circle cx="170" cy="62" r="52" fill="#ffd76b"/><circle cx="188" cy="50" r="46" fill="#0b1322" opacity=".18"/><path d="M0 104Q60 84 110 100T220 98T340 100V120H0z" fill="#14403f"/><g transform="translate(20 34) scale(.72)">${ART.icon("vine").replace("<svg",'<svg width="100" height="100"')}</g><g transform="translate(258 44) scale(.6)">${ART.icon("mossback").replace("<svg",'<svg width="100" height="100"')}</g>${E.COLOURS.map((c,i)=>`<g transform="translate(${116+i*36} 108) scale(1.25)">${ART.pawn(c)}</g>`).join("")}</svg>`;
