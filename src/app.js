import {CodeXml,ChartNoAxesColumn,BookOpen,CircleHelp,Sun,Moon,Blocks,ChevronDown,Settings2,Copy,Maximize2,Minimize2,Play,StepForward,RotateCcw,Box,LayoutGrid,Binary,Activity,Fuel,Info,BookOpenText,Dot,X,Check,ChevronLeft,ChevronRight,Pause,LockKeyhole,Link2,SlidersHorizontal,LoaderCircle,TriangleAlert,PencilLine,Database,GraduationCap,Cpu,FileCode2,BookMarked,ClipboardCheck} from 'lucide'
import {art} from './art.js'
import {pick} from './cards.js'
const icons={CodeXml,ChartNoAxesColumn,BookOpen,CircleHelp,Sun,Moon,Blocks,ChevronDown,Settings2,Copy,Maximize2,Minimize2,Play,StepForward,RotateCcw,Box,LayoutGrid,Binary,Activity,Fuel,Info,BookOpenText,Dot,X,Check,ChevronLeft,ChevronRight,Pause,LockKeyhole,Link2,SlidersHorizontal,LoaderCircle,TriangleAlert,PencilLine,Database,GraduationCap,Cpu,FileCode2,BookMarked,ClipboardCheck}
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+icons[name].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const rich=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>')
const fmt=n=>Number(n).toLocaleString('en-US')
const hex=(n,width=2)=>'0x'+BigInt(n).toString(16).padStart(width,'0')
const title=s=>s[0].toUpperCase()+s.slice(1)
const code=$('#code'),modal=$('#modal')
const locations=['storage','memory','calldata','stack']
const info={
 storage:{subtitle:'Persistent',what:'Contract state lives in 32-byte slots. A successful state change survives the call. A local storage reference points to existing state, so a write through it updates the contract.',desc:'A fixed uint256[3] array beginning at slot 0 occupies slots 0, 1 and 2. For a dynamic uint256[] at slot p, the length sits at p and the data starts at keccak256(abi.encode(p)).',try:'storage',action:'Try a storage reference'},
 memory:{subtitle:'Temporary',what:'Memory is a writable, byte-addressed workspace for one EVM call frame. Moving an array here from storage or calldata creates an independent copy. Assigning one memory array to another name shares the same data.',desc:'Solidity initially sets the free memory pointer at 0x40 to 0x80. A fixed uint256[3] uses three 32-byte words. A dynamic array also stores its length before the elements.',try:'memory',action:'Try a memory reference'},
 calldata:{subtitle:'Read-only',what:'Calldata contains the bytes supplied to an external call. A calldata array can be read in place. If a function only needs the first element, it can skip allocating and decoding the entire array in memory.',desc:'Declaring a reference parameter as memory makes a writable copy at entry. Prefer calldata for a read-only external array, bytes or string where possible. The bytes still cost gas to supply in a transaction, and some later operations require a copy.',try:'calldata',action:'Try a read-only input'},
 stack:{subtitle:'Last in, first out',what:'The EVM computes with a stack of up to 1,024 words. Each word holds 256 bits. ADD consumes two operands and pushes their sum. Solidity locals can also live here alongside offsets, return destinations and intermediate results.',desc:'The compiler manages the stack for you. Solidity has no stack keyword. A uint256 assignment copies the value. Changing the new variable leaves the original alone. Compiler settings affect the exact stack layout.',try:'stack',action:'Try stack arithmetic'}
}
let examples=[],comparison,example,trace,step=0,mode='visual',args=[],inputs=[],playing=false,paused=false,busy=false,loading=false,dirty=false,problem='',inputPrompt=false,clock,worker,deadline,request=0,notice
let currentPage='',optimize=false,size=8
const drafts=new Map()
const state=()=>trace.steps[step]
function toast(s){clearTimeout(notice);$('#toast').textContent=s;$('#toast').classList.add('show');notice=setTimeout(()=>$('#toast').classList.remove('show'),2400)}
function dialog(name,html){
  pause()
  $('#dialog-title').textContent=name
  $('#contents').innerHTML=html
  if(!modal.open)modal.showModal()
  $('#contents').scrollTop=0
}
function unfocus(){
  if($('.editor').classList.contains('big'))toggleEditor()
}
function toggleEditor(){
  const on=$('.editor').classList.toggle('big')
  $('#expand').innerHTML=icon(on?'Minimize2':'Maximize2')
  $('#expand').title=on?'Restore split view':'Expand editor'
  $('#expand').setAttribute('aria-label',$('#expand').title)
  sync()
}
function sync(){
  $('#highlight').style.transform='translate('+(-code.scrollLeft)+'px,'+(-code.scrollTop)+'px)'
  $('#lines').style.transform='translateY('+(-code.scrollTop)+'px)'
  const bar=$('#linebar'),l=Number(bar.dataset.line||1)
  bar.style.transform='translateY(calc('+ (l-1)+' * var(--lh) - '+code.scrollTop+'px))'
}
function tokenize(source){
 const tokens=/(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(pragma|solidity|event|emit|override|virtual|contract|modifier|constant|immutable|library|if|else|abstract|as|import|constructor|function|return|external|public|private|internal|view|pure|payable|returns|struct|enum|unchecked|for|while|new|delete|revert|require|assembly|let|error|mapping|break|continue|is|interface)\b|\b(u?int\d*|bool|bytes\d*|address|string|memory|storage|calldata)\b|\b(0x[\da-fA-F]+|\d[0-9_]*(?:\.[\d_]+)*|true|false)\b|\b([a-zA-Z_$][\w$]*)(?=\s*\()|\b([A-Z][\w$]*)\b/g
 let cursor=0,html=''
 for(const m of source.matchAll(tokens)){
   const cls=['comment','lit','kw','ty','num','fn','ty'][m.slice(1).findIndex(v=>v!==undefined)]
   html+=esc(source.slice(cursor,m.index))+'<span class="'+cls+'">'+esc(m[0])+'</span>'
   cursor=m.index+m[0].length
 }
 return html+esc(source.slice(cursor))
}
function paintCode(){
 $('#highlight').innerHTML=tokenize(code.value)+'\n'
 $('#lines').innerHTML=code.value.split('\n').map((_,i)=>'<span>'+(i+1)+'</span>').join('')
 sync()
}
function markLine(line,hasError=false){
 const bar=$('#linebar')
 bar.hidden=!line
 bar.dataset.line=line||1
 bar.classList.toggle('err',hasError)
 $$('#lines .hot').forEach(el=>el.classList.remove('hot'))
 if(line){
   $('#lines').children[line-1]?.classList.add('hot')
   const css=getComputedStyle(code),lh=parseFloat(css.lineHeight),pad=parseFloat(css.paddingTop)
   const y=(line-1)*lh+pad
   if(y<code.scrollTop||y+lh>code.scrollTop+code.clientHeight)code.scrollTop=Math.max(0,y-3*lh)
 }
 sync()
}
function showArgs(){
 const inline=inputs.length===1&&!inputs[0].type.includes('[')&&inputs[0].type!=='tuple'&&inputs[0].name.length<=9
 $('#args').innerHTML=inline?`<label title="${esc(inputs[0].type)}">${esc(inputs[0].name)}<input id="argument" aria-label="${esc(inputs[0].name+' ('+inputs[0].type+')')}" spellcheck="false" autocomplete="off" value="${esc(args[0]||'')}"></label>`:inputs.length?`<button class="outline" id="open-inputs">${icon('SlidersHorizontal')}Inputs</button>`:''
 if(inline){
   $('#argument').oninput=e=>{args[0]=e.target.value;edit()}
   $('#argument').onkeydown=e=>{if(e.key==='Enter')runCode()}
 }else if(inputs.length)$('#open-inputs').onclick=editArgs
}
function editArgs(){
 dialog('Function inputs',`<form id="values"><p>Use decimal integers or JSON arrays. Quote integers longer than 15 digits inside arrays.</p>${inputs.map(({name,type},i)=>`<label class="field">${esc(name)} <code>${esc(type)}</code><input aria-label="${esc(name)}" data-arg="${i}" autocomplete="off" spellcheck="false" value="${esc(args[i]||'')}" placeholder="${type.includes('[')?'[10, 20, 30]':'99'}"></label>`).join('')}<div class="modal-actions"><button class="outline" type="button" id="cancel-inputs">Cancel</button><button class="primary" type="submit">${icon('Play')}Run code</button></div></form>`)
 $('#cancel-inputs').onclick=()=>modal.close()
 $('#values').onsubmit=e=>{e.preventDefault();args=$$('[data-arg]').map(el=>el.value);modal.close();showArgs();edit();runCode()}
}
function menu(open){
 $('#examples').hidden=!open
 $('#choose').setAttribute('aria-expanded',String(open))
 if(open)$('#examples .selected')?.focus({preventScroll:true})
}
function choose(id,reset=false){
 menu(false);pause();cancelRun()
 if(example&&!reset)drafts.set(example.id,{source:code.value,trace,inputs,args:[...args],step,dirty,problem})
 if(reset)drafts.delete(id)
 example=examples.find(e=>e.id===id)
 const saved=drafts.get(id)
 trace=saved?.trace||example.trace
 step=saved?.step??(reset?0:example.focus)
 args=saved?.args||[...example.args]
 inputs=saved?.inputs||trace.inputs
 dirty=saved?.dirty||false
 problem=saved?.problem||''
 inputPrompt=false
 code.value=saved?.source||example.code
 code.scrollTop=code.scrollLeft=0
 $('#example-name').textContent=example.title
 $('#examples').innerHTML=examples.map(e=>`<button data-id="${e.id}" class="${e.id===id?'selected':''}"><span>${e.title}<small>${e.hint}</small></span>${e.id===id?icon('Check'):''}</button>`).join('')
 showArgs();paintCode();render()
}
function edit(){
 pause();cancelRun();problem='';dirty=true;inputPrompt=false
 render()
}
function cancelRun(){
 clearTimeout(deadline);request++
 if(busy){worker?.terminate();worker=null}
 busy=false
}
function pause(resume=false){clearTimeout(clock);paused=resume;playing=false;if(trace)buttons()}
function jump(index){
 pause()
 if(dirty||busy||problem)return
 step=Math.max(0,Math.min(trace.steps.length-1,index));render()
}
function play(resume=false){
 playing=true;paused=false
 const advance=()=>{
   if(!playing)return
   if(step<trace.steps.length-1)step++
   if(step>=trace.steps.length-1)playing=false
   render()
   if(playing)clock=setTimeout(advance,Math.max(370,Math.min(950,3800/trace.steps.length)))
 }
 if(!resume)step=0;render();clock=setTimeout(advance,resume?120:650)
}
function fail(message){
 clearTimeout(deadline);busy=false;problem=message;dirty=true;render()
 if($('.editor').classList.contains('big'))dialog('Execution error','<pre class="errbox">'+esc(message)+'</pre>')
 else if(innerWidth<900)$('#exp').scrollIntoView({block:'nearest'})
}
function runCode(manual=false){
 if(playing&&!manual){pause(true);return}
 if(paused&&!manual&&!dirty){play(true);return}
 if(busy)return
 if(!dirty&&!problem&&manual){jump(step===trace.steps.length-1?0:step+1);return}
 problem='';busy=true;loading=false;inputPrompt=false;render()
 const id=++request
 const done=data=>{
   if(id!==request)return
   clearTimeout(deadline);busy=false
   if(data.error){fail(data.error);return}
   if(data.inputs){
     const prev=inputs
     args=data.inputs.map(v=>{
       const i=prev.findIndex(o=>o.type===v.type&&o.name===v.name)
       return i<0?'':args[i]
     })
     inputs=data.inputs;inputPrompt=true;dirty=true;showArgs();render();editArgs();return
   }
   trace=data.trace
   if(!trace.inputs.length)args=[]
   inputs=trace.inputs;dirty=false;problem='';step=0;showArgs();unfocus()
   if(innerWidth<900)$('#graph').parentElement.scrollIntoView({block:'nearest',behavior:'smooth'})
   if(manual)render();else play()
 }
 // The first run downloads the compiler, so a slow connection gets longer than the code does.
 const limit=()=>{
   clearTimeout(deadline)
   deadline=setTimeout(()=>{
     worker?.terminate();worker=null
     done({error:loading?'The compiler download took too long. Check your connection and run again.':'Compilation timed out. Try a shorter function or fewer iterations.'})
   },loading?180000:30000)
 }
 try{
   if(!worker)worker=new Worker('./worker.js')
   worker.onmessage=({data})=>{
     if(data.id!==id||id!==request)return
     if(!data.phase){done(data);return}
     loading=data.phase==='loading';limit();render()
   }
   worker.onerror=()=>{worker?.terminate();worker=null;done({error:'The in-browser compiler could not start. Reload the page to try again.'})}
   worker.postMessage({id,source:code.value,args,signature:JSON.stringify(inputs)})
   limit()
 }catch(error){done({error:error.message})}
}
function buttons(){
 $('#run').disabled=busy
 $('#run').innerHTML=busy?icon('LoaderCircle')+'Running':playing?icon('Pause')+'Pause':paused?icon('Play')+'Resume':icon('Play')+'Run code'
 $('#step').disabled=busy
 $('#step').title=dirty?'Compile and start stepping':step===trace.steps.length-1?'Start from the first step':'Next step'
}
function locData(type,s){
 const {field,changed,start,others}=pick(s,trace.steps[step-1],type)
 if(!field||!field.values.length&&!others.length){
   const empty={storage:'No state variables',memory:'No local arrays',calldata:'No arguments',stack:'Stack empty'}
   return '<span class="loc-empty">'+(field?esc(field.name)+' · '+(field.empty||'Empty array'):empty[type])+'</span>'
 }
 const array=field.type?.includes('[')
 const shown=field.values.slice(start,start+3)
 const extra=others.slice(0,2),hidden=others.length-extra.length
 const brief=v=>v.values.length?v.values.slice(0,4).join(', ')+(v.values.length>4?', …':''):v.empty||'empty'
 const slot=type==='storage'&&field.slot!==undefined?'slot '+field.slot:type==='memory'&&field.offset?hex(field.offset):type==='stack'?'Depth '+s.depth:field.type||''
 const head=field.alias?icon('Link2'):type==='calldata'?icon('LockKeyhole'):''
 return `<span class="loc-data"><span class="loc-caption"><span title="${esc(field.name)}">${esc(field.name)}</span>${head||'<small>'+esc(slot)+'</small>'}</span>
 <span class="cell-row">${shown.length?shown.map((value,at)=>{
 const i=start+at
 const label=field.labels?.[i]??(array||field.values.length>1?'['+i+']':field.type||slot)
 const pointer=type==='stack'&&(label==='offset'||s.vars.memory.some(v=>v.offset===value&&v.name.split(' = ').includes(label)))
 const display=pointer?hex(value):value
 return `<span class="cell${changed.has(i)?' changed':''}"><strong title="${esc(value)}">${esc(display)}</strong><small>${esc(label)}${at===2&&field.values.length>start+3?' …':''}</small></span>`
 }).join(''):'<span class="loc-empty">'+(field.empty||'Empty array')+'</span>'}</span>${extra.length?`<span class="loc-more">${extra.map(v=>`<span title="${esc(v.name+': '+v.values.join(', '))}"><b>${esc(v.name)}</b> ${esc(brief(v))}</span>`).join('')}${hidden?`<small>${hidden} more on inspection</small>`:''}</span>`:''}</span>`
}
function named(type,s){
 const fields=type==='stack'?[]:s.vars[type]
 return fields.length?`<div class="word-table">${fields.map(v=>`<div><span>${esc(v.name)}</span><span>${esc(v.values.length?v.values.map((x,i)=>v.labels?.[i]?v.labels[i]+': '+x:x).join(', '):v.empty||'empty')}</span></div>`).join('')}</div>`:''
}
function diagram(s){
 const flow={'storage-memory':'','memory-storage':'reverse','calldata-memory':'diag','calldata-storage':'up'}
 const path=s.flow?`<div class="flow ${flow[s.flow]}" aria-hidden="true"><span>copy</span></div>`:''
 return `<div class="map">${locations.map(key=>`<button class="location ${key}" data-location="${key}" title="Inspect ${key}"><span class="loc-head">${art(key)}<span><b>${title(key)}</b><small>${info[key].subtitle}</small></span></span>${locData(key,s)}</button>`).join('')}${path}</div>`
}
function words(type,s){
 if(type==='storage')return Object.entries(s.storage).map(([k,v])=>['Slot '+k,v])
 if(type==='stack')return s.stack.slice().reverse().map((v,i)=>[i?'Top − '+i:'Top',v])
 if(type==='memory')return s.mem.map((v,i)=>[hex(i*32),v])
 const out=[['Selector',trace.call.slice(0,10)]]
 for(let i=10;i<trace.call.length;i+=64)out.push([hex((i-2)/2),BigInt('0x'+trace.call.slice(i,i+64)).toString()])
 return out
}
function table(type,s,full){
 const rows=words(type,s)
 return rows.length?`<div class="word-table">${rows.map(([name,val])=>`<div><span>${esc(name)}</span><span>${esc(val)}${full&&name!=='Selector'?'<small>'+hex(val,64)+'</small>':''}</span></div>`).join('')}</div>`:'<p>No words in this snapshot.</p>'
}
function raw(s){
 return `<div class="raw-view"><div class="raw-inner"><p>PC ${s.pc} · ${s.op} · ${s.memSize} bytes of memory · ${s.depth} stack words</p>${locations.map(key=>`<section class="${key}"><button data-location="${key}">${title(key)}${icon('Maximize2')}</button>${table(key,s,false)}</section>`).join('')}<p>Snapshots show up to 64 memory words, the top 32 stack words and selected storage slots.</p></div></div>`
}
function inspect(key){
 const s=state(),data=info[key]
 const help={storage:'Variables by name, then selected slots as unsigned words. Packed fields share one slot.',memory:'Offsets are in bytes. The free memory pointer lives at 0x40. Memory includes scratch space and ABI encoding.',calldata:'Offsets include the four-byte function selector. The rest of the input uses the contract ABI.',stack:'Top first, including compiler temporaries. Each row holds a 256-bit word.'}
 dialog(title(key),`<div class="inspect ${key}"><div class="definition">${art(key)}<p>${data.what}</p></div><h3>Step ${step+1} of ${trace.steps.length}</h3>${named(key,s)}<p>${help[key]}</p>${table(key,s,true)}<p class="fine">Showing up to 64 memory words, 32 stack words or selected storage slots.</p><div class="modal-actions"><button data-try="${data.try}" class="outline">${data.action}</button></div></div>`)
}
function render(){
 buttons()
 const s=state(),count=trace.steps.length,blocked=dirty||busy||!!problem
 const el=$('#graph')
 const errLine=problem.match(/Playground\.sol:(\d+):/)
 markLine(blocked?(errLine?Number(errLine[1]):0):s.line,!!errLine)
 for(const b of $$('[data-mode]'))b.setAttribute('aria-pressed',String(mode===b.dataset.mode))
 if(blocked){
   const status=loading&&busy?'Downloading the compiler…':busy?'Compiling and running locally…':problem?'Check your code or inputs':inputPrompt?'Enter function inputs':'Code or inputs changed'
   const note=loading&&busy?'About 7 MB, on the first run only. The seven examples work without it.':busy?'The compiler and EVM are running in your browser.':problem?'See the execution trace for details.':'Run or step through the updated example to see its state.'
   const html=`<div class="idle">${icon(busy?'LoaderCircle':problem?'TriangleAlert':'PencilLine')}<h3>${status}</h3><p>${note}</p></div>`
   if(el.innerHTML!==html)el.innerHTML=html
   $('#progress').textContent=busy?'Running…':problem?'Error':'Awaiting run'
   $('#gas-val').textContent='—'
   $('#exp').innerHTML=problem?'<pre>'+esc(problem)+'</pre>':busy?'Measuring execution gas on a fresh local contract.':'Run your changes with the button above or press Ctrl / ⌘ + Enter.'
   return
 }
 el.innerHTML=mode==='visual'?diagram(s):raw(s)
 const first=Math.max(0,Math.min(step-4,count-9))
 $('#progress').innerHTML=`<button class="icon" aria-label="Previous step" data-index="${step-1}" ${!step?'disabled':''}>${icon('ChevronLeft')}</button><span>Step ${step+1} of ${count}</span><div class="meter">${trace.steps.slice(first,first+9).map((t,i)=>`<button class="${first+i<=step?'done':''}" data-index="${first+i}" aria-label="Step ${first+i+1} · ${esc(t.title)}" title="${esc(t.title)}" ${first+i===step?'aria-current="step"':''}></button>`).join('')}</div><button class="icon" aria-label="Next step" data-index="${step+1}" ${step===count-1?'disabled':''}>${icon('ChevronRight')}</button>`
 $('#gas-val').textContent=fmt(s.gas)
 const next=step!==count-1?'':example.id==='copy'?'<button class="follow" data-try="storage">Try a storage reference</button>':example.id==='storage'?'<button class="follow" data-try="copy">Try a memory copy</button>':['calldata','decode'].includes(example.id)?'<button class="follow" id="see-gas">Compare gas costs</button>':''
 $('#exp').innerHTML=`<span class="line-tag">Line ${s.line}</span><p>${step===count-1?'<strong class="result">'+esc(s.title)+'</strong> ':''}${rich(s.note)}</p>${next}`
}
const compilerDetails=`<div class="settings-list"><p><span>Solidity compiler</span><code>0.8.30+commit.73712a01</code></p><p><span>EVM target</span><b>Cancun</b></p><p><span>Optimizer</span><b>Off</b></p><p><span>viaIR</span><b>False</b></p><p><span>Local execution</span><b>EthereumJS EVM 10.0.0</b></p></div>`
const measurement=`<p>Gas used is measured from the start of the function call, including the contract dispatcher, argument decoding and any executed instructions. The final step includes return encoding.</p><p>Each run deploys a fresh contract locally, clears the storage access list and calls one function. The measurement excludes deployment, the transaction base fee, input byte charges and gas refunds.</p><p>The built-in snapshots were recorded with the same engine. Run code to compile your version in a worker on this device. No wallet, RPC or onchain transaction is involved.</p>`
function showGuide(){
 dialog('Quick guide',`<div class="guide-list"><h3>Predict the return value</h3><p>Start with <b>Storage to memory</b>. The array starts at <code>[10, 20, 30]</code>. The example writes <code>99</code> to the first element of a copy. What will <code>numbers[0]</code> return?</p>
 <h3>Follow the highlighted line</h3><p>Choose <b>Step</b> to move one statement at a time or <b>Run code</b> to play the whole trace. Jump back using the trace controls. The reset icon restores the original example.</p>
 <h3>Experiment with the input</h3><p>Edit the value beside the controls, or choose <b>Inputs</b> for arrays. Try <b>Storage reference</b> with the same number. Two names now point to the same slots. Look for the link icon.</p>
 <h3>Inspect a location</h3><p>Select any area to see its words in decimal and hex. Visual mode shows the variable that changed and the top stack words. Raw mode shows more of the actual EVM frame.</p>
 <h3>Write your own example</h3><p>Use one self-contained contract without constructor arguments. The playground calls <code>run</code> or the first public or external function. Press <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd> to compile.</p>
 <p>Short, straight-line examples get the clearest labels. Labels are inferred from source and stack positions. Loops and branches are grouped by top-level statement. Visual mode decodes values by type. Raw mode displays words as unsigned integers at up to 50 source checkpoints. On the final step, RETURN takes an offset and size from the stack. The memory words you see are from just before the call ends. Each deployment and call has a 3 million gas limit.</p></div><div class="modal-actions"><button class="primary" data-try="copy">Open storage to memory</button></div>`)
}
function gasPage(){
 const pair=comparison.results[optimize+'-'+size]
 const difference=pair.memory-pair.calldata
 const options=[1,3,8,32,64]
 $('#gas').innerHTML=`
  <div class="intro"><div><h1>Gas comparison</h1><p>Compare two ways to read the first element of the same external array.</p></div></div>
  <div class="panel experiment">
   <div class="experiment-head"><h2>${icon('ChartNoAxesColumn')}Read one element</h2><span class="tag">${icon('ClipboardCheck')}Measured execution gas</span></div>
   <div class="knobs"><div><span>Array length</span><div class="switch" role="group" aria-label="Array length">${options.map(n=>`<button data-size="${n}" aria-pressed="${size===n}">${n}</button>`).join('')}</div></div>
    <div><span>Optimizer</span><div class="switch" role="group" aria-label="Optimizer"><button data-opt="off" aria-pressed="${!optimize}">Off</button><button data-opt="on" aria-pressed="${optimize}">On · 200 runs</button></div></div>
    <p class="mono">solc 0.8.30 · Cancun · viaIR off</p>
   </div>
   <div class="benchmark">${['memory','calldata'].map(k=>`<section class="${k}"><div class="bench-title">${art(k)}<h3>${title(k)}</h3><strong>${fmt(pair[k])} <small>gas</small></strong></div><div class="bar"><span style="width:${100*pair[k]/pair.memory}%"></span></div>
   <pre>${tokenize(comparison.sources[k].split('\n').slice(4,-1).map(line=>line.slice(4)).join('\n'))}</pre></section>`).join('')}</div>
   <div class="finding"><h3>Calldata saves ${fmt(difference)} gas for ${size===1?'one element':size+' elements'}<span>${(100*difference/pair.memory).toFixed(1)}% less</span></h3><p>Both functions return <code>1</code>. The memory version decodes the full array up front. The calldata version reads <code>values[0]</code> directly. Increase the array length and watch how the cost of copying grows.</p></div>
   <details><summary>Measurement method and compiler settings</summary>
   <p>These are recorded local EVM measurements. Two separate contracts use the identical signature <code>first(uint256[])</code> and the same ABI bytes for each pair. Inputs are the integers 1 through the selected length. The selected call contains ${(pair.data.length-2)/2} bytes, including its selector.</p>
   <p>Solidity 0.8.30+commit.73712a01, Cancun, viaIR false. Optimization is ${optimize?'enabled with 200 runs':'disabled'}. Each measurement uses EthereumJS EVM 10.0.0 with a fresh deployment and a separate function call.</p>
   <p>The total includes dispatch, ABI decoding and return encoding. It excludes deployment, transaction base cost, transaction data charges and refunds. Both declarations still require transaction input bytes. A different function, compiler or EVM target can change the savings.</p>
   </details>
  </div>
  <section class="panel costs"><div class="experiment-head"><h2>${icon('Fuel')}Representative opcode costs</h2><span class="tag amber">Illustrative estimates</span></div>
   <p>These examples use the Cancun gas schedule. They isolate individual operations and exclude surrounding Solidity instructions.</p>
   <div class="table-wrap"><table><thead><tr><th>Location</th><th>Operation</th><th>Gas</th><th>Assumption</th></tr></thead><tbody>
   ${[['storage','SLOAD','2,100 / 100','First cold read / subsequent warm read of a slot.'],['storage','SSTORE','22,100','Cold, clean slot changing from zero to nonzero.'],['memory','MLOAD or MSTORE','3','One word within already expanded memory.'],['calldata','CALLDATALOAD','3','Load one word from the input.'],['stack','ADD','3','One EVM addition, excluding overflow checks.']].map(([k,op,g,d])=>`<tr class="${k}"><td>${title(k)}</td><td>${op}</td><td>${g}</td><td>${d}</td></tr>`).join('')}</tbody></table></div>
   <p class="fine">Actual costs depend on access history, memory expansion, the original storage value and the instructions the compiler emits. <a href="https://ethereum.org/en/developers/docs/evm/opcodes/" target="_blank" rel="noopener">Opcode reference</a> · <a href="https://eips.ethereum.org/EIPS/eip-2929" target="_blank" rel="noopener">EIP-2929</a></p>
  </section>`
}
function referencePage(){
 $('#reference').innerHTML=`
 <div class="intro"><div><h1>Data location reference</h1><p>Three Solidity location keywords and the EVM stack that makes the code run.</p></div></div>
 <div class="references">${locations.map(k=>`<section class="panel ref ${k}"><div class="loc-head">${art(k)}<span><b>${title(k)}</b><small>${info[k].subtitle}</small></span></div><p>${info[k].what}</p><p>${info[k].desc}</p><button class="outline" data-try="${info[k].try}">${icon('CodeXml')}${info[k].action}</button></section>`).join('')}</div>
 <section class="panel costs"><h2>${icon('BookMarked')}Copy or reference?</h2><p>For these arrays, follow the destination of the assignment. A local storage alias and a state variable behave differently.</p>
 <div class="table-wrap"><table><thead><tr><th>Assignment</th><th>Behavior</th><th>What changes?</th></tr></thead><tbody>
 <tr><td>Storage to memory</td><td>Copy</td><td>The new memory array can change independently.</td></tr>
 <tr><td>Storage to local storage</td><td>Reference</td><td>Both names point at the same slots.</td></tr>
 <tr><td>Memory to memory</td><td>Reference</td><td>Both names share the memory array.</td></tr>
 <tr><td>Calldata to memory</td><td>Copy</td><td>The new array is writable. The input stays read-only.</td></tr>
 <tr><td>Array to state variable</td><td>Copy</td><td>The destination state receives its own elements.</td></tr>
 <tr><td>Integer to integer</td><td>Value copy</td><td>The two variables hold independent values.</td></tr></tbody></table></div>
 <p class="fine">Read the Solidity 0.8.30 documentation on <a href="https://docs.soliditylang.org/en/v0.8.30/types.html#data-location-and-assignment-behavior" target="_blank" rel="noopener">assignment behavior</a>, <a href="https://docs.soliditylang.org/en/v0.8.30/internals/layout_in_memory.html" target="_blank" rel="noopener">memory layout</a> and <a href="https://docs.soliditylang.org/en/v0.8.30/internals/layout_in_storage.html" target="_blank" rel="noopener">storage layout</a>.</p></section>`
}
function route(){
 const page=['#gas','#reference'].includes(location.hash)?location.hash.slice(1):'playground'
 if(page!==currentPage){pause();unfocus();menu(false)}
 currentPage=page
 $$('nav a').forEach(a=>{
   const selected=a.dataset.page===page
   a.classList.toggle('active',selected)
   if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
   $('#'+a.dataset.page).hidden=!selected
 })
 if(page==='gas')gasPage()
 if(page==='reference')referencePage()
 if(page==='playground')render()
 document.title=(page==='playground'?'Solidity Memory Playground':page==='gas'?'Gas comparison':'Data location reference')+' · Solidity Lab'
 window.scrollTo(0,0)
}
function themeIcon(){
 const bright=document.documentElement.dataset.theme==='light'
 $('#theme').innerHTML=icon(bright?'Moon':'Sun')
 $('#theme').title=bright?'Use dark theme':'Use light theme'
 $('#theme').setAttribute('aria-label',$('#theme').title)
}
async function copyCode(){
 try{await navigator.clipboard.writeText(code.value)}catch{
   code.focus();code.select()
   if(!document.execCommand('copy')){toast('Code selected. Press Ctrl / ⌘ + C to copy.');return}
 }
 $('#copy').innerHTML=icon('Check');toast('Code copied')
 setTimeout(()=>$('#copy').innerHTML=icon('Copy'),1500)
}
function bind(){
 $('#theme').onclick=()=>{
   const theme=document.documentElement.dataset.theme==='light'?'dark':'light'
   document.documentElement.dataset.theme=theme
   try{localStorage.setItem('lab-theme',theme)}catch{}
   themeIcon()
 }
 $('#choose').onclick=()=>menu($('#examples').hidden)
 $('#choose').onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();menu(true)}}
 $('#examples').onkeydown=e=>{
   if(['ArrowDown','ArrowUp'].includes(e.key)){
     e.preventDefault()
     const all=$$('#examples button')
     all[(all.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)+all.length)%all.length].focus()
   }
 }
 $('#close').onclick=()=>modal.close()
 modal.onpointerdown=e=>{const r=modal.getBoundingClientRect();if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()}
 $('#copy').onclick=copyCode
 $('#expand').onclick=toggleEditor
 $('#guide').onclick=showGuide
 $('#compiler').onclick=$('#local').onclick=()=>dialog('Compiler and local EVM',compilerDetails+'<p>The playground uses a fixed compiler configuration to keep the source trace readable. The gas comparison also includes optimized builds.</p>'+measurement+'<p class="fine"><a href="./notices.txt" target="_blank" rel="noopener">Open-source notices</a></p>')
 $('#gas-info').onclick=()=>dialog('Measured execution gas',(!dirty?'<h3>'+fmt(state().gas)+' gas through step '+(step+1)+' of '+trace.steps.length+'</h3>':'')+measurement+compilerDetails+'<div class="modal-actions"><button class="outline" data-compare>Compare gas costs</button></div>')
 $('#run').onclick=()=>runCode(false)
 $('#step').onclick=()=>runCode(true)
 $('#reset').onclick=()=>{choose(example.id,true);toast('Example reset')}
 code.oninput=()=>{paintCode();edit()}
 code.onscroll=sync
 code.onkeydown=e=>{
   if(e.key==='Tab'&&!e.shiftKey){
     e.preventDefault()
     const start=code.selectionStart
     if(!document.execCommand('insertText',false,'    ')){
       code.setRangeText('    ',start,code.selectionEnd,'end');code.oninput()
     }
   }
 }
 document.addEventListener('click',e=>{
   if(!e.target.closest('.example-picker'))menu(false)
   const btn=e.target.closest('button')
   if(!btn||btn.disabled)return
   const d=btn.dataset
   if(d.id){choose(d.id);$('#choose').focus()}
   if(d.mode){mode=d.mode;render()}
   if(d.location)inspect(d.location)
   if(d.index!==undefined){jump(Number(d.index));$('#progress [aria-current]')?.focus({preventScroll:true})}
   if(d.size||d.opt){
     if(d.size)size=Number(d.size)
     if(d.opt)optimize=d.opt==='on'
     const open=$('#gas details')?.open
     gasPage()
     $('#gas details').open=open
     $(d.size?'[data-size="'+size+'"]':'[data-opt="'+d.opt+'"]').focus({preventScroll:true})
   }
   if(btn.id==='see-gas'||btn.hasAttribute('data-compare')){if(modal.open)modal.close();location.hash='gas'}
   if(d.try){
     modal.close();unfocus()
     choose(d.try)
     if(location.hash!=='#playground')location.hash='playground';else window.scrollTo(0,0)
   }
 })
 document.addEventListener('keydown',e=>{
   if(modal.open)return
   if(e.key==='Escape'){
     if(!$('#examples').hidden){menu(false);$('#choose').focus()}
     else unfocus()
   }
   if(currentPage!=='playground')return
   if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();runCode();return}
   if(e.target.matches('input,textarea')||!$('#examples').hidden)return
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();jump(step+(e.key==='ArrowLeft'?-1:1))}
 })
 addEventListener('hashchange',route)
 addEventListener('resize',sync)
}
async function start(){
 $$('[data-icon]').forEach(t=>t.outerHTML=icon(t.dataset.icon))
 themeIcon()
 const data=await (await fetch('./fixtures.json')).json()
 examples=data.examples;comparison=data.comparison
 bind();choose('copy');route()
}
start().catch(e=>{$('#exp').textContent='Unable to initialize the playground. '+e.message})
