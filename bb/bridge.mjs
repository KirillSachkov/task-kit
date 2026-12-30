import { readFileSync } from 'node:fs'
import { execFile } from 'node:child_process'

import { delimiter, join } from 'node:path'
import { z } from 'zod'

export async function reply(q,view,send) {
  const item = view[q.url.toLowerCase()]?.items.find(i=>i.id===q.id)
  if (!item || item.state==='asks the user') throw new Error('Open the chat / Открой чат')
  const result = await send({threadId:q.id,mode:'auto',input:[{type:'text',text:q.body,mentions:[]}]})
  return {delivery:result.delivery,queueId:result.queuedMessage?.id??null}
}

const url = z.string().regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/i)
const have = z.int().optional()
const provider = z.enum(['codex','claude'])
const id = z.string().regex(/^thr_[a-z0-9_-]+$/i)
const body = z.string().max(65536)
const title = z.string().trim().min(1).max(256)
const project = z.string().min(1).max(256)
const consent = {public:z.boolean().optional()}
const instructions = z.string().max(4000).optional()
export const prefs = z.strictObject({
  profiles:z.array(z.strictObject({name:title,agent:provider,instructions})).max(12),
  folders:z.array(z.strictObject({repo:project,name:title})).max(200)
})
export const question = z.discriminatedUnion('ask', [
  z.strictObject({ask:z.literal('threads')}),
  z.strictObject({ask:z.literal('locale')}),
  z.strictObject({ask:z.literal('clearLaunch'),url}),
  z.strictObject({ask:z.literal('receipt'),url,id}),
  z.strictObject({ask:z.literal('upload'),url,name:title.regex(/^[^/\\\x00-\x1f]+$/),bytes:z.base64().max(2796204)}),
  z.strictObject({ask:z.enum(['download','forget']),url,file:z.int().positive()}),
  z.strictObject({ask:z.literal('preferences'),value:prefs.optional()}),
  z.strictObject({ask:z.literal('link'),url,id,remove:z.boolean()}),
  z.strictObject({ask:z.literal('reply'),url,id,body:body.min(1),token:z.uuid()}),
  z.strictObject({ask:z.literal('detail'),url,html:z.boolean()}),
  z.strictObject({ask:z.literal('create'),project,title,body,idea:z.boolean(),...consent}),
  z.strictObject({ask:z.literal('comment'),url,body,...consent}),
  z.strictObject({ask:z.literal('edit'),url,title,body,previous:body,was:z.string(),...consent}),
  z.strictObject({ask:z.literal('transfer'),url,project,...consent}),
  z.strictObject({ask:z.literal('relation'),url,kind:z.enum(['child','blocker']),other:url,remove:z.boolean(),...consent}),
  z.strictObject({ask:z.literal('look'), have}),
  z.strictObject({ask:z.literal('sync'), have, older:z.int().nonnegative()}),
  z.strictObject({ask:z.literal('task'), url, html:z.boolean()}),
  z.strictObject({ask:z.enum(['text','first','reopen','off','delete']), url}),
  z.strictObject({ask:z.literal('move'), url, to:z.string().min(1).max(1024)}),
  z.strictObject({ask:z.literal('done'), url, dropped:z.boolean().optional()}),
  z.strictObject({ask:z.literal('start'), url, agent:provider, instructions, worktree:z.literal(false).optional(), stranger:z.boolean().optional()}),
])


// Only the explicit choice may cross into the page. In automatic mode
// the panel uses the language of the viewer, including on remote devices.
export function panelLanguage(home,env=process.env) {
  const dir=env.TASK_KIT_CONFIG_DIR || join(env.XDG_CONFIG_HOME || join(home,'.config'),'task-kit')
  try {
    const {lang}=JSON.parse(readFileSync(join(dir,'config.json'),'utf8'))
    return lang==='ru'||lang==='en' ? lang : null
  } catch { return null }
}

export function createBridge(home,source=process.env) {
  const bin = join(home,'.local/bin')
  const program = join(bin,'task-kit')
  const env = {HOME:home, PATH:[bin,process.env.PATH,'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin'].filter(Boolean).join(delimiter)}
  for (const key of ['LANG','TMPDIR','USER','SSH_AUTH_SOCK','LOGNAME','XDG_CONFIG_HOME','XDG_CACHE_HOME','TASK_KIT_CONFIG_DIR','TASK_KIT_CACHE_DIR','TASK_KIT_GH']) {
    if (source[key]) env[key] = source[key]
  }
  const L = (en,ru) => (panelLanguage(home,env) ?? env.LANG)?.startsWith('ru') ? ru : en
  async function invoke(data) {
    try {
      const stdout = await new Promise((resolve,reject)=>{
        const child = execFile(program,['ask','-'],{env,cwd:home,timeout:300000,maxBuffer:16*1024*1024},
          (error,out)=>error ? reject(error) : resolve(out))
        child.stdin.on('error',reject)
        child.stdin.end(JSON.stringify(data))
      })
      const result = JSON.parse(stdout)
      if (result.agents) {
        result.agents = result.start === 'command' ? result.agents.filter(a => provider.safeParse(a.id).success) : []
      }
      return result
    } catch {
      // Process errors can contain private arguments and stderr.
      throw new Error(L('No response from task-kit. Check the installation.', 'Нет ответа от task-kit. Проверь установку.'))
    }
  }
  return async data => {
    const q = question.parse(data)
    if (q.ask==='locale') return {lang:panelLanguage(home,env)}
    if (q.ask === 'start') {
      const current = await invoke({ask:'look'})
      if (current.error) return current
      if (!current.agents?.some(a => a.id === q.agent))
        throw new Error(L('Check the launcher and provider in task-kit.', 'Проверь команду запуска и провайдера в task-kit.'))
    }
    return invoke(q)
  }
}

// Import historical coordinator markers once. A renamed thread keeps its
// binding, and a manual detach overrides the old title permanently.
export function linkThreads(rows, links) {
  const view = {}
  const rank = ['idle','broke off','new','working','asks the user']
  for (const row of rows) {
    if (!row.id || row.deletedAt != null || row.isArchived || row.archivedAt != null) continue
    const key = /^\[(job|home):([\w.-]+\/[\w.-]+)#(\d+)\]/i.exec(row.title ?? '')
    if (key && !Object.hasOwn(links,row.id)) {
      links[row.id] = {['https://github.com/'+key[2].toLowerCase()+'/issues/'+key[3]]: key[1].toLowerCase()}
    }
    for (const [url,role] of Object.entries(links[row.id] ?? {})) {
      if (role === 'off') continue
      const state = row.hasPendingInteraction ? 'asks the user' :
        ({active:'working',stopping:'working',starting:'new',pending:'new',error:'broke off'})[row.status] ?? 'idle'
      const group = view[url] ??= {state,items:[]}
      if (rank.indexOf(state)>rank.indexOf(group.state)) group.state=state
      group.items.push({id:row.id,role,state})
    }
  }
  return view
}

// A process timeout is ambiguous. Never retry a dispatch automatically,
// including after a plugin reload. Reconcile or clear the marker explicitly.
export function launchLock(db) {
  db.exec('CREATE TABLE IF NOT EXISTS launches (url TEXT PRIMARY KEY)')
  return {
    begin: url=>db.prepare('INSERT OR IGNORE INTO launches VALUES (?)').run(url).changes===1,
    pending: url=>Boolean(db.prepare('SELECT url FROM launches WHERE url=?').get(url)),
    clear: url=>db.prepare('DELETE FROM launches WHERE url=?').run(url)
  }
}

// Empty string means an attempt with no acknowledgement, null means
// immediate acceptance and a non-empty ID refers to the BB queue.
export function receipts(db) {
  db.exec('CREATE TABLE IF NOT EXISTS receipts (url TEXT, id TEXT, queue TEXT, PRIMARY KEY(url,id))')
  const write=db.prepare('INSERT OR REPLACE INTO receipts VALUES (?,?,?)')
  return {
    async send(url,id,dispatch) {
      write.run(url,id,'')
      const receipt=await dispatch()
      write.run(url,id,receipt.delivery==='queued' ? receipt.queueId || '' : null)
      return receipt
    },
    async state(url,id,list) {
      const row=db.prepare('SELECT queue FROM receipts WHERE url=? AND id=?').get(url,id)
      if (!row) return 'none'
      if (row.queue==='') return 'unknown'
      if (row.queue===null) return 'sent'
      // Absence can also mean cancellation.
      return (await list()).find(m=>m.id===row.queue)?.state??'check'
    }
  }
}
