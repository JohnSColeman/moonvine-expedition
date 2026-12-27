// Plays the game on separate "phones" (browser contexts) joined over real WebRTC, with the QR step
// replaced by pasting the text codes. Parts are independent:  node tests/net.js game [players] | rejoin | solo | relay
const {chromium}=require('playwright'), path=require('path'), assert=require('assert');
const bot=require('./bot.js'), URL='file://'+path.resolve(__dirname,'../index.html'), SHOTS=process.env.SHOTS;
const [part='game', count='4']=process.argv.slice(2), errs=[];
const shot=(p,n)=>SHOTS?p.screenshot({path:path.join(SHOTS,n+'.png')}):null;
async function phone(b,i,size){ const ctx=await b.newContext({viewport:size||(i?{width:390,height:844}:{width:1280,height:900})}), p=await ctx.newPage();
  p.on('pageerror',e=>errs.push(`p${i}: ${e.message}`)); p.on('console',m=>{ if(m.type()==='error') errs.push(`p${i}: ${m.text()}`); }); await p.goto(URL); return p; }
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
    const steps=await play(pages), over=await host.evaluate(()=>G.over); assert(over); for(const p of pages) await p.waitForSelector('#modal:not(.hidden) #btn-close'); await wait(300); await shot(host,'result');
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
    const t=await p.evaluate(()=>{ const real=Math.random, card=G.rooms.flatMap(r=>r.pile).find(E.isTreasure); G.rooms.forEach(r=>r.pile=r.pile.filter(c=>c!==card)); G.found=[card]; const cards=()=>V.rooms.reduce((n,r)=>n+r.left,0);
      act({type:'move',to:G.rooms[0].cell}); const a=[V.found.length,cards()], log=document.querySelector('#log').textContent; Math.random=()=>0; act({type:'end'}); Math.random=real;
      return {a, b:[V.found.length,cards()], quiet:document.querySelector('#log').textContent===log && document.querySelector('#reveal').classList.contains('hidden') && !document.querySelector('#flash').textContent}; });
    assert.deepStrictEqual(t.b,[t.a[0]-1,t.a[1]+1]); assert(t.quiet,'the theft is silent'); await play([p]); assert(await p.evaluate(()=>!!G.over));
    for(const w of [320,360,768,1024]){ await p.setViewportSize({width:w,height:740}); assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll at '+w); }
    await p.evaluate(()=>{ closeModal(); showRules(); }); await wait(100); await shot(p,'rules'); console.log('solo game finished; fits 320 to 1024 px'); }
  if(part==='relay'){ const p=await phone(b,0), host=async()=>{ await p.reload(); await p.fill('#my-name','Robin'); await p.click('#btn-host'); };
    const state=()=>p.textContent('#relay-state'), type=async(u,c)=>{ await p.evaluate(([u,c])=>{ document.querySelector('#relay-box').open=true; document.querySelector('#relay-user').value=u; document.querySelector('#relay-pass').value=c; saveRelay(); },[u,c]); };
    await host(); assert.strictEqual(await state(),'off');
    await p.evaluate(()=>localStorage.setItem('hotpress-p2p-relay',JSON.stringify({u:'test-user',c:'test-pass'}))); await host(); assert.strictEqual(await state(),'on');
    await p.click('#btn-add'); await p.waitForSelector('#offer-text',{state:'attached'}); assert.deepStrictEqual(await p.evaluate(async()=>(await NET.decode(document.querySelector('#offer-text').value)).r),{u:'test-user',c:'test-pass'});
    await type('other','login'); await host(); assert.strictEqual(await p.evaluate(()=>getRelay().u),'other');
    await type('',''); await host(); assert.strictEqual(await state(),'off'); assert(await p.evaluate(()=>localStorage.getItem('hotpress-p2p-relay').includes('test-user')));
    console.log('uses the Hot Off The Press! login; typing or clearing one here leaves that game alone'); }
  assert.deepStrictEqual(errs,[]); console.log(part+': passed');
 }catch(e){ console.log('FAILED',part,count,e.message.slice(0,900),errs); process.exitCode=1; } await b.close(); })();
