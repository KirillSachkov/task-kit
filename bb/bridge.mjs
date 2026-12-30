import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { delimiter, join } from 'node:path'
import { z } from 'zod'

export function threadStates(rows) {
  const result = {}
  const priority = ['idle','broke off','new','working','asks the user']
  for (const row of rows) {
    if (row.deletedAt != null || row.isArchived || row.archivedAt != null) continue
    const key = /^\[(?:job|home):([\w.-]+\/[\w.-]+)#(\d+)\]/i.exec(row.title ?? '')
    if (!key) continue
    const url = ('https://github.com/' + key[1] + '/issues/' + key[2]).toLowerCase()
    const state = row.hasPendingInteraction ? 'asks the user' :
      ({active:'working',stopping:'working',starting:'new',pending:'new',error:'broke off'})[row.status] ?? 'idle'
    if (priority.indexOf(state) > priority.indexOf(result[url]?.state)) result[url] = {state}
  }
  return result
}

const url = z.string().regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/i)
const have = z.int().optional()
const provider = z.enum(['codex','claude'])
export const question = z.discriminatedUnion('ask', [
  z.strictObject({ask:z.literal('threads')}),
  z.strictObject({ask:z.literal('look'), have}),
  z.strictObject({ask:z.literal('sync'), have, older:z.int().nonnegative()}),
  z.strictObject({ask:z.literal('task'), url, html:z.boolean()}),
  z.strictObject({ask:z.enum(['text','first','reopen','off','delete']), url}),
  z.strictObject({ask:z.literal('move'), url, to:z.string().min(1).max(1024)}),
  z.strictObject({ask:z.literal('done'), url, dropped:z.boolean().optional()}),
  z.strictObject({ask:z.literal('start'), url, agent:provider, worktree:z.literal(false).optional(), stranger:z.boolean().optional()}),
])

const exec = promisify(execFile)
export function createBridge(home) {
  const bin = join(home,'.local/bin')
  const program = join(bin,'task-kit')
  const env = {HOME:home, PATH:[bin,process.env.PATH,'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin'].filter(Boolean).join(delimiter)}
  for (const key of ['LANG','TMPDIR','USER','SSH_AUTH_SOCK','LOGNAME','XDG_CONFIG_HOME','XDG_CACHE_HOME','TASK_KIT_CONFIG_DIR','TASK_KIT_CACHE_DIR','TASK_KIT_GH']) {
    if (process.env[key]) env[key] = process.env[key]
  }
  const L = (en,ru) => env.LANG?.startsWith('ru') ? ru : en
  async function invoke(data) {
    try {
      const {stdout} = await exec(program,['ask',JSON.stringify(data)],{env,cwd:home,timeout:300000,maxBuffer:16*1024*1024})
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
    if (q.ask === 'start') {
      const current = await invoke({ask:'look'})
      if (current.error) return current
      if (!current.agents?.some(a => a.id === q.agent))
        throw new Error(L('Check the launcher and provider in task-kit.', 'Проверь команду запуска и провайдера в task-kit.'))
    }
    return invoke(q)
  }
}
