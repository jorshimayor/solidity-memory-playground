import assert from 'node:assert/strict'
import fs from 'node:fs'
import solc from 'solc/soljson.js'
import { compile, run, settings } from '../src/engine.js'
import { examples } from '../src/examples.js'

const {examples:fixtures, comparison}=JSON.parse(fs.readFileSync('dist/fixtures.json','utf8'))
const version=solc.cwrap('solidity_version','string',[])()
assert.match(version,/^0\.8\.30\+commit\.73712a01/)
const results={}
const observed={copy:10,storage:99,memory:99,calldata:10,decode:99,stack:84,persist:4}
for(const ex of examples){
  const u=compile(solc,ex.code)
  const result=await run(u,ex.args)
  const json=JSON.parse(JSON.stringify(result))
  assert.deepEqual(json,fixtures.find(item=>item.id===ex.id).trace)
  assert.equal(result.returned,String(observed[ex.id]))
  assert.equal(result.steps.length,u.func.body.statements.length+1)
  assert.equal(result.gas,result.steps.at(-1).gas)
  assert(result.steps.every((s,i)=>!i||s.gas>=result.steps[i-1].gas))
  assert(result.steps.every(s=>s.line>=1&&s.line<=ex.code.split('\n').length))
  results[ex.id]=result.steps
}
const {copy,storage,memory,calldata,decode,stack,persist}=results
assert.equal(copy[1].line,10)
assert.equal(copy[1].flow,'storage-memory')
assert.equal(copy[1].vars.memory[0].offset,'128')
assert.equal(copy[2].storage[0],'10')
assert.equal(copy[2].mem[4],'99')
assert.equal(copy[2].mem[2],'224')
assert.equal(storage[1].vars.storage[0].alias,true)
assert.equal(storage[2].storage[0],'99')
assert.equal(memory[2].vars.memory[0].alias,true)
assert.deepEqual(memory[2].stack.slice(-2),['128','128'])
assert.equal(memory[3].mem[4],'99')
assert.equal(calldata[1].vars.memory.length,0)
assert.equal(calldata[1].stack.at(-1),'10')
assert.deepEqual(decode[2].mem.slice(4,8),['3','99','20','30'])
assert.deepEqual(decode[2].vars.calldata[0].values,['10','20','30'])
assert.deepEqual(stack[3].stack.slice(-2),['7','12'])
assert.equal(persist[2].storage[0],'4')
assert.equal(persist[2].mem[4],'99')
console.log('Verified seven compiled examples, their snapshots, aliases, memory offsets and results.')
const base=examples[0].code
assert.throws(()=>compile(solc,base.replace('memory temp','storage temp')),/cannot be declared as view/)
assert.throws(()=>compile(solc,base.replace('temp[0] = value;', 'temp[0] = ;')),/ParserError/)
assert.throws(()=>compile(solc,examples[3].code.replace('return first;', 'values[0] = first; return first;')),/read-only|cannot be modified|not lvalue/i)
await assert.rejects(run(compile(solc,examples[3].code),['[]']),/out of bounds/)
await assert.rejects(run(compile(solc,base),['-5']),/inputs/)
assert.equal((await run(compile(solc,base.replace('return numbers','return temp')),['74'])).returned,'74')
const maximum=((1n<<256n)-1n).toString()
assert.equal((await run(compile(solc,examples[3].code),['['+maximum+']'])).returned,maximum)
const repeat=compile(solc,examples[1].code)
assert.equal((await run(repeat,['41'])).steps[2].storage[0],'41')
assert.equal((await run(repeat,['57'])).steps[0].storage[0],'10')
const packed=await run(compile(solc,base.replaceAll('uint256','uint8')),['42'])
assert.deepEqual(packed.steps[0].vars.storage[0].values,['10','20','30'])
console.log('Verified edited code, compile errors, bounds errors, large integers, packing and clean deployments.')
for(const enabled of [true,false]){
  const cfg={...settings,optimizer:{enabled,runs:200}}
  const mem=compile(solc,comparison.sources.memory,cfg)
  const cd=compile(solc,comparison.sources.calldata,cfg)
  for(const n of [1,3,8,32,64]){
    const a=[JSON.stringify(Array.from({length:n},(_,i)=>i+1))]
    const x=await run(mem,a),y=await run(cd,a)
    assert.equal(x.call,y.call)
    assert.equal(x.returned,y.returned)
    assert.equal(y.returned,'1')
    assert(x.gas>y.gas)
    assert.deepEqual({memory:x.gas,calldata:y.gas,data:x.call},comparison.results[enabled+'-'+n])
  }
}
console.log('Verified all 20 gas measurements, matching ABI inputs and return values across both optimizer settings.')
for(const f of ['worker.js','compiler.js','app.js','style.css','index.html','mark.svg','fonts/inter.woff2','fonts/jetbrains-mono.woff2'])assert(fs.statSync('dist/'+f).size>100)
