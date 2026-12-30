// Executed in an opaque sandbox. No access to BB's origin, cookies or storage.
export async function connectFrame(key,threadId,requested) {
  window.requestedIssue = requested
  window.currentThread = threadId
  const {port1,port2} = new MessageChannel()
  const pending = new Map()
  let sequence = 0
  port1.onmessage = ({data}) => {
    pending.get(data.id)?.(data.result)
    pending.delete(data.id)
  }
  parent.postMessage({key},'*',[port2])
  function request(data) {
    return new Promise(resolve => {
      const id = ++sequence
      pending.set(id,resolve)
      port1.postMessage({id,data})
    })
  }
  window.fetch = async (url,options) => {
    if (url !== '/ask' || options.method !== 'POST') return Response.error()
    return Response.json(await request(JSON.parse(options.body)))
  }
  // Relative links in srcdoc resolve against BB's URL. Stay in this document.
  document.addEventListener('click', event => {
    const href = event.target.closest?.('a')?.getAttribute('href')
    if (!href?.startsWith('#/task/')) return
    event.preventDefault()
    location.hash = href
  })
  const {lang}=await request({ask:'locale'})
  if (lang==='ru'||lang==='en') document.documentElement.lang=lang
}
