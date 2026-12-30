import { runInNewContext } from 'node:vm'
import { connectFrame } from './frame.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBridge, linkThreads } from './bridge.mjs'

test('links expose ids and roles but never titles or unrelated threads', () => {
  const states = linkThreads([
    {title:'[JOB:Ann/Shop#7] private',status:'active'},
    {title:'[home:ann/shop#7]',status:'idle'},
    {title:'[Home:Ann/Site#8]',hasPendingInteraction:true,status:'active'},
    {title:'[job:ann/site#9]',isArchived:true},
    {title:'[job:ann/site#10]',archivedAt:123},
    {title:'unrelated',status:'active'},
  ].map((r,i)=>({...r,id:String(i)})),{})
  assert.deepEqual(states,{
    'https://github.com/ann/shop/issues/7':{state:'working',items:[{id:'0',role:'job',state:'working'},{id:'1',role:'home',state:'idle'}]},
    'https://github.com/ann/site/issues/8':{state:'asks the user',items:[{id:'2',role:'home',state:'asks the user'}]},
  })
})

test('only the configured command can start a selected provider', async t => {
  const home = await mkdtemp(join(tmpdir(),'tasks-'))
  t.after(() => rm(home,{recursive:true,force:true}))
  const bin = join(home,'.local/bin')
  await mkdir(bin,{recursive:true})
  const run = createBridge(home)
  await assert.rejects(run({ask:'look'}),/task-kit/)
  const install = start => writeFile(join(bin,'task-kit'), `#!/bin/sh
[ "$1" = ask ] || exit 1
data=$(cat)
if [ "$data" = '{"ask":"look"}' ]; then
  echo '{"start":"${start}","agents":[{"id":"codex"},{"id":"claude"},{"id":"other"}]}'
else
  echo "$data"
fi`,{mode:0o700})
  const data = {ask:'start',url:'https://github.com/Ann/Shop/issues/7',agent:'claude'}
  await install('herdr')
  await assert.rejects(run(data))
  await install('command')
  assert.deepEqual((await run({ask:'look'})).agents,[{id:'codex'},{id:'claude'}])
  assert.deepEqual(await run(data),data)
  for (const bad of [{...data,agent:'other'},{...data,again:true},{ask:'delete'},{ask:'here'}])
    await assert.rejects(run(bad))
})

test('a stopping thread keeps working until idle', () => {
  const state = status => linkThreads([{id:'thr_a',title:'[job:ann/shop#7]',status}],{})['https://github.com/ann/shop/issues/7'].state
  assert.equal(state('stopping'),'working')
  assert.equal(state('idle'),'idle')
})

test('links inside task text change the frame hash and leave external links alone', async () => {
  const doc = new EventTarget()
  doc.documentElement = {lang:'en'}
  const location = {hash:''}
  await runInNewContext('(' + connectFrame.toString() + ')("test")', {
    document:doc, location, window:{}, parent:{postMessage(){}},
    MessageChannel:class { port1 = {postMessage({id,data}){
      assert.equal(data.ask,'locale')
      this.onmessage({data:{id,result:{lang:'ru'}}})
    }}; port2 = {} },
  })
  assert.equal(doc.documentElement.lang,'ru')
  function click(href) {
    const link = {getAttribute:name => name === 'href' ? href : null}
    const event = new Event('click',{cancelable:true})
    doc.closest = selector => selector === 'a' ? link : null
    doc.dispatchEvent(event)
    return event.defaultPrevented
  }
  const route = '#/task/' + encodeURIComponent('https://github.com/ann/shop/issues/7')
  assert.equal(click(route),true)
  assert.equal(location.hash,route)
  assert.equal(click('https://example.org/'),false)
  assert.equal(location.hash,route)
})

test('both roles survive renaming, and detached threads stay detached', async () => {
  const { linkThreads } = await import('./bridge.mjs')
  const rows = [{id:'thr_a',title:'[home:ann/shop#7]',status:'idle'},
    {id:'thr_b',title:'[job:ann/shop#7]',status:'active'}]
  const links = {}
  const url = 'https://github.com/ann/shop/issues/7'
  linkThreads(rows,links)
  const renamed = rows.map(r => ({...r,title:'new title'}))
  assert.deepEqual(linkThreads(renamed,links)[url].items.map(t=>t.role),['home','job'])
  links.thr_b[url] = 'off'
  assert.deepEqual(linkThreads(rows,links)[url].items.map(t=>t.id),['thr_a'])
})

test('private replies require a linked thread and are never retried as comments', async () => {
  const {reply} = await import('./bridge.mjs')
  const url = 'https://github.com/ann/shop/issues/7'
  const delivered = []
  const send = async input => { delivered.push(input); return {delivery:'queued',queuedMessage:{id:'q7'}} }
  const q = {url,id:'thr_a',body:'Check again'}
  await assert.rejects(async()=>reply(q,{},send))
  assert.equal((await reply(q,{[url]:{items:[{id:q.id}]}},send)).queueId,'q7')
  assert.deepEqual(delivered,[{threadId:'thr_a',mode:'auto',input:[{type:'text',text:'Check again',mentions:[]}]}])
})

test('private artifacts use bounded binary input and cannot be sent as GitHub fields',async()=>{
  const {question}=await import('./bridge.mjs')
  const url='https://github.com/ann/shop/issues/7'
  const upload={ask:'upload',url,name:'report.html',bytes:'YQ=='}
  assert.ok(question.safeParse(upload).success)
  for(const q of [{...upload,bytes:'bad!'},{...upload,name:'../report'},{...upload,ask:'comment',body:'secret'}])
    assert.equal(question.safeParse(q).success,false)
})

test('uncertain launch stays locked after the panel reconnects until explicitly cleared',async()=>{
  const {launchLock}=await import('./bridge.mjs')
  const {DatabaseSync}=await import('node:sqlite')
  const db=new DatabaseSync(':memory:')
  const url='https://github.com/ann/shop/issues/7'
  const first=launchLock(db)
  assert.ok(first.begin(url))
  const next=launchLock(db)
  assert.equal(next.begin(url),false)
  assert.ok(next.pending(url))
  next.clear(url)
  assert.ok(first.begin(url))
  db.close()
})

test('a failed attempt cannot inherit the last successful receipt',async()=>{
  const {receipts}=await import('./bridge.mjs')
  const {DatabaseSync}=await import('node:sqlite')
  const db=new DatabaseSync(':memory:')
  const log=receipts(db)
  const url='https://github.com/ann/shop/issues/7', id='thr_a'
  const state=()=>receipts(db).state(url,id,async()=>[])
  await log.send(url,id,async()=>({delivery:'sent',queueId:null}))
  assert.equal(await state(),'sent')
  await assert.rejects(log.send(url,id,async()=>{throw Error('offline')}))
  assert.equal(await state(),'unknown')
  await log.send(url,id,async()=>({delivery:'queued',queueId:'q7'}))
  assert.equal(await state(),'check')
  assert.equal(await log.state(url,id,async()=>[{id:'q7',state:'failed_exhausted'}]),'failed_exhausted')
  db.close()
})

test('BB follows the language chosen in task-kit, including a change after installation',async t=>{
  const home=await mkdtemp(join(tmpdir(),'tasks-'))
  t.after(()=>rm(home,{recursive:true,force:true}))
  const dir=join(home,'.config','task-kit')
  await mkdir(dir,{recursive:true})
  const run=createBridge(home,{})
  assert.deepEqual(await run({ask:'locale'}),{lang:null})
  for(const lang of ['ru','en','auto']) {
    await writeFile(join(dir,'config.json'),JSON.stringify({lang,start:['private']}))
    assert.deepEqual(await run({ask:'locale'}),{lang:lang==='auto'?null:lang})
  }
})
