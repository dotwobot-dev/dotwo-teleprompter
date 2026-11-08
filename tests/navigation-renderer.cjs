// Usage: PLAYWRIGHT_MODULE=/existing/playwright node tests/navigation-renderer.cjs [source-root] [evidence-dir] [--baseline | --integration]
// Real HTML/JS renderers; serialized simulated IPC. No Electron/main/preload/native claim.
// Uso: node diagnose.cjs. Renderizadores originales; IPC simulado, sin Electron ni cambios de producto.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');const {pathToFileURL}=require('node:url');
const root=path.resolve(process.argv[2] || path.join(__dirname,'..'));
const out=path.resolve(process.argv[3] || path.join(root,'tmp/navigation'));fs.mkdirSync(out,{recursive:true});
const baseline=process.argv.includes('--baseline');
(async()=>{const browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:1440,height:900}});const traces=[],results=[],errors=[];let control,talent,previewFrame;let queue=Promise.resolve();
try{
await context.route(/^https?:/,r=>r.abort());
await context.exposeBinding('labBridge',({page},method,payload)=>{
 if(method==='listScreens')return [{id:1,label:'LAB synthetic',size:{width:1440,height:900}}];
 if(method==='getVersion')return '0.2.1-beta.1';
 if(method==='checkForUpdate')return {status:'unavailable'};
 if(method==='capturePreview')return previewFrame?{status:'ready',frame:previewFrame,width:1440,height:900}:{status:'unavailable'};
 if(method==='openPrompter')return true;
 if(method==='closePrompter')return true;
 if(method==='setState'||method==='sendCommand'||method==='sendRuntime'){
   traces.push({t:Date.now(),from:page===control?'Control':'Talento',method,payload});
   queue=queue.then(()=>method==='setState'?talent.evaluate(p=>window.labCallbacks.state?.(p),payload):method==='sendCommand'?talent.evaluate(p=>window.labCallbacks.command?.(p),payload):control.evaluate(p=>window.labCallbacks.runtime?.(p),payload));
   return true;
 }
 return {canceled:true};
});
await context.addInitScript(()=>{window.labCallbacks={};window.teleprompter={};for(const m of ['listScreens','getVersion','checkForUpdate','capturePreview','openPrompter','closePrompter','openTextFile','readTextFile','saveTextFile','saveSession','openSession','downloadUpdate','setState','sendCommand','sendRuntime'])window.teleprompter[m]=p=>window.labBridge(m,p);for(const [m,k]of Object.entries({onState:'state',onCommand:'command',onRuntime:'runtime',onClosed:'closed',onDisplayMode:'displayMode'}))window.teleprompter[m]=cb=>window.labCallbacks[k]=cb;});
control=await context.newPage();talent=await context.newPage();for(const p of [control,talent])p.on('pageerror',e=>errors.push(e.message));
await talent.goto(pathToFileURL(path.join(root,'src/prompter.html')).href);await control.goto(pathToFileURL(path.join(root,'src/control.html')).href);await control.waitForFunction(()=>document.querySelector('#screenSelect').options.length>0);
async function settle(){await control.waitForTimeout(180);await queue;await talent.waitForTimeout(80);}
async function snapshot(){await settle();return {control:await control.evaluate(()=>({speed:state.speed,label:document.querySelector('#speedValue').textContent,range:{min:els.speed.min,max:els.speed.max,step:els.speed.step,value:els.speed.value},focus:document.activeElement.id||document.activeElement.tagName,selection:els.scriptText.selectionStart,sectionOptions:[...els.sectionSelect.options].map(o=>({value:o.value,text:o.textContent})),markOptions:[...els.markSelect.options].map(o=>({value:o.value,text:o.textContent})),followCursor:state.followCursor})),talent:await talent.evaluate(()=>({speed:state.speed,effective:getEffectiveReadingSpeed(),offset:localSpeedOffset,scrollY,maxScroll:getMaxScroll(),isPlaying,sections:[...content.querySelectorAll('[data-section-index]')].map(p=>({index:p.dataset.sectionIndex,text:p.textContent,top:p.offsetTop})),paragraphs:content.querySelectorAll('.paragraph').length}))};}
let checks=0;
async function record(name,detail){results.push({name,...detail});console.log(name);checks++;}
async function fixture(text){await control.locator('#scriptText').fill(text);await control.evaluate(()=>updateState({followCursor:false,currentWordHighlight:false}));await settle();}
const para=i=>`Párrafo sintético ${i}: texto para distinguir el destino correcto. `.repeat(5);
const filler=Array.from({length:10},(_,i)=>para(i)).join('\n\n');
const rawSession='\uFEFF# INICIO\r\n\r\n'+filler.replace(/\n/g,'\r\n')+'\r\n## MEDIO\r\ntexto\r\n### FINAL\r\n'+filler.replace(/\n/g,'\r\n');
const fixtures=[
 {name:'heading-markup',text:'# INICIO\n\n'+filler+'\n\n## // TÍTULO\n### ==RESALTE==\n\n'+filler,titles:['INICIO','// TÍTULO','==RESALTE==']},
 {name:'CRLF-session',mode:'state',text:rawSession,titles:['INICIO','MEDIO','FINAL']},
 {name:'separated',text:'# INICIO\n\n'+filler+'\n\n## MEDIO\n\n[CAM: 2]\n\n'+filler+'\n\n==RESALTE== final\n\n### CIERRE\n\nFin.',titles:['INICIO','MEDIO','CIERRE']},
 {name:'single-newlines',text:'# INICIO\n'+Array.from({length:20},(_,i)=>para(i)).join('\n')+'\n## MEDIO\nTexto posterior\n### CIERRE\nFinal.',titles:['INICIO','MEDIO','CIERRE']},
 {name:'mixed',text:'# INICIO\n\n'+para(1)+'\n## OCULTA\n'+para(2)+'\n\n'+filler+'\n\n## REAL\n\n'+filler+'\n\n### FINAL\n\nFin.',titles:['INICIO','OCULTA','REAL','FINAL']},
 {name:'consecutive-and-cues',text:'# INICIO\n\n'+filler+'\n\n[CAM: 1]\n[CAM: 2]\n==RESALTE== legible\n## UNO\n### DOS\n## [CAM: 3]\n## FINAL\n\n'+filler,titles:['INICIO','UNO','DOS','[CAM: 3]','FINAL']},
 {name:'CRLF',text:('\uFEFF# INICIO\n\n'+filler+'\n  ## MEDIO\ntexto\n### FINAL\n'+filler+'\n').replace(/\n/g,'\r\n'),titles:['INICIO','MEDIO','FINAL']}
];
await control.locator('#openPrompter').click();await settle();
let reproducedNoop=false,reproducedWrong=false;
for(const item of fixtures){
 if(item.mode==='state') {await control.evaluate(text=>updateState({text,followCursor:false,currentWordHighlight:false}),item.text);await settle();} else await fixture(item.text);
 const text=await control.locator('#scriptText').inputValue();
 const stateText=await control.evaluate(()=>state.text);
 const before=await snapshot();
 assert.deepEqual(before.control.sectionOptions.map(s=>s.text),item.titles);
 if(!baseline)assert.equal(before.talent.sections.length,item.titles.length);
 for(let i=0;i<item.titles.length;i++){
  await control.locator('#sectionSelect').selectOption(String(i));
  await control.locator('#jumpSectionControl').click();
  const caret=await control.locator('#scriptText').evaluate(el=>el.selectionStart);
  const lineOffset=text.lastIndexOf('\n',text.indexOf(item.titles[i]))+1;
  const expectedOffset=lineOffset+(text[lineOffset]==='\uFEFF'?1:0);
  // Preserve the BOM, but position the caret at the heading rather than before it.
  if(!baseline)assert.equal(caret,expectedOffset, JSON.stringify({fixture:item.name, i, textCR:(text.match(/\r/g)||[]).length,stateCR:(stateText.match(/\r/g)||[]).length,debug:await control.evaluate(()=>({sections, length:els.scriptText.value.length,stateLength:state.text.length}))}));
  await control.locator('#jumpStart').click();await settle();
  await control.locator('#jumpSectionPrompter').click();await settle();
  const observed=await snapshot();
  const target=await talent.evaluate(index=>{const el=content.querySelector(`[data-section-index="${index}"]`);return el?{text:el.textContent,start:Number(el.dataset.sourceStart),scroll:Math.max(0,Math.min(getMaxScroll(),el.offsetTop-(parseFloat(getComputedStyle(content).paddingTop)||0)))}:null;},i);
  if(baseline){
   if(item.name==='single-newlines'&&i===1){assert.equal(target,null);assert.equal(observed.talent.scrollY,0);reproducedNoop=true;}
   if(item.name==='mixed'&&i===2){assert.equal(target.text,'FINAL');reproducedWrong=true;}
  }else{
   assert(target);
   const sourceLine=stateText.lastIndexOf('\n',stateText.indexOf(item.titles[i]))+1;
   assert.equal(target.start,sourceLine+(stateText[sourceLine]==='\uFEFF'?1:0));
   assert(Math.abs(observed.talent.scrollY-target.scroll)<1);
   const expectedVisible=item.titles[i].replace(/\[CAM: 3\]/g,'').replace(/==(.+?)==/g,'$1');
   assert.equal(target.text,expectedVisible);
   assert.equal(await control.locator('#scriptText').inputValue(),text);
   assert.equal(await control.evaluate(()=>state.text),stateText);
  }
  await record(item.name+'-section-'+i,{caret,expectedOffset,target,scroll:observed.talent.scrollY});
  if((item.name==='single-newlines'&&i===1)||(item.name==='mixed'&&i===2)){await talent.screenshot({path:path.join(out,item.name+'-destination-talent.png')});await control.screenshot({path:path.join(out,item.name+'-destination-control.png')});}
 }
 // Check actual UI marks and cue rendering, not just shared parsing.
 if(!baseline && ['separated','consecutive-and-cues'].includes(item.name)){
  const expectedCues=item.name==='separated'?['CAM 2']:['CAM 1','CAM 2','CAM 3'];
  assert.deepEqual(await talent.locator('.cue-marker').evaluateAll(nodes=>nodes.map(n=>n.dataset.cueText)),expectedCues);
  assert.equal(await talent.locator('.highlight').textContent(),'RESALTE');
  const marks=await control.locator('#markSelect option').evaluateAll(nodes=>nodes.map(n=>({index:Number(n.value),label:n.textContent})));
  for(const mark of marks){
   await control.locator('#markSelect').selectOption(String(mark.index));
   await control.locator('#jumpMarkControl').click();assert.equal(await control.locator('#scriptText').evaluate(el=>el.selectionStart),mark.index);
   await control.locator('#jumpMarkPrompter').click();await settle();
   const actual=await talent.evaluate(()=>scrollY);
   const expected=await talent.evaluate(index=>{const ps=[...content.querySelectorAll('.paragraph')];const p=ps.find(p=>index>=Number(p.dataset.sourceStart)&&index<=Number(p.dataset.sourceEnd))||ps.find(p=>index<Number(p.dataset.sourceStart))||ps.at(-1);const start=Number(p.dataset.sourceStart),end=Number(p.dataset.sourceEnd);const fraction=end>start?Math.max(0,Math.min(1,(index-start)/(end-start))):0;return Math.max(0,Math.min(getMaxScroll(),p.offsetTop-(parseFloat(getComputedStyle(content).paddingTop)||0)+p.offsetHeight*fraction));},mark.index);
   assert(Math.abs(actual-expected)<1);
   await record(item.name+'-mark-'+mark.label,{index:mark.index,scroll:actual});
  }
 }
 if(['single-newlines','mixed','consecutive-and-cues'].includes(item.name))await talent.screenshot({path:path.join(out,item.name+'-talent.png')});
}
if(baseline){assert(reproducedNoop&&reproducedWrong);}
else{
 // Stale/missing section commands must not redirect to section zero.
 await talent.evaluate(()=>{scrollY=Math.min(400,getMaxScroll());renderScroll();});
 const initial=await talent.evaluate(()=>scrollY);
 for(const index of [undefined,null,'','   ',-1,.5,'missing',999]){
  await control.evaluate(index=>sendCommand({type:'section',index}),index);await settle();assert.equal(await talent.evaluate(()=>scrollY),initial);
 }
 await record('invalid-section-commands',{unchanged:initial});
 await control.evaluate(()=>{els.sectionSelect.value='';els.markSelect.value='';});
 const traceCount=traces.filter(t=>t.method==='sendCommand').length;
 await control.evaluate(()=>{jumpToSelectedSectionInControl();jumpToSelectedSectionInPrompter();jumpToSelectedMarkInControl();jumpToSelectedMarkInPrompter();});await settle();
 assert.equal(traces.filter(t=>t.method==='sendCommand').length,traceCount);
 await record('empty-selection-no-command',{});
 for(const text of ['', 'Texto sin capítulos\nSegunda línea', '# \n##\n#### No sección']){
  await fixture(text);
  for(const id of ['jumpSectionControl','jumpSectionPrompter','jumpMarkControl','jumpMarkPrompter'])assert(await control.locator('#'+id).isDisabled());
  assert.equal((await snapshot()).talent.sections.length,0);
 }
 await record('no-destinations-disabled',{});
 // Heading whose only visible markup is a cue still has a distinct target.
 await fixture('# INICIO\n\n'+filler+'\n\n## [CAM: 3]\n### FINAL\n\n'+filler);
 await control.locator('#sectionSelect').selectOption('1');await control.locator('#jumpSectionPrompter').click();await settle();
 assert.equal(await talent.locator('[data-section-index="1"]').textContent(),'');
 assert.equal(await talent.locator('#cueOverlay').textContent(),'CAM 3');
 await record('cue-only-heading-retains-destination',{});
}
// Cross-candidate sequence: same section source, native editor focus, global arrows and preview.
// Optional so the inherited seven-fixture section suite remains independently reproducible.
if(process.argv.includes('--integration')){
 assert(!baseline, 'integration requires the combined candidate');
 const countCommands=()=>traces.filter(t=>t.method==='sendCommand').length;
 await control.evaluate(()=>window.addEventListener('keydown',e=>window.integrationKey={key:e.key,prevented:e.defaultPrevented,target:e.target.id}));
 for(const width of [1440,1180]){
  await control.setViewportSize({width,height:width===1440?900:820});
  for(const name of ['mixed','CRLF-session','consecutive-and-cues']){
   const item=fixtures.find(f=>f.name===name);
   if(item.mode==='state'){await control.evaluate(text=>updateState({text,followCursor:false,currentWordHighlight:false}),item.text);await settle();}
   else await fixture(item.text);
   const original=await control.evaluate(()=>state.text);
   for(const readingHighlight of [false,true]){
    await control.evaluate(flag=>updateState({currentWordHighlight:flag,speed:2.2}),readingHighlight);await settle();
    await control.locator('#sectionSelect').selectOption('1');
    await control.locator('#jumpSectionPrompter').click();await settle();
    const atSection=await talent.evaluate(()=>scrollY);
    assert(atSection>0);
    await control.locator('#jumpSectionControl').click();await settle();
    assert.equal(await control.evaluate(()=>document.activeElement.id),'scriptText');
    const initialCaret=await control.locator('#scriptText').evaluate(e=>e.selectionStart);
    const n=countCommands();await control.keyboard.press('Shift+ArrowRight');await settle();
    const selection=await control.locator('#scriptText').evaluate(e=>({start:e.selectionStart,end:e.selectionEnd}));
    const keyEvent=await control.evaluate(()=>integrationKey);
    assert.deepEqual(keyEvent,{key:'ArrowRight',prevented:false,target:'scriptText'});
    if(!readingHighlight){assert.equal(selection.start,initialCaret);assert.equal(selection.end,initialCaret+1);}
    assert.equal(countCommands(),n);assert.equal(await control.evaluate(()=>state.speed),2.2);
    assert.equal(await talent.evaluate(()=>scrollY),atSection);
    // Native SELECT arrows are not intercepted; exact popup behavior is platform-owned.
    await control.locator('#sectionSelect').focus();await control.keyboard.press('ArrowDown');await settle();
    assert.deepEqual(await control.evaluate(()=>integrationKey),{key:'ArrowDown',prevented:false,target:'sectionSelect'});
    await control.keyboard.press('Escape');
    assert.equal(countCommands(),n);assert.equal(await control.evaluate(()=>state.speed),2.2);
    // Return to the same section after native editing, then global arrows act on Talento.
    await control.locator('#sectionSelect').selectOption('1');await control.locator('#jumpSectionPrompter').click();await settle();
    await control.evaluate(()=>document.activeElement.blur());
    let offset=await talent.evaluate(()=>scrollY);
    await control.keyboard.press('ArrowDown');await settle();let afterForward=await talent.evaluate(()=>scrollY);assert(afterForward>offset);
    await control.evaluate(()=>document.activeElement.blur());await control.keyboard.press('ArrowUp');await settle();let afterBackward=await talent.evaluate(()=>scrollY);assert(afterBackward<afterForward);
    assert.equal(await control.evaluate(()=>state.speed),2.2);
    const atSpeed=countCommands();await control.evaluate(()=>document.activeElement.blur());await control.keyboard.press('ArrowRight');await settle();await control.evaluate(()=>document.activeElement.blur());await control.keyboard.press('Shift+ArrowLeft');await settle();
    assert(Math.abs(await control.evaluate(()=>state.speed)-1.8)<1e-8);assert.equal(countCommands(),atSpeed);
    assert.equal(await control.evaluate(()=>state.text),original);
    // Reading-follow is intentionally read-only; return to rehearsal editing before mutation.
    assert.equal(await control.locator('#scriptText').evaluate(e=>e.readOnly),readingHighlight);
    await control.evaluate(()=>updateState({currentWordHighlight:false}));await settle();
    // A real edit after section focus must refresh the shared map on both sides.
    await control.locator('#scriptText').fill(await control.locator('#scriptText').inputValue()+'\n\n### INTEGRACION\nFin.');await settle();
    assert.equal(await control.locator('#sectionSelect option').last().textContent(),'INTEGRACION');
    assert.equal(await talent.locator('[data-section-index]').last().textContent(),'INTEGRACION');
    await record(`integration-${width}-${name}-reading-${readingHighlight}`,{atSection,initialCaret,selection,keyEvent,afterForward,afterBackward,speed:await control.evaluate(()=>state.speed)});
    // Restore exact source (including CRLF/BOM) before next reading mode.
    await control.evaluate(text=>updateState({text,currentWordHighlight:false}),original);await settle();
   }
   if(name==='mixed'){
    await control.locator('#sectionSelect').selectOption('2');await control.locator('#jumpSectionPrompter').click();await settle();
    previewFrame='data:image/png;base64,'+(await talent.screenshot({path:path.join(out,`integration-talent-${width}.png`)})).toString('base64');
    await control.evaluate(()=>restartPrompterPreview());await control.waitForFunction(()=>!document.querySelector('#talentPreviewImage').hidden);
    await control.screenshot({path:path.join(out,`integration-control-${width}.png`)});
    const preview=await control.locator('.talent-preview-viewport').boundingBox();assert.equal(preview.width,width===1440?360:324);
    await record(`integration-preview-${width}`,{preview,kind:'Frozen actual Chromium Talento frame; simulated IPC, not native capture'});
   }
   // Writing-follow keeps section/mark jumps disabled; native arrows are not global transport.
   await control.evaluate(()=>updateState({followCursor:true,currentWordHighlight:false,speed:2.2}));await settle();
   for(const id of ['jumpSectionControl','jumpSectionPrompter','jumpMarkControl','jumpMarkPrompter'])assert(await control.locator('#'+id).isDisabled());
   await control.locator('#scriptText').focus();const n=countCommands();await control.keyboard.press('ArrowRight');await settle();
   assert.equal(countCommands(),n);assert.equal(await control.evaluate(()=>state.speed),2.2);
   await record(`integration-writing-follow-${width}-${name}`,{});
   await control.evaluate(()=>updateState({followCursor:false}));await settle();
  }
 }
}

assert.deepEqual(errors,[]);
fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({runtime:{browser:browser.version(),platform:process.platform,arch:process.arch,node:process.version},baseline,checks,results,errors},null,2));
}finally{fs.writeFileSync(path.join(out,'bridge-trace.json'),JSON.stringify(traces,null,2));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
