import { useEffect, useRef } from 'react'
import { definePluginApp, useRpc, useBbNavigate, experimental_useAppPanel } from '@get-bb/plugin-sdk/app'
import type { rpcContract } from './server'
import page from './page.generated.js'
import { connectFrame } from './frame.js'

// BB registers the navigation label synchronously, before RPC is available.
const viewer = navigator.language.startsWith('ru') ? 'ru' : 'en'
const lang = page.lang ?? viewer
const L = (en:string,ru:string) => lang === 'ru' ? ru : en
const title = L('Tasks','Задачи')

function Panel({threadId,params}:{threadId?:string,params?:unknown}) {
  const requested = typeof params==='string' && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/.test(params) ? params : null
  const navigate = useBbNavigate()
  const nav = useRef(navigate)
  nav.current = navigate
  const frame = useRef<HTMLIFrameElement>(null)
  const rpc = useRpc<typeof rpcContract>()
  useEffect(()=>{
    const element = frame.current!
    const key = crypto.randomUUID()
    let port: MessagePort | undefined
    function handshake(e:MessageEvent) {
      if (port || e.source !== element.contentWindow || e.data?.key !== key || !e.ports[0]) return
      port = e.ports[0]
      port.onmessage = async ({data:{id,data}})=>{
        try {
          if (data.ask==='openThread' && /^thr_[a-z0-9_-]+$/i.test(data.id)) {
            nav.current.toThread(data.id)
            port?.postMessage({id,result:{ok:true}})
            return
          }
          const result = await rpc.call('request',data)
          port?.postMessage({id,result})
        } catch {
          port?.postMessage({id,result:{error:L('No reply from BB. Check your connection and reload the panel.', 'Нет ответа от BB. Проверь подключение и обнови панель.')}})
        }
      }
    }
    window.addEventListener('message',handshake)
    const {body,css,js} = page
    const script = 'await (' + connectFrame.toString() + ')(' + JSON.stringify(key) + ',' + JSON.stringify(threadId??null) + ',' + JSON.stringify(requested) + ');\n' + js
    element.srcdoc = '<!doctype html><html data-bb="true" lang="' + viewer + '"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'nonce-' + key +
      '\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; base-uri \'none\'; form-action \'none\'">' +
      '<style>' + css + '</style></head><body>' + body + '<script type="module" nonce="' + key + '">' +
      script.replace(/<\/script/gi,'<\\/script') + '</script></body></html>'
    return ()=>{window.removeEventListener('message',handshake); port?.close()}
  },[rpc,threadId,requested])
  return <iframe ref={frame} title={title} style={{width:'100%',height:'100%',border:0,display:'block'}}
    sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox"
    allow="clipboard-write"/>
}

export default definePluginApp(app=>{
  app.slots.messageDirective({id:'task-kit',component:({attributes,source})=>{
    const panel=experimental_useAppPanel()
    const match=/^([\w.-]+)\/([\w.-]+)#(\d+)$/.exec(attributes.issue??'')
    if (!match) return <code>{source}</code>
    const url='https://github.com/'+match[1]+'/'+match[2]+'/issues/'+match[3]
    return <button type="button" onClick={()=>panel.openTab({
      tab:{context:{kind:'thread'},id:'issue',availability:'action'},params:url
    })}>{title} · {match[0]} ↗</button>
  }})
  app.slots.experimental_tab({context:{kind:'thread'},availability:'action',id:'issue',title,
    icon:'ListTodo',layout:'flush',component:Panel})
  app.slots.navPanel({id:'tasks',title,icon:'ListTodo',path:'tasks',component:()=> <Panel/>})
})
