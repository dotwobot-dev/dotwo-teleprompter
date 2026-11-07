// Usage: PLAYWRIGHT_MODULE=/existing/playwright node tests/prototype-arrows-preview.cjs [source-root] [evidence-dir] [--baseline]
// Real Chromium renderers, simulated IPC and frozen Chromium Talento frame; NOT native Electron preview.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const out=path.resolve(process.argv[3]||path.join(root,'tmp/prototype'));
const baseline=process.argv.includes('--baseline');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 const traces=[],matrix=[],layouts=[],errors=[];let control,talent,frame;let queue=Promise.resolve();let closing=false;
 try {
 await context.route(/^https?:/,r=>r.abort());
 await context.exposeBinding('labBridge',({page},method,payload)=>{
  if(closing)return false;
  if(method==='listScreens')return [{id:1,label:'LAB sintético 1440 × 900',size:{width:1440,height:900}}];
  if(method==='getVersion')return '0.2.1-beta.1';
  if(method==='checkForUpdate')return {status:'unavailable'};
  if(method==='capturePreview')return frame?{status:'ready',frame,width:1440,height:900}:{status:'unavailable'};
  if(['openPrompter','closePrompter'].includes(method))return true;
  if(['setState','sendCommand','sendRuntime'].includes(method)){
   traces.push({from:page===control?'control':'talent',method,payload});
   queue=queue.then(()=>method==='setState'?talent.evaluate(p=>window.labCallbacks.state?.(p),payload):method==='sendCommand'?talent.evaluate(p=>window.labCallbacks.command?.(p),payload):control.evaluate(p=>window.labCallbacks.runtime?.(p),payload));
   return true;
  }
  return {canceled:true};
 });
 await context.addInitScript(()=>{window.labCallbacks={};window.teleprompter={};for(const m of ['listScreens','getVersion','checkForUpdate','capturePreview','openPrompter','closePrompter','openTextFile','readTextFile','saveTextFile','saveSession','openSession','downloadUpdate','setState','sendCommand','sendRuntime'])window.teleprompter[m]=p=>window.labBridge(m,p);for(const [m,k]of Object.entries({onState:'state',onCommand:'command',onRuntime:'runtime',onClosed:'closed',onDisplayMode:'displayMode'}))window.teleprompter[m]=cb=>window.labCallbacks[k]=cb;});
 control=await context.newPage();talent=await context.newPage();for(const p of [control,talent])p.on('pageerror',e=>errors.push(e.message));
 await talent.goto(pathToFileURL(path.join(root,'src/prompter.html')).href);
 await control.goto(pathToFileURL(path.join(root,'src/control.html')).href);
 await control.waitForFunction(()=>document.querySelector('#screenSelect').options.length>0);
 async function settle(){await control.waitForTimeout(120);await queue;await talent.waitForTimeout(30);}
 const text='# INICIO\n\n'+Array.from({length:18},(_,i)=>`Párrafo ${i+1}. Esta es una copia sintética para valorar la lectura del talento. El equipo prepara la siguiente noticia y mantiene el ritmo de lectura.\nSegunda línea del mismo párrafo, sin cambiar secciones ni guion.`).join('\n\n')+'\n\n## CIERRE\n\nFin de la prueba.';
 await control.locator('#scriptText').fill(text);
 await control.evaluate(()=>updateState({followCursor:false,currentWordHighlight:false}));
 await control.locator('#openPrompter').click();await settle();
 // A frozen frame from the actual lab Talento renderer; no changes to capturePreview implementation.
 await talent.screenshot({path:path.join(out,'talent-chromium-fixture.png')});
 frame='data:image/png;base64,'+(await talent.screenshot()).toString('base64');
 await control.evaluate(()=>restartPrompterPreview());await control.waitForFunction(()=>!document.querySelector('#talentPreviewImage').hidden);
 await control.evaluate(()=>{window.labKeys=[];window.addEventListener('keydown',e=>window.labKeys.push({key:e.key,code:e.code,target:e.target.id||e.target.tagName,prevented:e.defaultPrevented}));});
 for(const viewport of [{width:1440,height:900},{width:1180,height:820}]){
  await control.setViewportSize(viewport);await settle();
  await control.evaluate(()=>{document.activeElement.blur();document.querySelector('.settings-scroll').scrollTop=0;});
  const metrics=await control.evaluate(()=>{
   const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
   const overflow=[...document.querySelectorAll('.topbar,.scriptbar,.script-map,.control-fixed,.settings-scroll')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>({class:e.className,scroll:e.scrollWidth,client:e.clientWidth}));
   return {window:{width:innerWidth,height:innerHeight},editor:rect('.editor-pane'),textarea:rect('#scriptText'),column:rect('.control-pane'),preview:rect('.talent-preview-viewport'),image:rect('#talentPreviewImage'),fixed:rect('.control-fixed'),settings:rect('.settings-scroll'),documentOverflow:document.documentElement.scrollWidth>innerWidth,overflow,legend:document.querySelector('.shortcut-hints').textContent};
  });
  assert.equal(metrics.documentOverflow,false);assert.deepEqual(metrics.overflow,[]);assert(metrics.textarea.height>160);assert(metrics.settings.height>100);assert(metrics.fixed.bottom<viewport.height);
  assert(metrics.legend.includes(baseline?'←/→ párrafo · ↑/↓ velocidad':'↑/↓ párrafo · ←/→ velocidad'));
  await control.screenshot({path:path.join(out,`control-${viewport.width}x${viewport.height}.png`)});
  // Every setting remains reachable via the existing internal scroll area, not silently removed.
  const reachable=[];
  for(const id of ['speed','speedSlow','speedNormal','speedFast','countdownSeconds','fontSize','lineHeight','columnWidth','verticalPosition','mirror','guide','lightTheme','fontFamily','setupPresetSelect','applySetupPreset','saveSetupPreset','deleteSetupPreset']){
   const el=control.locator('#'+id);await el.scrollIntoViewIfNeeded();
   const ok=await el.evaluate(e=>{const r=e.getBoundingClientRect(),p=document.querySelector('.settings-scroll').getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=p.left-1&&r.right<=p.right+1&&r.top>=p.top-1&&r.bottom<=p.bottom+1;});
   assert(ok,id+' reachable');reachable.push(id);
  }
  await control.screenshot({path:path.join(out,`settings-bottom-${viewport.width}x${viewport.height}.png`)});
  layouts.push({...metrics,reachable});
 }
 await control.setViewportSize({width:1440,height:900});
 const commandCount=()=>traces.filter(t=>t.method==='sendCommand').length;
 const commandsSince=n=>traces.filter(t=>t.method==='sendCommand').slice(n).map(t=>t.payload);
 const speed=()=>control.evaluate(()=>state.speed);
 async function keyCase(name,focus,key,expectedCommand,delta){
  await control.evaluate(()=>updateState({speed:2.2}));await settle();
  if(focus==='body')await control.evaluate(()=>document.activeElement.blur());else await control.locator(focus).focus();
  if(['backward','forward'].includes(expectedCommand))await talent.evaluate(()=>{scrollY=getMaxScroll()/2;renderScroll();});
  const scrollBefore=await talent.evaluate(()=>scrollY);
  const n=commandCount(),before=await speed();await control.keyboard.press(key);await settle();
  const commands=commandsSince(n),after=await speed(),scrollAfter=await talent.evaluate(()=>scrollY);
  if(expectedCommand==='backward')assert(scrollAfter<scrollBefore);
  if(expectedCommand==='forward')assert(scrollAfter>scrollBefore);
  assert.deepEqual(commands,expectedCommand?[expectedCommand]:[]);assert(Math.abs(after-before-delta)<1e-8);
  matrix.push({name,focus,key,commands,before,after,scrollBefore,scrollAfter,event:await control.evaluate(()=>labKeys.at(-1))});
 }
 const mapping=baseline?{ArrowLeft:['backward',0],ArrowRight:['forward',0],ArrowUp:[null,.1],ArrowDown:[null,-.1]}:{ArrowUp:['backward',0],ArrowDown:['forward',0],ArrowRight:[null,.1],ArrowLeft:[null,-.1]};
 for(const focus of ['body','#reset','.talent-preview summary'])for(const [key,[cmd,delta]]of Object.entries(mapping))await keyCase('outside-editor',focus,key,cmd,delta);
 for(const key of baseline?['ArrowUp','ArrowDown']:['ArrowRight','ArrowLeft'])await keyCase('shift-speed','body','Shift+'+key,null,key.endsWith('Up')||key.endsWith('Right')?.5:-.5);
 for(const key of baseline?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'])await keyCase('shift-paragraph','body','Shift+'+key,key.endsWith('Left')||key.endsWith('Up')?'backward':'forward',0);
 // Both editor-follow modes: real caret and selection, not just synthetic events.
 for(const follow of [false,true])for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Shift+ArrowLeft','Shift+ArrowRight','Shift+ArrowUp','Shift+ArrowDown']){
  await control.evaluate(follow=>{updateState({speed:2.2,currentWordHighlight:follow});els.scriptText.focus();els.scriptText.setSelectionRange(260,260);},follow);await settle();
  const n=commandCount(),before=await speed();await control.keyboard.press(key);await settle();
  const actual=await control.evaluate(()=>({start:els.scriptText.selectionStart,end:els.scriptText.selectionEnd,event:labKeys.at(-1)}));
  const commands=commandsSince(n),after=await speed();
  if(!baseline||!follow){assert.deepEqual(commands,[]);assert.equal(after,before);assert.equal(actual.event.prevented,false);assert(actual.start!==260||actual.end!==260);}
  else {assert(actual.event.prevented);}
  matrix.push({name:'editor-native',follow,key,commands,before,after,...actual});
 }
 if(!baseline){
  await control.evaluate(()=>{const e=document.createElement('div');e.id='labEditable';e.contentEditable='true';e.textContent='Texto editable de laboratorio';document.querySelector('.editor-pane').append(e);});
  for(const focus of ['#scriptSearchInput','#markupCameraValue','#labEditable','#speed','#countdownSeconds']){
   if(focus==='#markupCameraValue')await control.locator('#markupHelpButton').click();
   for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']){
    await control.locator(focus).focus();const n=commandCount();await control.keyboard.press(key);await settle();
    assert.deepEqual(commandsSince(n),[]);const event=await control.evaluate(()=>labKeys.at(-1));assert.equal(event.prevented,false);
    matrix.push({name:'native-control',focus,key,event});
   }
   if(focus==='#markupCameraValue')await control.evaluate(()=>els.markupHelpDialog.close());
  }
  await control.evaluate(()=>document.querySelector('#labEditable').remove());
 }
 // Range, units, clamp and existing shortcuts are the same before and after.
 assert.deepEqual(await control.locator('#speed').evaluate(e=>({min:e.min,max:e.max,step:e.step})),{min:'0.5',max:'4.5',step:'0.1'});
 assert((await control.locator('#speedValue').textContent()).includes('palabras/s'));
 for(const [value,key,want]of [[.5,baseline?'ArrowDown':'ArrowLeft',.5],[4.5,baseline?'ArrowUp':'ArrowRight',4.5]]){
  await control.evaluate(v=>updateState({speed:v}),value);await control.evaluate(()=>document.activeElement.blur());await control.keyboard.press(key);await settle();assert.equal(await speed(),want);matrix.push({name:'clamp',value,key,want});
 }
 for(const [key,cmd]of [['Home','reset'],['End','end'],['b','standbyToggle']])await keyCase('unchanged-shortcut','body',key,cmd,0);
 await keyCase('unchanged-shortcut','body','+',null,.1);await keyCase('unchanged-shortcut','body','-',null,-.1);
 await control.evaluate(()=>{isPlaying=false;isCountingDown=false;});await keyCase('unchanged-shortcut','body','Space','play',0);
 await control.evaluate(()=>{isPlaying=false;isCountingDown=false;updateState({countdownSeconds:3});});await keyCase('unchanged-shortcut','body','Meta+Enter','countdownPlay',0);
 assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({baseline,runtime:{browser:browser.version(),node:process.version,platform:process.platform,arch:process.arch},preview:'Frozen screenshot of Chromium Talento 1440x900 via simulated capturePreview; no native preview',layouts,matrix,errors},null,2));
 console.log(JSON.stringify({baseline,layouts:layouts.length,matrix:matrix.length,errors}));
 }finally{closing=true;await queue;fs.writeFileSync(path.join(out,'bridge-trace.json'),JSON.stringify(traces,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
