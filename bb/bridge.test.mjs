import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBridge, threadStates } from './bridge.mjs'

test('only task keys and states cross the frame boundary', () => {
  const states = threadStates([
    {title:'[JOB:Ann/Shop#7] private',status:'active'},
    {title:'[home:ann/shop#7]',status:'idle'},
    {title:'[Home:Ann/Site#8]',hasPendingInteraction:true,status:'active'},
    {title:'[job:ann/site#9]',isArchived:true},
    {title:'[job:ann/site#10]',archivedAt:123},
    {title:'unrelated',status:'active'},
  ])
  assert.deepEqual(states,{
    'https://github.com/ann/shop/issues/7':{state:'working'},
    'https://github.com/ann/site/issues/8':{state:'asks the user'},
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
if [ "$2" = '{"ask":"look"}' ]; then
  echo '{"start":"${start}","agents":[{"id":"codex"},{"id":"claude"},{"id":"other"}]}'
else
  echo "$2"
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
