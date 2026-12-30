import assert from 'node:assert/strict'
import fs from 'node:fs'
import solc from 'solc/soljson.js'
import { compile, run, settings } from '../src/engine.js'
import { examples } from '../src/examples.js'
import { pick } from '../src/cards.js'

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
// Reference and copy lessons must follow the variable a statement names, not any alias in view.
const trace=async(body,args=[])=>run(compile(solc,`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;
contract Playground {
${body}
}`),args)
const named=(s,type,name)=>s.vars[type].find(v=>v.name.split(' = ').includes(name))
const shared=/same (storage|memory) array|name for this array|visible through/
const pair='uint256[2] a=[1,2]; uint256[2] b=[3,4];'

const repoint=await trace(pair+'function run() external returns(uint256){ uint256[2] storage r=a; r=b; r[0]=99; return a[0]; }')
assert.equal(repoint.returned,'1')
assert.equal(repoint.steps[2].title,'Point to different storage')
assert.match(repoint.steps[2].note,/writes nothing to storage/)
assert.deepEqual(repoint.steps[2].storage,repoint.steps[1].storage)
assert.equal(repoint.steps[3].title,'Write through a reference')
assert.deepEqual(named(repoint.steps[3],'storage','r').values,['99','4'])
assert.doesNotMatch(repoint.steps[4].note,shared)
assert.match(repoint.steps[4].note,/no longer reach `a`/)
const other=await trace(pair+'function run() external returns(uint256){ uint256[2] storage r=a; b[0]=99; return b[0]; }')
assert.equal(other.steps[2].title,'Update storage')
assert.doesNotMatch(other.steps[3].note,shared)
const state=await trace(pair+'function run() external returns(uint256){ a=b; b[0]=99; return a[0]; }')
assert.equal(state.returned,'3')
assert.equal(state.steps[1].title,'Copy within storage')

const memPoint=await trace('function run() external pure returns(uint256){ uint256[2] memory a=[uint256(1),2]; uint256[2] memory b=[uint256(3),4]; b=a; b[0]=99; return a[0]; }')
assert.equal(memPoint.returned,'99')
assert.equal(memPoint.steps[3].title,'Point to different memory')
assert.match(memPoint.steps[5].note,shared)
const memCopy=await trace(pair+'function run() external view returns(uint256){ uint256[2] memory t=a; t=b; t[0]=99; return b[0]; }')
assert.equal(memCopy.returned,'3')
assert.equal(memCopy.steps[2].title,'Storage copied to memory')
assert.equal(memCopy.steps[2].flow,'storage-memory')
const unrelated=await trace(pair+'function run() external view returns(uint256){ uint256[2] memory t=a; uint256[2] memory z=[uint256(7),8]; t[0]=99; return z[0]; }')
assert.doesNotMatch(unrelated.steps.at(-1).note,/memory copy/)
console.log('Verified explanations for repointed references, copies and unrelated aliases.')

// Stored values are decoded with the types and byte offsets in the storage layout.
const typed=await trace(`enum Mode{Off,On} struct S{uint128 p; int64 q; bool r;}
int256 x=-5; uint128 u=7; bool ok=true; int8 small=-3; address who=address(0x1234); bytes4 tag=0x12345678; Mode mode=Mode.On;
S s=S(9,-2,true); int16[3] list=[int16(-1),2,-3]; bool[2] flags=[true,false]; string word="hello";
string long="A sentence that needs more than thirty-two bytes."; mapping(uint256=>uint256) m;
function run() external returns(int256){ x=-6; m[1]=5; return x; }`)
const value=(name,step=0)=>named(typed.steps[step],'storage',name).values
assert.deepEqual(value('x'),['-5'])
assert.deepEqual(value('x',1),['-6'])
assert.deepEqual(value('u'),['7'])
assert.deepEqual(value('ok'),['true'])
assert.deepEqual(value('small'),['-3'])
assert.deepEqual(value('who'),['0x0000000000000000000000000000000000001234'])
assert.deepEqual(value('tag'),['0x12345678'])
assert.deepEqual(value('mode'),['1'])
assert.deepEqual(value('s'),['9','-2','true'])
assert.deepEqual(named(typed.steps[0],'storage','s').labels,['p','q','r'])
assert.deepEqual(value('list'),['-1','2','-3'])
assert.deepEqual(value('flags'),['true','false'])
assert.deepEqual(value('word'),['"hello"'])
assert.deepEqual(value('long'),['"A sentence that needs more than thirty-two bytes."'])
assert.deepEqual(value('m',2),[])
const nested=await trace('uint8[2][2] grid=[[1,2],[3,4]]; function run() external view returns(uint8){ return grid[0][0]; }')
assert.deepEqual(named(nested.steps[0],'storage','grid').labels,['slot 0','slot 1'])
const signed=await trace('function run(int256 v) external pure returns(int256){ int256[2] memory t=[int256(-1),2]; t[0]=v; return t[0]; }',['-5'])
assert.equal(signed.returned,'-5')
assert.deepEqual(named(signed.steps[2],'memory','t').values,['-5','2'])
assert.deepEqual(named(signed.steps[3],'memory','t').values,['-5','2'])
assert.equal(signed.steps[1].vars.stack[0].values[signed.steps[1].vars.stack[0].labels.indexOf('v')],'-5')
console.log('Verified signed, packed, struct, string and other typed values.')

// The card must bring a change into view, whichever variable or element it lands in.
const card=(t,i,type)=>pick(t.steps[i],t.steps[i-1],type)
let c=card(repoint,3,'storage')
assert.equal(c.field.name,'b = r')
assert.deepEqual([...c.changed],[0])
assert.deepEqual(c.others.map(v=>v.name),['a'])
assert.equal(card(repoint,1,'storage').field.name,'a = r')
assert.equal(card(repoint,4,'storage').field.name,'a')
const far=await trace('uint256[6] n=[1,2,3,4,5,6]; function run() external returns(uint256){ n[5]=99; return n[5]; }')
c=card(far,1,'storage')
assert.equal(c.start,3)
assert.deepEqual([...c.changed],[5])
assert.equal(card(far,0,'storage').start,0)
console.log('Verified that visual cards show the variable and element that changed.')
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
for(const f of ['worker.js','compiler.js','app.js','style.css','index.html','mark.svg','social.png','fonts/inter.woff2','fonts/jetbrains-mono.woff2'])assert(fs.statSync('dist/'+f).size>100)
