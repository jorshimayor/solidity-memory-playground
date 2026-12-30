import {compile,run,params} from './engine.js'
let cached
self.onmessage=async ({data:{id,source,args,signature}})=>{
  try{
    if(source.length>14000)throw Error('Keep Playground.sol under 14,000 characters.')
    if(!self.Module){
      postMessage({id,phase:'loading'})
      try{importScripts('./compiler.js')}catch{throw Error('The compiler could not be downloaded. Check your connection and run again.')}
    }
    postMessage({id,phase:'running'})
    if(cached?.source!==source)cached=compile(self.Module,source)
    const inputs=params(cached)
    if(inputs.length && signature!==JSON.stringify(inputs)){
      postMessage({id,inputs})
      return
    }
    const trace=await run(cached,args)
    postMessage({trace,id})
  }catch(error){postMessage({id,error:error.message||String(error)})}
}
