import { createEVM } from '@ethereumjs/evm'
import { Mainnet, Common, Hardfork } from '@ethereumjs/common'
import { Interface, getBytes, hexlify, toBeHex, keccak256 } from 'ethers'
import { readStorage, decodeWord, bytesLength, DATA_LIMIT } from './values.js'

const bytes = new TextEncoder(), strings = new TextDecoder()
const name = 'Playground.sol'
export const settings = { evmVersion: 'cancun', optimizer: {enabled:false, runs:200}, viaIR:false }
export function compile(soljson, source, opts=settings) {
  const input = {language:'Solidity', sources:{[name]:{content:source}},
    settings:{...opts,outputSelection:{'*':{ '':['ast'], '*':['abi','storageLayout','evm.bytecode.object','evm.deployedBytecode.object','evm.deployedBytecode.sourceMap']}}}}
  const fn = soljson.cwrap('solidity_compile','string',['string','number','number'])
  const compiled = JSON.parse(fn(JSON.stringify(input),0,0))
  soljson._solidity_reset()
  const err = compiled.errors?.filter(item=>item.severity==='error')
  if (err?.length) throw Error(err.slice(0,3).map(item=>item.formattedMessage).join('\n'))
  const contracts = compiled.contracts?.[name]||{}
  const key = contracts.Playground ? 'Playground' : Object.keys(contracts).find(n=>contracts[n].evm.bytecode.object)
  const art = contracts[key]
  if (!art || !art.evm.bytecode.object) throw Error('Provide one deployable contract in Playground.sol.')
  const ast = compiled.sources[name].ast.nodes.find(n=>n.nodeType==='ContractDefinition' && n.name===key)
  const abi=new Interface(art.abi)
  const nodes=ast.nodes.filter(n=>n.nodeType==='FunctionDefinition' && ['public','external'].includes(n.visibility) && n.kind==='function')
  const func=nodes.find(n=>n.name==='run')||nodes[0]
  if (!func) throw Error('Add a public or external function, for example function run() external pure returns (uint256) { return 1; }')
  if (abi.deploy.inputs.length) throw Error('Use a contract without constructor parameters. You can set initial values directly on state variables.')
  const fragment=abi.getFunction('0x'+func.functionSelector)
  return {art, ast, abi, func, fragment, source}
}

export function params({fragment}) {
  return fragment.inputs.map(({name,type},i)=>({name:name||'arg'+i,type}))
}
function parseArg(raw, input) {
  raw=raw.trim()
  if(input.baseType==='array'||input.baseType==='tuple'){
    try{return JSON.parse(raw.replace(/(?<!["\w])(-?[0-9]{16,})(?=\s*[,\]])/g,'"$1"'))}catch{throw Error(`Enter ${input.name} as a JSON array such as [10, 20, 30].`)}
  }
  if(input.type==='bool'){
    if(!['true','false'].includes(raw))throw Error('Use true or false for '+input.name+'.')
    return raw==='true'
  }
  if(!raw && input.type!=='string')throw Error('Enter a value for '+(input.name||input.type)+'.')
  return raw
}
function sourcemap({object,sourceMap}) {
  let pc=0, pos=[0,0,-1],map=[]
  for(const s of sourceMap.split(';')){
    const a=s.split(':')
    for(let i=0;i<3;i++)if(a[i])pos[i]=Number(a[i])
    if(pos[2]===0)map[pc]=[pos[0],pos[1]]
    const op=parseInt(object.slice(pc*2,pc*2+2),16)
    pc+=1+((op>=96&&op<=127)?op-95:0)
  }
  return map
}
const dataSlot=slot=>BigInt(keccak256(toBeHex(slot,32)))
function word(hex){return hex==='0x'?'0':BigInt(hex).toString()}
function fail(result,abi) {
  if(!result.exceptionError)return
  let why = result.exceptionError.error
  try{
    const parsed=abi.parseError(result.returnValue)
    if(parsed?.name==='Panic'){
      const code=Number(parsed.args[0])
      const explain={17:'Arithmetic overflow or underflow.',18:'Division or modulo by zero.',50:'Array index out of bounds. Check the index and input length.',49:'Cannot pop from an empty array.',1:'An assertion failed.'}
      why='Panic (0x'+code.toString(16)+'). '+(explain[code]||'')
    }else if(parsed)why=parsed.name+'('+parsed.args.join(', ')+')'
  }catch{}
  throw Error('EVM execution failed. '+why)
}
const gasLimit=3000000n
export async function execute(unit, args, debug=false){
  const {art,abi,func,fragment,source}=unit
  const values=fragment.inputs.map((p,i)=>parseArg(args[i]||'',p))
  let call
  try{call=abi.encodeFunctionData(fragment,values)}catch(e){throw Error('Check your function inputs. '+(e.shortMessage||e.message))}
  if(call.length>8194)throw Error('Keep the encoded call below 4 KiB for this playground.')
  const common=new Common({chain:Mainnet,hardfork:Hardfork.Cancun})
  const vm=await createEVM({common})
  const dep=await vm.runCall({data:getBytes('0x'+art.evm.bytecode.object),gasLimit})
  fail(dep.execResult,abi)
  const to=dep.createdAddress
  vm.journal.cleanJournal()
  vm.stateManager.originalStorageCache.clear()
  vm.journal.addWarmedAddress(to.bytes)
  const map=sourcemap(art.evm.deployedBytecode)
  const txt=bytes.encode(source)
  const read=src=>{const [p,l]=src.split(':').map(Number);return strings.decode(txt.slice(p,p+l))}
  const line=src=>strings.decode(txt.slice(0,parseInt(src))).split('\n').length
  const statements=func.body.statements
  const ranges=statements.map(s=>s.src.split(':').map(Number))
  let current=-1, lastLoc='', storage={}, tracked=new Set()
  const steps=[]
  const sLoad=async key=>{
    const addr=BigInt(key).toString()
    if (tracked.size<96 || tracked.has(addr)){
      tracked.add(addr)
      storage[addr]=word(hexlify(await vm.stateManager.getStorage(to,getBytes(toBeHex(key,32)))))
    }
  }
  for(const s of art.storageLayout.storage){
    const t=art.storageLayout.types[s.type]
    for(let i=0;i<Math.min(16,Math.ceil(Number(t.numberOfBytes)/32));i++)await sLoad(BigInt(s.slot)+BigInt(i))
    if(t.encoding==='dynamic_array'){
      const base=dataSlot(s.slot)
      for(let i=0;i<Math.min(Number(storage[s.slot]),12);i++)await sLoad(base+BigInt(i))
    }
    if(t.encoding==='bytes'&&BigInt(storage[s.slot]||0)&1n){
      const base=dataSlot(s.slot)
      for(let i=0;i<Math.min(DATA_LIMIT,Math.ceil(bytesLength(storage[s.slot])/32));i++)await sLoad(base+BigInt(i))
    }
  }
  const snapshot=(e,index)=>{
    const node=statements[index]||func
    const stack=e.stack.slice(-32).map(String)
    const mem=[]
    for(let i=0;i<Math.min(2048,e.memory.length);i+=32)mem.push(word(hexlify(e.memory.subarray(i,i+32))))
    return {index, line:line(node.src), gas:Number(gasLimit-e.gasLeft), pc:e.pc, op:e.opcode.name, stack,mem,storage:{...storage},depth:e.stack.length,memSize:e.memory.length}
  }
  vm.events.on('step',(e)=>{
    if(e.depth)return
    const loc=map[e.pc]
    const idx=loc?ranges.findIndex(([start,len])=>loc[0]>=start&&loc[0]+loc[1]<=start+len):-1
    if(debug && (lastLoc!==String(loc)||['SSTORE','SLOAD','MSTORE','CALLDATALOAD','RETURN'].includes(e.opcode.name))){
      console.log(e.pc, e.opcode.name,idx, loc?read(loc.join(':')).slice(0,30).replaceAll('\n',' '):'-',e.stack.map(Number).join(' '),e.memory.length)
      lastLoc=String(loc)
    }
    if(idx!==-1&&idx!==current&&steps.length<50){
      steps.push(snapshot(e,current));current=idx
    }
    if(!steps.length&&e.opcode.name==='JUMPDEST'&&loc?.[0]===parseInt(func.src))unit.entry=snapshot(e,-1)
    if(e.opcode.name==='SSTORE'&&e.stack.length>=2&&(Object.keys(storage).length<96||e.stack.at(-1) in storage)){
      storage[e.stack.at(-1).toString()]=e.stack.at(-2).toString()
    }
    if(e.opcode.name==='RETURN'||e.opcode.name==='STOP')unit.exit=snapshot(e,current)
  })
  const {execResult:result}=await vm.runCall({to, data:getBytes(call),gasLimit})
  fail(result,abi)
  const output=abi.decodeFunctionResult(fragment,result.returnValue)
  const format=x=>Array.isArray(x)?'['+x.map(format).join(', ')+']':String(x)
  const returned=output.length?output.map(format).join(', '):'No return value'
  if(!steps.length&&unit.entry)steps.push(unit.entry)
  if(unit.exit)steps.push(unit.exit)
  const gas=Number(result.executionGasUsed)
  if(!steps.length)throw Error('No statement trace available. Try a simpler function with a return value.')
  return {gas,returned,steps,call}
}

// Annotate actual EVM snapshots for short, straight-line tutorial functions.
// The full raw view remains available independently of these source-level hints.
function annotate(unit, trace){
  const {func,art,source,abi,fragment}=unit
  const {steps,call,returned}=trace
  const layout=art.storageLayout
  const text=bytes.encode(source)
  const code=node=>{
    if(!node)return ''
    const [p,l]=node.src.split(':').map(Number)
    return strings.decode(text.subarray(p,p+l))
  }
  const args=abi.decodeFunctionData(fragment,call)
  const inputs=params(unit)
  trace.fn=fragment.name
  trace.inputs=inputs
  trace.calldata=inputs.map(({name,type},i)=>({key:name,name,type,values:Array.isArray(args[i])?args[i].slice(0,16).map(String):[String(args[i])]}))
  const stmts=func.body.statements
  let linear=!!stmts.length && stmts.every(n=>['VariableDeclarationStatement','ExpressionStatement','Return'].includes(n.nodeType))
    && !func.modifiers.length && steps.length===stmts.length+1 && steps.every((s,i)=>s.index===i-1)
  const declarations=stmts.flatMap(n=>(n.declarations||[]).filter(Boolean))
  const locals=[...func.parameters.parameters,...func.returnParameters.parameters,...declarations]
  const width=d=>d.storageLocation==='calldata'&&/(\[\]|bytes|string)( |$)/.test(d.typeDescriptions.typeString)?2:1
  linear=linear&&locals.every(d=>/^(u?int\d*|bool|address|bytes\d+)(\[\d*\])?( |$)/.test(d.typeDescriptions.typeString))&&stmts.every(n=>!n.declarations||n.declarations.length===1)
  let ix=2
  const position=new Map(locals.map(d=>{const i=ix;ix+=width(d);return [d.id,i]}))
  const describe=d=>d.storageLocation==='default'?'stack':d.storageLocation
  const where=new Map([...layout.storage.map(d=>[d.astId,'storage']), ...locals.map(d=>[d.id,describe(d)])])
  const base=n=>n?.baseExpression?base(n.baseExpression):n?.referencedDeclaration
  const hex=n=>'0x'+BigInt(n).toString(16)
  const locOf=n=>where.get(base(n))
  const formatWords=(list,prefix)=>({key:prefix,name:prefix,values:list})
  const elementary=d=>d.typeDescriptions.typeString.match(/^(u?int\d*|bool|address|bytes\d+)/)?.[1]
  const localIds=new Set(locals.map(d=>d.id))
  const names=new Map([...layout.storage.map(d=>[d.astId,d.label]),...locals.map(d=>[d.id,d.name])])
  // Every variable a statement mentions, so a card can show the relevant one.
  const mentions=node=>{
    const found=new Set()
    const visit=n=>{
      if(!n||typeof n!=='object')return
      if(Array.isArray(n)){n.forEach(visit);return}
      if(n.nodeType==='VariableDeclaration')found.add(n.name)
      if(n.nodeType==='Identifier'&&names.has(n.referencedDeclaration))found.add(names.get(n.referencedDeclaration))
      Object.values(n).forEach(visit)
    }
    visit(node)
    return found
  }
  const holds=(field,name)=>field?.name.split(' = ').includes(name)
  const inputNames=inputs.map(v=>v.name).join(', ')
  for(let index=0;index<steps.length;index++){
    const s=steps[index], prev=steps[index-1],final=index===steps.length-1
    const st=stmts[s.index]
    const active=[...func.parameters.parameters,...stmts.slice(0,s.index+1).flatMap(n=>(n.declarations||[]).filter(Boolean))]
    const vars=linear && !final ? active.filter(n=>n.name&&position.get(n.id)<s.stack.length) : []
    s.vars={storage:[],memory:[],stack:[],calldata:trace.calldata}
    for(const item of layout.storage){
      const t=layout.types[item.type]
      const aliases=vars.filter(d=>describe(d)==='storage'&&s.stack[position.get(d.id)]===item.slot).map(d=>d.name)
      s.vars.storage.push({key:item.slot+':'+item.offset,name:[item.label,...aliases].join(' = '),type:t.label,
        ...readStorage(item,layout.types,slot=>s.storage[slot]??'0',dataSlot),slot:item.slot,alias:aliases.length>0})
    }
    if(final&&prev&&linear){
      s.vars.memory=prev.vars.memory.map(x=>{
        const start=Number(x.offset)/32+(x.type?.endsWith('[]')?1:0)
        return {...x,values:s.mem.slice(start,start+x.values.length).map(w=>decodeWord(x.element,w))}
      })
      s.vars.storage.forEach((v,i)=>{if(prev.vars.storage[i]){v.name=prev.vars.storage[i].name;v.alias=prev.vars.storage[i].alias}})
    }
    if(!final&&linear){
      for(const v of vars.filter(d=>describe(d)==='memory')){
        const offset=s.stack[position.get(v.id)],idx=Number(offset)/32
        if(!Number.isInteger(idx)||idx<3||idx>=s.mem.length)continue
        const existed=s.vars.memory.find(a=>a.offset===offset)
        if(existed){existed.name+=' = '+v.name;existed.alias=true;continue}
        const size=v.typeDescriptions.typeString.match(/\[(\d*)\]/)?.[1],dyn=size===''
        const count=dyn?Number(s.mem[idx]):Number(size)
        const start=dyn?idx+1:idx
        const element=elementary(v)
        s.vars.memory.push({key:offset,name:v.name,offset,element,values:s.mem.slice(start,start+Math.min(count,16)).map(w=>decodeWord(element,w)),type:code(v.typeName)})
      }
    }
    if(!s.vars.memory.length&&!linear&&s.mem.length>4)s.vars.memory.push(formatWords(s.mem.slice(4,20),'Words from 0x80'))
    s.vars.stack= [{name:'Top first',values:s.stack.slice(-3).reverse(),labels:s.stack.slice(-3).reverse().map((_,i)=>{
      const depth=s.depth-1-i
      if(final && s.op==='RETURN'){
        if(i===0)return 'offset'
        if(i===1)return 'size'
      }
      if(depth===0 && s.stack[0]===BigInt(call.slice(0,10)).toString())return 'selector'
      if(!final && linear && depth===1)return 'jump'
      if(vars.some(d=>width(d)===2&&position.get(d.id)+1===depth))return 'length'
      const match=vars.find(d=>position.get(d.id)===depth)
      if(match)return match.storageLocation==='calldata'&&width(match)===2?'offset':match.name
      if(!final&&linear&&func.returnParameters.parameters.some(d=>position.get(d.id)===depth))return 'result'
      return i?'−'+i:'top'
    })}]
    // A value held by a named local reads better as its own type. Raw keeps the word.
    if(!final&&linear)s.vars.stack[0].values=s.vars.stack[0].values.map((w,i)=>{
      const local=vars.find(d=>describe(d)==='stack'&&position.get(d.id)===s.depth-1-i)
      return local?decodeWord(elementary(local),w):w
    })
    const mentioned=st?mentions(st):new Set()
    for(const type of ['storage','memory','calldata'])s.vars[type]=s.vars[type].map(v=>({...v,active:v.name.split(' = ').some(n=>mentioned.has(n))}))
    s.flow=''
    s.title='Enter '+fragment.name+'()'
    s.note=inputs.length?'The call supplies '+inputNames+' in ABI-encoded calldata. The EVM sets up the function’s stack before the first statement.':'The function call begins with the contract’s initialized storage. Each new call has its own memory and stack.'
    if(func.parameters.parameters.some(d=>d.storageLocation==='calldata'))s.note='A calldata parameter gives the function a read-only view of the input. It can read individual elements without allocating a second array in memory.'
    if(func.parameters.parameters.some(d=>d.storageLocation==='memory'))s.note='The ABI decoder has already copied the array into memory. It can now be modified without changing the call data.'
    if(st){
      const decl=st.declarations?.[0]
      const rhs=st.initialValue||st.expression?.rightHandSide
      const lhs=st.expression?.leftHandSide
      const from=locOf(rhs),to=decl?describe(decl):locOf(lhs)
      const dest=decl?.name||code(lhs),src=code(rhs)
      const display=code(st).slice(0,160)
      const target=lhs?.nodeType==='Identifier'?lhs.referencedDeclaration:undefined
      const pointer=target!==undefined&&localIds.has(target)&&['memory','storage','calldata'].includes(to)
      const whole=target!==undefined&&/\[/.test(lhs.typeDescriptions.typeString)
      s.title='Execute statement'
      s.note='The highlighted statement ran. Inspect the updated words in the raw EVM view.'
      if((decl||pointer)&&to==='memory'&&['storage','calldata'].includes(from)){
        s.title=from==='storage'?'Storage copied to memory':'Calldata copied to memory'
        s.note='`'+src+'` is copied into `'+dest+'`. Changing the memory copy leaves the original '+(from==='storage'?'array in storage':'input in calldata')+' unchanged.'
        s.flow=from+'-memory'
        s.copy={from:names.get(base(rhs)),to:dest}
      }else if(decl&&to===from&&['memory','storage','calldata'].includes(to)){
        s.title='Create a '+to+' reference'
        s.note='`'+dest+'` and `'+src+'` refer to the same '+to+'. '+(to==='calldata'?'Both views are read-only.':'A write through either name changes what both names see.')
      }else if(pointer&&to===from){
        s.title='Point to different '+to
        s.note='`'+dest+'` now refers to the same '+to+' as `'+src+'`. This changes the reference held on the stack. It copies no elements and writes nothing to '+to+'.'
      }else if((decl||pointer&&rhs?.nodeType==='TupleExpression')&&to==='memory'){
        s.title='Allocate memory'
        s.note='The new array `'+dest+'` lives in memory for this call. Its elements occupy consecutive 32-byte words.'
      }else if(decl&&to==='stack'&&from==='calldata'){
        s.title='Read directly from calldata'
        s.note='The EVM reads `'+src+'` into `'+dest+'` without copying the full input array. This saves work when the function only needs a few elements.'
      }else if(decl&&to==='stack'){
        s.title='Copy a value'
        s.note='`'+dest+'` gets its own value'+(src?' from `'+src+'`':'')+'. Assigning to a local variable later cannot change its source.'
      }else if(to==='storage'&&lhs?.nodeType==='Identifier'&&['memory','calldata'].includes(from)&&/\[/.test(lhs.typeDescriptions.typeString)){
        s.title='Copy into storage'
        s.note='Assigning `'+src+'` to the state variable `'+dest+'` writes its elements to storage. Later changes to the input leave those slots alone.'
        s.flow=from+'-storage'
        s.copy={from:names.get(base(rhs)),to:dest}
      }else if(whole&&to==='storage'&&from==='storage'){
        s.title='Copy within storage'
        s.note='Assigning `'+src+'` to the state variable `'+dest+'` copies its elements into `'+dest+'`’s own slots. Later changes to one leave the other alone.'
      }else if(lhs&&['memory','storage'].includes(to)){
        const aliased=s.vars[to].some(v=>v.alias&&holds(v,names.get(base(lhs))))
        s.title=aliased?'Write through a reference':'Update '+to
        s.note='`'+display+'` updates '+to+'. '+(aliased?'Every name for this array sees the change.':to==='memory'?'This write is local to the call. It leaves storage and calldata unchanged.':'A successful call commits this change to the contract’s state.')
      }else if(to==='stack'){
        s.title='Update a local value'
        s.note='`'+display+'` computes a new value on the stack. Other integer variables keep their own copies.'
      }
    }
    if(final){
      s.title=returned==='No return value'?'Call complete':'Returned '+returned.slice(0,90)
      s.note=(st?.nodeType==='Return'?'The function returns `'+code(st.expression).slice(0,100)+'`. ':'')+'Memory and the stack disappear when the call ends. Only successful state writes persist. Each new run here starts with a fresh contract.'
      if(linear&&st?.nodeType==='Return'&&st.expression){
        const expr=code(st.expression)
        const from=locOf(st.expression)
        const name=names.get(base(st.expression))
        const field=s.vars[from]?.find?.(v=>holds(v,name))
        const has=(a,b)=>steps.some(x=>x.flow===a+'-'+b&&holds(field,a===from?x.copy.from:x.copy.to))
        const alias=field?.alias
        // A name that shared this array earlier and was then pointed elsewhere.
        const moved=!alias&&steps.slice(0,-1).flatMap(x=>x.vars[from]||[]).filter(v=>v.alias&&holds(v,name))
          .flatMap(v=>v.name.split(' = ')).find(n=>n!==name&&!holds(field,n))
        const prefix='The function returns `'+expr+'`. '
        if(moved)s.note=prefix+'`'+moved+'` was pointed at a different array, so writes through `'+moved+'` no longer reach `'+name+'`.'
        else if(from==='storage'&&has('storage','memory'))s.note=prefix+'The memory copy has its own words, so changing it leaves the original storage slots intact.'
        else if(from==='storage'&&has('memory','storage'))s.note=prefix+'The state variable holds a copy. Later writes to the memory array leave the stored values intact.'
        else if(alias)s.note=prefix+'Its names share the same '+from+' array. A write through one name is visible through every name.'
        else if(from==='memory'&&has('calldata','memory'))s.note=prefix+'The memory array can change while the original input remains read-only.'
        else if(from==='memory'&&has('storage','memory'))s.note=prefix+'This reads the independent memory copy. The contract keeps its original stored values.'
        else if(stmts.some(x=>locOf(x.initialValue)==='calldata')||from==='calldata')s.note=prefix+'The function reads from the input directly, avoiding a full array copy. The return value is ABI-encoded in memory.'
        else if(st.expression.nodeType==='BinaryOperation')s.note=prefix+'The EVM uses operands on the stack, then encodes the result in memory before returning.'
      }
      s.gas=trace.gas
    }else if(!linear&&st){
      s.title='Source checkpoint'
      s.note='This source range has executed. Raw mode shows the EVM words at this checkpoint. Nested control flow is grouped by top-level statement.'
    }
    s.linear=linear
  }
  return trace
}
export async function run(unit,args){
  unit.entry=unit.exit=null
  return annotate(unit,await execute(unit,args))
}
