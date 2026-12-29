import { homedir } from 'node:os'
import { defineRpcContract, type BbPluginApi } from '@get-bb/plugin-sdk'
import { z } from 'zod'
import { createBridge, question, threadStates } from './bridge.mjs'

export const rpcContract = defineRpcContract({
  request: {input:question, output:z.record(z.string(),z.unknown())},
})

export default function plugin(bb:BbPluginApi) {
  const run = createBridge(homedir())
  bb.rpc.register(rpcContract, {
    async request(data,context) {
      if (context.experimental_caller.kind !== 'client') throw new Error('BB client only')
      if (data.ask === 'threads') {
        const rows = []
        for (;;) {
          const page = await bb.sdk.threads.list({limit:200,offset:rows.length,includeHidden:true})
          rows.push(...page)
          if (page.length < 200) break
        }
        return threadStates(rows)
      }
      try {
        return await run(data)
      } catch (error) {
        if (error instanceof Error) return {error:error.message}
        throw error
      }
    },
  })
}
