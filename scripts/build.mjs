import { build } from 'esbuild'
import { readFile,writeFile,copyFile,mkdir } from 'node:fs/promises'
import solc from 'solc/soljson.js'
import { compile,run,settings } from '../src/engine.js'
import {examples} from '../src/examples.js'
import assert from 'node:assert/strict'
const cmd={bundle:true,minify:true,platform:'browser',legalComments:'eof',define:{'process.env.DEBUG':'undefined','process.env.NODE_ENV':'"production"'}}
await mkdir('dist/fonts',{recursive:true})
for (const asset of ['index.html', 'style.css', 'mark.svg', 'social.png']) {
  await copyFile('public/' + asset, 'dist/' + asset)
}
for (let font of ['inter','jetbrains-mono']) {
  await copyFile('node_modules/@fontsource-variable/'+font+'/files/'+font+'-latin-wght-normal.woff2','dist/fonts/'+font+'.woff2')
}
await copyFile('node_modules/solc/soljson.js','dist/compiler.js')
const licenseFiles=['@fontsource-variable/jetbrains-mono/LICENSE','@fontsource-variable/inter/LICENSE','lucide/LICENSE','ethers/LICENSE.md','solc/LICENSE','@ethereumjs/common/LICENSE','@ethereumjs/evm/LICENSE','@ethereumjs/util/LICENSE']
let notices='Solidity compiler 0.8.30 (GPL-3.0). Corresponding sources and build instructions at https://github.com/ethereum/solidity/tree/v0.8.30\n\n'
for(const path of licenseFiles)notices+=path+'\n'+await readFile('node_modules/'+path,'utf8')+'\n\n'
await writeFile('dist/notices.txt',notices)
for(const example of examples){
  example.trace=await run(compile(solc,example.code),example.args)
}
const comparison={sources:{},results:{}}
for(const mode of ['calldata','memory']){
  const source=`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

contract Playground {
    function first(uint256[] ${mode} values)
        external pure returns (uint256)
    {
        return values[0];
    }
}`
  comparison.sources[mode]=source
  for(const enabled of [true,false]){
    const unit=compile(solc,source,{...settings,optimizer:{enabled,runs:200}})
    for(const size of [1,3,8,32,64]){
      const args=[JSON.stringify(Array.from({length:size},(_,i)=>i+1))]
      const key=enabled+'-'+size
      const result=await run(unit,args)
      assert.equal(result.returned,'1')
      const row=comparison.results[key]??={}
      row[mode]=result.gas
      if(row.data)assert.equal(row.data,result.call)
      row.data=result.call
    }
  }
}
for (const [key,row] of Object.entries(comparison.results))console.log(key,row.memory,row.calldata)
await writeFile('dist/fixtures.json',JSON.stringify({examples,comparison}))
await build({...cmd,entryPoints:['src/worker.js'],outfile:'dist/worker.js'})
await build({...cmd,entryPoints:['src/app.js'],outfile:'dist/app.js'})
