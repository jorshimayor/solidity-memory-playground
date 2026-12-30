// Turn 256-bit words into the values their Solidity types describe.
import { toBeHex } from 'ethers'
const mask=bits=>(1n<<bits)-1n
export const isValue=label=>/^(u?int\d*|bool|address( payable)?|bytes\d+|enum .+|contract .+)$/.test(label)

// `value` holds only the type's own bytes, aligned to the right.
function decode(label,size,value){
  if(label==='bool')return String(value!==0n)
  if(/^int/.test(label))return String(BigInt.asIntN(size*8,value))
  if(/^(address|contract|bytes)/.test(label))return toBeHex(value,size)
  return String(value)
}
// Memory and stack words hold one value each. bytesN is aligned to the left there.
export function decodeWord(label,word){
  const value=BigInt(word)
  if(label.startsWith('bytes')){
    const size=Number(label.slice(5))
    return decode(label,size,value>>BigInt(256-size*8))
  }
  const size=/^(address|contract)/.test(label)?20:label==='bool'?1:32
  return decode(label,size,value&mask(BigInt(size*8)))
}
const packed=(label,size,word,offset)=>decode(label,size,BigInt(word)>>BigInt(offset*8)&mask(BigInt(size*8)))

export const DATA_LIMIT=12
export const bytesLength=word=>BigInt(word)&1n?Number(BigInt(word)>>1n):Number((BigInt(word)&255n)>>1n)

// Read one state variable from `read(slot)`. `dataSlot(slot)` locates dynamic contents.
export function readStorage(item,types,read,dataSlot,limit=16){
  const type=types[item.type],slot=BigInt(item.slot),size=Number(type.numberOfBytes)
  if(type.encoding==='mapping')return {values:[],empty:'Written entries are in Raw'}
  if(type.encoding==='bytes'){
    const word=BigInt(read(slot)),length=bytesLength(word),long=Boolean(word&1n)
    const count=long?Math.min(DATA_LIMIT,Math.ceil(length/32)):1
    const hex=Array.from({length:count},(_,i)=>toBeHex(long?read(dataSlot(slot)+BigInt(i)):word,32).slice(2)).join('').slice(0,length*2)
    const cut=hex.length<length*2?'…':''
    if(type.label==='bytes')return {values:['0x'+hex+cut]}
    const text=new TextDecoder().decode(Uint8Array.from(hex.match(/../g)||[],b=>parseInt(b,16)))
    return {values:['"'+text+cut+'"']}
  }
  if(type.members&&type.members.every(m=>isValue(types[m.type].label))){
    const members=type.members.slice(0,limit)
    return {
      labels:members.map(m=>m.label),
      values:members.map(m=>packed(types[m.type].label,Number(types[m.type].numberOfBytes),read(slot+BigInt(m.slot)),m.offset)),
    }
  }
  const base=types[type.base],dynamic=type.encoding==='dynamic_array'
  if(base&&isValue(base.label)){
    const width=Number(base.numberOfBytes),per=Math.floor(32/width),start=dynamic?dataSlot(slot):slot
    const length=dynamic?Number(read(slot)):Number(type.label.match(/\[(\d+)\]$/)[1])
    return {values:Array.from({length:Math.min(length,limit)},(_,i)=>packed(base.label,width,read(start+BigInt(Math.floor(i/per))),i%per*width))}
  }
  if(isValue(type.label))return {values:[packed(type.label,size,read(slot),item.offset)]}
  // Nested arrays and structs with nested members stay as whole words.
  const start=dynamic?dataSlot(slot):slot
  const count=dynamic?Number(read(slot))*Math.ceil(Number(base.numberOfBytes)/32):Math.ceil(size/32)
  const words=Array.from({length:Math.min(count,limit)},(_,i)=>String(read(start+BigInt(i))))
  return {values:words,labels:words.map((_,i)=>dynamic?'word '+i:'slot '+(start+BigInt(i)))}
}
