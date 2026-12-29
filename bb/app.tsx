import { useEffect, useRef } from 'react'
import { definePluginApp, useRpc } from '@get-bb/plugin-sdk/app'
import type { rpcContract } from './server'
import page from './page.generated.js'
import { connectFrame } from './frame.js'

const lang = navigator.language.startsWith('ru') ? 'ru' : 'en'
const L = (en:string,ru:string) => lang === 'ru' ? ru : en
const title = L('Tasks','Задачи')

function Panel() {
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
          const result = await rpc.call('request',data)
          port?.postMessage({id,result})
        } catch {
          port?.postMessage({id,result:{error:L('No reply from BB. Check your connection and reload the panel.', 'Нет ответа от BB. Проверь подключение и обнови панель.')}})
        }
      }
    }
    window.addEventListener('message',handshake)
    const {body,css,js} = page
    const script = '(' + connectFrame.toString() + ')(' + JSON.stringify(key) + ');\n' + js
    element.srcdoc = '<!doctype html><html data-bb="true" lang="' + lang + '"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'nonce-' + key +
      '\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; base-uri \'none\'; form-action \'none\'">' +
      '<style>' + css + '</style></head><body>' + body + '<script type="module" nonce="' + key + '">' +
      script.replace(/<\/script/gi,'<\\/script') + '</script></body></html>'
    return ()=>{window.removeEventListener('message',handshake); port?.close()}
  },[rpc])
  return <iframe ref={frame} title={title} style={{width:'100%',height:'100%',border:0,display:'block'}}
    sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
    allow="clipboard-write"/>
}

export default definePluginApp(app=>{
  app.slots.navPanel({id:'tasks',title,icon:'ListTodo',path:'tasks',component:Panel})
})
