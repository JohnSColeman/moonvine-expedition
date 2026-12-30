/* =====================================================================
   MOONVINE EXPEDITION — the page: lobby, pairing, board and turns.
   The networking follows Hot Off The Press! (own-phone edition): net.js opens the connections; the
   host's phone runs the engine, saves after every move and sends every phone the new view.
     guest -> host: hello, colour, action      host -> guest: welcome, reject, lobby, up, fx, status, err, bye
   ===================================================================== */
"use strict";
const NET=HotNet, E=MoonEngine, M=MoonMap, ART=MoonArt, CAMP=E.CAMP;
const APP="moonvine", APP_VERSION="4";     // host and guests must match
const HOST_KEY="moonvine-3d-host", CLIENT_KEY="moonvine-client", NAME_KEY="moonvine-name", RELAY_KEY="moonvine-relay", HOTPRESS_RELAY_KEY="hotpress-p2p-relay", SOUND_KEY="moonvine-sound";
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

// ================= THE BOARD: a close-up of the place where things are happening, and the whole map
const Z=3, RS={w:300,h:200,ox:149,oy:64}, MS=ART.MAP;
const rp=(x,y,z)=>[RS.ox+x-y, RS.oy+(x+y)/2-(z||0)], mp=(x,y,z)=>[MS.ox+x-y, MS.oy+(x+y)/2-(z||0)];   // model -> screen
const DX=[0,1,0,-1], DY=[-1,0,1,0], MSPOT=[[1,15],[15,1],[8,16],[16,8]], CSPOT=[[0,14],[9,12],[18,8],[18,-6]];
const roomSpot=(at,seat)=>(at===CAMP?ART.CAMPSPOT:ART.SPOT)[seat], mapSpot=(at,seat)=>{ const [x,y]=ART.mid(at), o=(at===CAMP?CSPOT:MSPOT)[seat]; return [x+o[0],y+o[1]]; };
const TREASURE_SPOT=[[70,18],[92,24],[112,34],[118,56],[20,74],[24,98],[30,118],[120,112]];
const Q=ART.Q, roomScreen=new Iso.Screen(RS.w,RS.h,RS.ox,RS.oy,Q), mapScreen=new Iso.Screen(MS.w,MS.h,MS.ox,MS.oy,Q);
let selRemedy=null, drawnFor=null, walking=null, shownOver=false, scenes={}, mapBase=null, mapDirty=true, focusCell=CAMP;
function drawMap(){ scenes={}; mapBase=ART.mapScene(V.tiles); mapDirty=true;
  const id=V.id, next=c=>setTimeout(()=>{ if(V.id!==id||c>15) return; sceneOf(c); next(c+1); },60); next(0); }   // build the close-ups ahead of time, a little at a time
const sceneOf=c=>scenes[c]||(scenes[c]=ART.scene(V.tiles,c,c<0?0:V.rooms.filter(r=>r.kind===V.tiles[c].type).findIndex(r=>r.cell===c)));
const pts=a=>a.map(p=>p.map(n=>Math.round(n*10)/10).join()).join(" ");
const diamond=(c,g)=>{ const [x,y]=ART.mid(c), a=c===CAMP?24:18, b=c===CAMP?20:18; return pts([mp(x-a+g,y-b+g),mp(x+a-g,y-b+g),mp(x+a-g,y+b-g),mp(x-a+g,y+b-g)]); };
const hot=(attrs,label,inner)=>`<g class="hot" role="button" tabindex="0" ${attrs} aria-label="${esc(label)}">${inner}</g>`;
const label=(x,y,t,bg,fg)=>`<rect x="${x-(t.length*3.4+4)}" y="${y-7}" width="${t.length*6.8+8}" height="13" fill="${bg}"/><text x="${x}" y="${y+3.4}" text-anchor="middle" style="fill:${fg}">${t}</text>`;
const mine=()=>V&&!V.over&&E.cur(V)===mySeat;
const doorOnMap=(c,d)=>{ const [x,y]=ART.mid(c); return [x+DX[d]*17,y+DY[d]*17]; };
const blockHot=(k,card,inner)=>{ const [c,d]=k.split(":").map(Number), can=mine()&&selRemedy&&E.canClear(selRemedy,card); return hot(can?`data-clear="${k}"`:`data-info="${k}"`,`${E.nameOf(card)} blocking the ${E.DIRS[d]} side of ${E.roomAt(V,c).name}`,inner(can)); };
function drawLive(){
  let s="", top=""; const me=V.players[mySeat], dest=mine()&&!V.moved&&!V.pending?E.destinations(V,me.at):[];
  for(const c of [...V.tiles.keys(),CAMP]){ const r=E.roomAt(V,c), go=dest.includes(c);
    if(go) s+=hot(`data-go="${c}"`,r?`Go to ${r.name}, ${r.left} cards left`:"Go back to base camp",`<polygon points="${diamond(c,0)}" fill="transparent"/><polygon class="ring" points="${diamond(c,1)}" fill="none" stroke="#ffe06b" stroke-width="2.5"/>`);
    else s+=`<polygon data-point="${c}" points="${diamond(c,0)}" fill="transparent"/>`;
    if(r){ const [a,b]=ART.mid(c), [x,y]=mp(a+14,b-14,3); top+=`<g pointer-events="none">${label(x,y,r.left?String(r.left):"0",r.left?"#ffe06b":"#333",r.left?"#000":"#aaa")}</g>`; } }
  M.exits(V.tiles).forEach(({cell,dir})=>{ const [x,y]=ART.mid(cell), q=(k,w)=>mp(x+DX[dir]*k+DY[dir]*w,y+DY[dir]*k+DX[dir]*w,0); s+=`<polygon points="${pts([q(19,-5),q(33,0),q(19,5)])}" fill="#ffe06b" pointer-events="none"/>`; });
  [["N",72,-9],["E",153,72],["S",72,153],["W",-9,72]].forEach(([t,x,y])=>{ const [a,b]=mp(x,y); top+=`<text class="dir" x="${a}" y="${b+3}" text-anchor="middle">${t}</text>`; });
  Object.entries(V.blocks).forEach(([k,card])=>{ const [c,d]=k.split(":").map(Number), [x,y]=mp(...doorOnMap(c,d),6); top+=blockHot(k,card,can=>`<circle cx="${x}" cy="${y}" r="10" fill="transparent" stroke="${can?"#6fe8df":"#ff6a5c"}" stroke-width="${can?3:1.5}" class="${can?"ring":""}"/>`); });
  if(V.pending&&mine()) V.pending.options.forEach(d=>{ const [x,y]=mp(...doorOnMap(V.pending.cell,d),4); top+=hot(`data-place="${d}"`,`Block the ${E.DIRS[d]} entrance`,`<circle cx="${x}" cy="${y}" r="10" fill="#ff6a5c" fill-opacity=".45" stroke="#ff6a5c" stroke-width="2.5" class="ring"/>`); });
  $("#g-live").innerHTML=s+top; mapDirty=true; drawRoomUI();
}
// Doorways in the close-up can be tapped too: to place a danger, to clear one, or to ask what clears it.
function drawRoomUI(){
  const c=focusCell, r=V&&E.roomAt(V,c); let s="";
  if(r&&!walking) for(let d=0;d<4;d++) if(M.opens(V.tiles[c].mask,d)){ const [x,y]=rp(...ART.DOOR[d],0), k=E.blockKey(c,d), pick=V.pending&&mine()&&V.pending.cell===c&&V.pending.options.includes(d), area=`<rect x="${x-19}" y="${y-38}" width="38" height="46" fill="transparent"/>`;
    s+=label(...(d===1?[x+22,y+14]:d===2?[x-22,y+14]:[x,y-62]),E.DIRS[d][0].toUpperCase(),"#000","#f2eddc");
    if(pick) s+=hot(`data-place="${d}"`,`Block the ${E.DIRS[d]} entrance`,area+`<rect class="ring" x="${x-18}" y="${y-37}" width="36" height="44" fill="#ff6a5c" fill-opacity=".25" stroke="#ff6a5c" stroke-width="2.5"/>`);
    else if(V.blocks[k]) s+=blockHot(k,V.blocks[k],can=>area+(can?`<rect class="ring" x="${x-18}" y="${y-37}" width="36" height="44" fill="none" stroke="#6fe8df" stroke-width="2.5"/>`:"")); }
  $("#room-ui").innerHTML=s;
  const kind=c===CAMP?"camp":r?r.name:"The trail"; $("#place").textContent=c===CAMP?"Base camp":kind;
}
function setFocus(c){ if(focusCell!==c){ focusCell=c; drawRoomUI(); } }
function placePawns(){ if(!walking) setFocus(V.players[E.cur(V)].at); mapDirty=true; }
// A walk is a list of legs; each leg crosses one square, in the close-up and on the map together.
function walk(f){
  if(calm()) return; const legs=[], add=(cell,r0,r1,m0,m1)=>legs.push({cell,r0,r1,m0,m1}), n=f.path.length, seat=f.seat;
  let at=f.from, r=roomSpot(at,seat), m=mapSpot(at,seat);
  f.path.forEach((s,i)=>{ const last=i===n-1, d=s.dir;
    if(at===CAMP){ const gate=[118,64]; add(CAMP,r,gate,m,m); const [x,y]=ART.mid(s.to); m=[x+DX[d]*24,y+DY[d]*24]; r=ART.DOOR[d]; }
    else { const out=ART.DOOR[d], [x,y]=ART.mid(at), edge=[x+DX[d]*18,y+DY[d]*18]; add(at,r,out,m,edge); m=edge; r=s.to===CAMP?[118,64]:ART.DOOR[M.opposite(d)]; if(s.to===CAMP) m=mapSpot(CAMP,seat); }
    if(last) add(s.to,r,roomSpot(s.to,seat),m,mapSpot(s.to,seat));
    else { const room=E.roomAt(V,s.to), mid=room?roomSpot(s.to,seat):[64,64], mm=room?mapSpot(s.to,seat):ART.mid(s.to); if(s.to===CAMP){ r=roomSpot(CAMP,seat); m=mapSpot(CAMP,seat); } else { add(s.to,r,mid,m,mm); r=mid; m=mm; } }
    at=s.to; });
  walking={seat,legs,ms:Math.max(130,Math.min(330,3000/legs.length)),start:performance.now()}; setFocus(legs[0].cell); drawRoomUI();
}
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
let lastFrame=0;
function frame(now){
  requestAnimationFrame(frame); if(!V||!inGame()||!mapBase||now-lastFrame<(walking?30:140)) return; lastFrame=now;
  let w=null;
  if(walking){ const k=(now-walking.start)/walking.ms, i=Math.floor(k); if(i>=walking.legs.length){ walking=null; placePawns(); drawRoomUI(); } else { const L=walking.legs[Math.max(0,i)], t=Math.max(0,k-i); setFocus(L.cell); w={seat:walking.seat,r:mix(L.r0,L.r1,t),m:mix(L.m0,L.m1,t),back:L.r1[0]+L.r1[1]<L.r0[0]+L.r0[1],step:Math.floor(now/110)%2}; } }
  const c=focusCell, beat=calm()?0:Math.floor(now/420)%2, r=E.roomAt(V,c), S=roomScreen; S.copy(sceneOf(c));
  if(r){ if(r.left) S.put(ART.cards(r.left),64,64,13,Iso.ink("bone"));
    for(let d=0;d<4;d++){ const card=V.blocks[E.blockKey(c,d)]; if(card){ const k=E.kindOf(card), [x,y]=ART.INDOOR[d]; S.put(ART.sprite(k,Q,d%2===1),x,y,["wasps","mist"].includes(k)?beat*2:k==="vine"||k==="mossback"?beat:0,ART.inkOf(k)); } }
    if(V.pending&&V.pending.cell===c&&!walking){ const k=E.kindOf(V.pending.card); S.put(ART.sprite(k,Q),64,64,30+beat*2,ART.inkOf(k)); } }
  else if(c===CAMP){ S.put(ART.flame(beat),82,76,0,Iso.ink("embers")); V.found.forEach(t=>{ const k=E.kindOf(t), [x,y]=TREASURE_SPOT[Object.keys(E.TREASURES).indexOf(k)]; S.put(ART.sprite(k,.65*Q),x,y,0,Iso.ink("treasure")); }); }
  V.players.forEach((p,i)=>{ if(p.gone) return; if(w&&w.seat===i) S.put(ART.pawn(p.colour,Q,w.back,w.step),w.r[0],w.r[1],w.step,Iso.ink(p.colour)); else if(p.at===c&&!(walking&&walking.seat===i)) S.put(p.health?ART.pawn(p.colour,Q):ART.fallen(p.colour,Q),...roomSpot(c,i),0,Iso.ink(p.colour)); });
  S.show($("#room"),Z);
  if(mapDirty||walking){ mapDirty=false; const T=mapScreen; T.copy(mapBase);
    V.rooms.forEach(r=>{ if(r.left&&r.kind==="temple") T.put(ART.cardsSmall(r.left),...ART.mid(r.cell),6,Iso.ink("bone")); });
    Object.entries(V.blocks).forEach(([k,card])=>{ const [c,d]=k.split(":").map(Number); T.put(ART.sprite(E.kindOf(card),.5*Q,d%2===1),...doorOnMap(c,d),1,ART.inkOf(E.kindOf(card))); });
    V.players.forEach((p,i)=>{ if(!p.gone) T.put(p.health||w&&w.seat===i?ART.pawn(p.colour,.5*Q):ART.fallen(p.colour,.5*Q),...(w&&w.seat===i?w.m:mapSpot(p.at,i)),1,Iso.ink(p.colour)); });
    T.show($("#map"),Z); }
}
requestAnimationFrame(frame);
function act(a){ if(mode==="host") hostApply(mySeat,a); else if(net.link) net.link.send({t:"action",seq:++net.seq,a}); else flash(ERR.lostHost); }
function useRemedy(id,at){ selRemedy=null; act({type:"remedy",id,at}); }
function boardTap(e){
  const t=e.target.closest("[data-go],[data-place],[data-clear],[data-info],[data-point]"); if(!t||V.over) return; const d=t.dataset;
  if(d.go) act({type:"move",to:+d.go}); else if(d.place) act({type:"place",dir:+d.place}); else if(d.clear) useRemedy(selRemedy,d.clear);
  else if(d.info){ const card=V.blocks[d.info], c=Object.keys(E.REMEDIES).filter(r=>E.canClear(r,card)); flash(`${E.nameOf(card)}: cleared by ${list(c.map(r=>E.REMEDIES[r].name)).replace(" and "," or ")}.`); }
  else if(d.point) act({type:"point",cell:+d.point});
}
["#board","#room-ui"].forEach(b=>{ $(b).addEventListener("click",boardTap); $(b).addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); boardTap(e); } }); });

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
  $("#found-n").textContent=V.found.length+" of 8"; $("#found").innerHTML=Object.keys(E.TREASURES).map(k=>V.found.includes("t:"+k)?`<li title="${E.TREASURES[k]}">${ART.icon(k)}<span class="sr">${E.TREASURES[k]}</span></li>`:`<li class="no">?</li>`).join("");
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
  else if(f.k==="point"){ const p=V.players[f.seat], [x,y]=mp(...ART.mid(f.cell),0), g=document.createElementNS("http://www.w3.org/2000/svg","g");
    g.setAttribute("class","point"); g.setAttribute("pointer-events","none"); g.innerHTML=`<polygon points="${diamond(f.cell,0)}" fill="none" stroke="${ART.HEX[p.colour]}" stroke-width="3"/>${label(x,y-6,esc(p.name.length>12?p.name.slice(0,11)+"…":p.name),ART.HEX[p.colour],"#000")}`;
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
{ const s=new Iso.Screen(250,72,125,60,Q), row=(S,at,z,ink)=>s.put(S,at/2,-at/2,z,ink); s.clear=true;   // the title picture: the team between two of the locals
  row(ART.sprite("vine",1.5*Q),-92,0,Iso.ink("danger")); row(ART.sprite("mossback",1.5*Q),92,0,Iso.ink("hollow"));
  E.COLOURS.forEach((c,i)=>row(ART.pawn(c,1.3*Q),-41+i*27,0,Iso.ink(c))); const c=document.createElement("canvas"); s.show(c,Z); $("#title-art").append(c); }
