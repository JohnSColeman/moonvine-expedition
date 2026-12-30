// Plays the game on separate "phones" (browser contexts) joined over real WebRTC, with the QR step
// replaced by pasting the text codes. Parts are independent:  node tests/net.js game [players] | rejoin | solo | traps | relay
const {chromium}=require('playwright'), path=require('path'), assert=require('assert');
const bot=require('./bot.js'), URL='file://'+path.resolve(__dirname,'../index.html'), SHOTS=process.env.SHOTS;
const [part='game', count='4']=process.argv.slice(2), errs=[];
const shot=(p,n)=>SHOTS?p.screenshot({path:path.join(SHOTS,n+'.png')}):null;
async function phone(b,i,size){ const ctx=await b.newContext({viewport:size||(i?{width:390,height:844}:{width:1280,height:900})}), p=await ctx.newPage();
  p.on('pageerror',e=>errs.push(`p${i}: ${e.message}`)); p.on('console',m=>{ if(m.type()==='error') errs.push(`p${i}: ${m.text()}`); }); await p.goto(URL);
  await p.addLocatorHandler(p.locator('#btn-trap'),b=>b.click()); return p; }   // whoever sets off a trap closes its dialog and plays on
async function toResult(p){ await p.waitForSelector('#btn-trap, #modal:not(.hidden) #btn-close',{timeout:20000}); await p.evaluate(()=>{ const b=document.querySelector('#btn-trap'); if(b) b.click(); }); await p.waitForSelector('#modal:not(.hidden) #btn-close'); }
async function swap(host,guest,h,g){ await host.waitForSelector(`${h} #offer-text`,{state:'attached'}); const offer=await host.inputValue(`${h} #offer-text`);
  await guest.fill(`${g} #offer-paste`,offer); await guest.click(`${g} #btn-use-offer`); await guest.waitForSelector(`${g} #answer-text`,{state:'attached'});
  const ans=await guest.inputValue(`${g} #answer-text`); await host.fill(`${h} #reply-paste`,ans); await host.click(`${h} #btn-use-reply`); }
async function table(b,n){ const pages=[]; for(let i=0;i<n;i++) pages.push(await phone(b,i)); const host=pages[0];
  await host.fill('#my-name','Robin'); await host.click('#btn-host');
  for(let i=1;i<n;i++){ const g=pages[i]; await g.fill('#my-name',['','Robin','Sam','Alex'][i]); await g.click('#btn-join'); await host.click('#btn-add'); if(i===1) await shot(host,'pairing');
    await swap(host,g,'#pair-box','#join-box'); for(const p of [host,g]) await p.waitForFunction(k=>document.querySelectorAll('.lob-row').length===k,i+1); }
  return pages; }
async function synced(pages){ const [rev,v]=await pages[0].evaluate(()=>[net.rev,JSON.stringify(E.viewFor(G))]);
  for(const p of pages.slice(1)){ await p.waitForFunction(r=>net.rev>=r,rev); assert.strictEqual(await p.evaluate(()=>JSON.stringify(V)),v,'views match');
    assert(!(await p.evaluate(()=>G)),'guests never hold the full game'); if(!JSON.parse(v).over) assert(!v.includes('"pile"')); } }
// Play through the real buttons, alternating between the map and the panel.
async function play(pages,max=400){ let steps=0;
  for(;steps<max;steps++){ await synced(pages); const g=await pages[0].evaluate(()=>JSON.parse(JSON.stringify(G))); if(g.over) break;
    const p=pages[g.order[g.turn]], a=bot(g), map=steps%2, tap=s=>p.locator(s).first().dispatchEvent('click');
    if(a.type==='move') await tap(`${map?'#board':'#turn'} [data-go="${a.to}"]`); else if(a.type==='search') await p.click('#btn-search'); else if(a.type==='end') await p.click('#btn-end');
    else if(a.type==='place') await tap(`${map?'#board':'#turn'} [data-place="${a.dir}"]`); else if(a.at==='pending') await p.click(`[data-cure="${a.id}"]`);
    else { await p.click(`#remedies [data-r="${a.id}"]`); await tap(`#board [data-clear="${a.at}"]`); }
    const rev=await pages[0].evaluate(()=>net.rev);
    await pages[0].waitForFunction(o=>JSON.stringify([G.players,G.turnNo,G.searched,G.pending,G.remedies])!==o,JSON.stringify([g.players,g.turnNo,g.searched,g.pending,g.remedies]),{timeout:8000}).catch(()=>{ throw new Error('no effect: '+JSON.stringify(a)); });
    if(SHOTS&&steps===9){ await wait(900); await shot(pages[0],'desktop'); if(pages[1]) await pages[1].screenshot({path:path.join(SHOTS,'phone.png'),fullPage:true}); }
    for(const q of pages){ const bad=await q.evaluate(()=>(document.body.innerText.match(/.{0,30}\b(undefined|NaN|null)\b.{0,20}/)||[])[0]); if(bad) errs.push('shows: '+bad); } }
  return steps; }
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{ const b=await chromium.launch(); try{
  if(part==='game'){ const n=+count, pages=await table(b,n), host=pages[0];
    assert.deepStrictEqual(await host.evaluate(()=>net.lobby.map(p=>p.name)),['Robin','Robin 2','Sam','Alex'].slice(0,n));
    const free=await pages[1].evaluate(()=>[...document.querySelectorAll('#colours button:not(:disabled)')].map(x=>x.dataset.c)); await pages[1].click(`#colours [data-c="${free[free.length-1]}"]`);
    await host.waitForFunction(c=>net.lobby[1].colour===c,free[free.length-1]); assert.strictEqual(new Set(await host.evaluate(()=>net.lobby.map(p=>p.colour))).size,n);
    await shot(host,'lobby'); await host.click('#btn-start'); for(const p of pages) await p.waitForSelector('#game:not(.hidden)'); await synced(pages);
    // out of turn: refused; pointing: seen by everyone
    const idle=await host.evaluate(()=>G.order[1]), before=await host.evaluate(()=>net.rev); await pages[idle].evaluate(()=>act({type:'end'})); await pages[idle].waitForFunction(()=>/isn't your turn/.test(document.querySelector('#flash').textContent)); assert.strictEqual(await host.evaluate(()=>net.rev),before);
    await pages[idle].evaluate(()=>act({type:'point',cell:5})); for(const p of pages) await p.waitForSelector('#g-points .point',{state:'attached'});
    const steps=await play(pages), over=await host.evaluate(()=>G.over); assert(over); for(const p of pages) await toResult(p); await wait(300); await shot(host,'result');
    await host.click('#btn-again'); for(const p of pages) await p.waitForFunction(()=>V&&!V.over&&document.querySelector('#modal').classList.contains('hidden')); await synced(pages);
    console.log(`${n} phones, ${steps} moves, ${over.win?'won':'lost'}, then a new game with the same team`); }
  if(part==='rejoin'){ const pages=await table(b,3), host=pages[0]; await host.click('#btn-start'); await pages[2].waitForSelector('#game:not(.hidden)'); 
    await pages[1].reload(); await host.waitForSelector('#pause:not(.hidden)',{timeout:15000}); await pages[2].waitForSelector('#pause:not(.hidden)');
    await host.click('[data-rj="1"]'); await pages[1].click('#btn-join'); await swap(host,pages[1],'#pause-rejoin','#join-box'); await pages[1].waitForSelector('#game:not(.hidden)'); for(const p of pages) await p.waitForSelector('#pause',{state:'hidden'}); await synced(pages); console.log('guest rejoined after a reload');
    const was=await host.evaluate(()=>JSON.stringify(G)); await host.reload(); for(const p of pages.slice(1)) await p.waitForSelector('#pause:not(.hidden) #btn-scan-offer',{timeout:15000});
    await host.click('#btn-host-resume'); assert.strictEqual(await host.evaluate(()=>JSON.stringify(G)),was);
    await host.click('[data-rj="1"]'); await swap(host,pages[1],'#pause-rejoin','#pause-rejoin'); await pages[1].waitForFunction(()=>net.link); await host.waitForSelector('[data-drop="2"]'); console.log('host resumed the saved game; guest came back');
    await host.click('[data-drop="2"]'); await host.waitForSelector('#pause',{state:'hidden'}); assert(await host.evaluate(()=>G.players[2].gone)); await pages[1].waitForSelector('#pause',{state:'hidden'}); await play(pages.slice(0,2)); assert(await host.evaluate(()=>!!G.over)); console.log('carried on without the third player to the end'); }
  if(part==='solo'){ const p=await phone(b,0,{width:360,height:740}); await p.fill('#my-name','Robin'); await p.click('#btn-host'); await p.click('#btn-start');
    // the thief on screen: a treasure goes, a cave gains a card, and nothing says so
    const t=await p.evaluate(()=>{ const real=Math.random; Math.random=()=>.99; const card=G.rooms.flatMap(r=>r.pile).find(E.isTreasure); G.rooms.forEach(r=>r.pile=r.pile.filter(c=>c!==card)); G.found=[card]; const cards=()=>V.rooms.reduce((n,r)=>n+r.left,0);
      act({type:'move',to:G.rooms[0].cell}); const a=[V.found.length,cards()], log=document.querySelector('#log').textContent; Math.random=()=>0; act({type:'end'}); Math.random=real;
      return {a, b:[V.found.length,cards()], quiet:document.querySelector('#log').textContent===log && document.querySelector('#reveal').classList.contains('hidden') && !document.querySelector('#flash').textContent}; });
    assert.deepStrictEqual(t.b,[t.a[0]-1,t.a[1]+1]); assert(t.quiet,'the theft is silent'); assert.strictEqual(await p.locator('#players .hp').getAttribute('aria-label'),'10 of 10 health'); if(SHOTS){ await p.evaluate(()=>{ V.players[0].health=7; springTrap({seat:0,id:'boulder',health:7}); }); await p.waitForFunction(()=>document.querySelector('#btn-trap')); await shot(p,'solo-trap'); await p.evaluate(()=>document.querySelector('#btn-trap').click()); }
    await play([p]); assert(await p.evaluate(()=>!!G.over)); await toResult(p);
    for(const w of [320,360,768,1024]){ await p.setViewportSize({width:w,height:740}); assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll at '+w); }
    await p.evaluate(()=>{ closeModal(); showRules(); }); await wait(100); await shot(p,'rules'); console.log('solo game finished; fits 320 to 1024 px'); }
  if(part==='traps'){ const pages=await table(b,2), [host,guest]=pages; await host.click('#btn-start'); await guest.waitForSelector('#game:not(.hidden)');
    for(const p of pages) await p.removeLocatorHandler(p.locator('#btn-trap')); const hp=(p,i)=>p.locator('#players .hp').nth(i).getAttribute('aria-label'), hit=(seat,r,which)=>host.evaluate(([seat,r,which])=>{ const real=Math.random, v=[0,which]; Math.random=()=>v.length?v.shift():.99; hostApply(seat,{type:'move',to:G.rooms[r].cell}); Math.random=real; },[seat,r,which]);
    await host.evaluate(()=>{ G.order=[1,0]; G.turn=0; net.rev++; hostSend([]); }); await synced(pages); for(const p of pages) assert.strictEqual(await hp(p,0),'6 of 6 health');
    // the guest sets off the worst trap: a dialog for them, a card for the host, health on both screens
    await hit(1,0,.99); await guest.waitForSelector('#btn-trap'); const text=await guest.innerText('.trap'), name=await guest.evaluate(()=>E.TRAPS[V.rooms[0].kind==='cave'?'flame':'boulder'].name);
    assert(text.toLowerCase().includes(name.toLowerCase())&&/lose 3 health points/.test(text)&&/3 left/.test(text),text); await host.waitForFunction(n=>document.querySelector('#reveal').textContent.includes(n)&&!document.querySelector('#reveal').classList.contains('hidden'),name); assert.strictEqual(await host.locator('#btn-trap').count(),0,'only the player it hit gets the dialog');
    for(const p of pages) assert.strictEqual(await hp(p,0),'3 of 6 health'); await wait(300); await shot(guest,'trap-phone'); await shot(host,'trap-host'); await guest.click('#btn-trap'); assert(await guest.isHidden('#modal')); assert(/3 of 6/.test(await guest.innerText('.my-hp')));
    // and again: knocked out, and skipped from now on
    await guest.evaluate(()=>act({type:'end'})); await host.waitForFunction(()=>E.cur(G)===0); await host.evaluate(()=>act({type:'end'})); await hit(1,1,.99); await guest.waitForFunction(()=>/knocked out/i.test((document.querySelector('.trap')||{}).innerText||'')); await shot(guest,'trap-out'); await guest.click('#btn-trap');
    assert.strictEqual(await hp(host,0),'0 of 6 health'); assert.strictEqual(await host.evaluate(()=>E.cur(G)),0); await host.evaluate(()=>act({type:'end'})); assert.strictEqual(await host.evaluate(()=>E.cur(G)),0,'skipped'); await wait(2300); assert(/turns are skipped/.test(await guest.innerText('.my-hp'))); await shot(guest,'after-out'); await shot(host,'after-host');
    // the last one standing falls: the trap dialog comes first, then the result
    await host.evaluate(()=>{ G.players[0].health=1; }); await hit(0,2,.99); await host.waitForSelector('#btn-trap'); await wait(2200); assert.strictEqual(await host.locator('#btn-trap').count(),1,'the result waits'); await host.keyboard.press('Escape');
    for(const p of pages){ await p.waitForSelector('#modal:not(.hidden) #btn-close'); assert(/Nobody is left standing/i.test(await p.innerText('#modal'))); }
    await host.click('#btn-again'); await synced(pages); await guest.waitForFunction(()=>V&&!V.over); for(const p of pages) assert.strictEqual(await hp(p,0),'6 of 6 health'); console.log('trap dialog, health, knock-out, skipped turns and the lost game all shown'); }
  if(part==='relay'){ const p=await phone(b,0), host=async()=>{ await p.reload(); await p.fill('#my-name','Robin'); await p.click('#btn-host'); };
    const state=()=>p.textContent('#relay-state'), type=async(u,c)=>{ await p.evaluate(([u,c])=>{ document.querySelector('#relay-box').open=true; document.querySelector('#relay-user').value=u; document.querySelector('#relay-pass').value=c; saveRelay(); },[u,c]); };
    await host(); assert.strictEqual(await state(),'off');
    await p.evaluate(()=>localStorage.setItem('hotpress-p2p-relay',JSON.stringify({u:'test-user',c:'test-pass'}))); await host(); assert.strictEqual(await state(),'on');
    await p.click('#btn-add'); await p.waitForSelector('#offer-text',{state:'attached'}); assert.deepStrictEqual(await p.evaluate(async()=>(await NET.decode(document.querySelector('#offer-text').value)).r),{u:'test-user',c:'test-pass'});
    await type('other','login'); await host(); assert.strictEqual(await p.evaluate(()=>getRelay().u),'other');
    await type('',''); await host(); assert.strictEqual(await state(),'off'); assert(await p.evaluate(()=>localStorage.getItem('hotpress-p2p-relay').includes('test-user')));
    console.log('uses the Hot Off The Press! login; typing or clearing one here leaves that game alone'); }
  assert.deepStrictEqual(errs,[]); console.log(part+': passed');
 }catch(e){ for(const c of b.contexts()) for(const p of c.pages()) console.log('phone:',await p.evaluate(()=>JSON.stringify({rev:net.rev,over:V&&V.over,turn:V&&V.turnNo,walking:!!walking,link:!!net.link,missing:net.missing,flash:document.querySelector('#flash').textContent,pause:document.querySelector('#pause').innerText.slice(0,60),modal:document.querySelector('#modal-body').innerText.slice(0,50)})).catch(x=>x.message));
  console.log('FAILED',part,count,e.message.slice(0,900),(e.stack.match(/net\.js:\d+:\d+/g)||[]).join(' '),errs); process.exitCode=1; } await b.close(); })();
