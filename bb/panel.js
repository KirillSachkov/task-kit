// BB-only controls. The page owns its navigation and optimistic board;
// modal drafts live outside its refreshable task and list nodes.
window.taskKitPanel = ({state,taskList,decision,L,el,popup,draw,change,again,decided,copyFor,ask,view,go,render,rows,live,say,trouble,load,threads,take,threadFor}) => {
  const current = window.currentThread
  const by = id => document.getElementById(id)
  const button = (label,onclick,kind='plain') => el('button.'+kind,{type:'button',onclick},label)
  const input = (value='',attrs={}) => el('input',{value,...attrs})
  const area = (value='') => el('textarea',{rows:5,maxlength:65536},value)
  const field = (name,control) => el('label.control',{},name,control)
  const select = (options,value,onchange) => el('select',{onchange},options.map(([id,label])=>el('option',{value:id,selected:id===value},label)))
  const check = (name,box) => el('label.tick',{},box,name)
  const read = f => async () => {try {await f()} catch(e) {say(e.message)}}
  const link = (href,label) => el('a',{href,target:'_blank',rel:'noreferrer'},label)
  const group = (...kids) => el('div.acts',{},...kids)
  let preferences={profiles:[],folders:[]}
  const save = async value => { preferences=await ask('preferences',{value}); render() }
  const projects = () => state.m.projects.map(p=>[p.repo,p.name+' · '+p.repo])
  const folder = repo => preferences.folders.find(f=>f.repo===repo)?.name ?? L('Projects','Проекты')
  const projectPicker = repo => select(projects(),repo)
  const success = L('Saved','Сохранено')

  function dialog(title,content,action,submit) {
    const error=el('div.bad',{role:'alert'})
    const ok=button(action,async()=>{
      if (ok.disabled) return
      ok.disabled=true
      cancel.disabled=true
      error.textContent=''
      try {
        const message=await submit()
        box.close()
        if (message) say(message)
      } catch(e) {
        error.textContent=e.message.includes('--public') ? L('Check the public posting box to confirm','Проверь данные и подтверди публикацию флажком') : e.message
      } finally { ok.disabled=cancel.disabled=false }
    },'main')
    const cancel=button(L('Cancel','Отмена'),()=>box.close())
    const box=el('dialog.editor',{onclose:()=>box.remove(),oncancel:e=>{if(ok.disabled)e.preventDefault()}},
      el('h2',{},title),content,error,group(cancel,ok))
    document.body.append(box)
    box.showModal()
    return box
  }

  async function refresh(url) {
    state.kept.clear()
    take(await ask('look'))
    if (url && state.url!==url) go(url)()
    else if (url) await load(url)
  }

  function publish(action,items,make) {
    const consent=input('',{type:'checkbox'})
    const note=check(L('I checked the text and allow public posting if the repository is public',
      'Текст проверен. Разрешаю публикацию, если репозиторий открыт'),consent)
    for (const item of items) {
      item.addEventListener('input',()=>{consent.checked=false})
    }
    dialog(action,[...items,note],L('Save on GitHub','Сохранить на GitHub'),async()=>{
      const {ask:op,...data}=make()
      const result=await ask(op,{...data,public:consent.checked})
      // A failed refresh must never invite a second submission.
      try { await refresh(result.url) } catch(e){trouble(e.message)}
      return success
    })
  }
  function editor(whole) {
    const t=whole?.task
    const target=projectPicker(state.view==='project'?state.repo:state.m.projects.find(p=>p.name===state.only)?.repo)
    const title=input(t?.title,{maxlength:256})
    const body=area(whole?.raw)
    const idea=input('',{type:'checkbox',checked:true})
    publish(t?L('Edit','Изменить')+' · '+t.repo+'#'+t.number:L('New task','Новая задача'),[
      ...(t?[]:[field(L('Project','Проект'),target)]),
      field(L('Title','Название'),title),field(L('Description · Markdown','Описание · Markdown'),body),
      ...(t?[]:[check(L('Save as idea','Сохранить как идею'),idea)])
    ],()=>t?{ask:'edit',url:t.url,title:title.value,body:body.value,previous:whole.raw,was:t.title}:
      {ask:'create',project:target.value,title:title.value,body:body.value,idea:idea.checked})
  }
  function comment(t) {
    const body=area()
    publish('GitHub · '+t.repo+'#'+t.number,[field(L('Post a comment without starting work','Опубликовать комментарий без запуска работы'),body)],
      ()=>({ask:'comment',url:t.url,body:body.value}))
  }
  function transfer(t) {
    const target=projectPicker(t.repo)
    publish(L('Transfer','Перенести')+' · '+t.repo+'#'+t.number,[field(L('Destination including all comments','Куда перенести вместе со всеми комментариями'),target)],
      ()=>({ask:'transfer',url:t.url,project:target.value}))
  }
  function relation(t,kind,remove) {
    const options=state.m.tasks.filter(k=>k.url!==t.url).map(k=>[k.url,k.ref+' · '+k.title])
    const target=select(remove?[[remove.url,remove.title]]:options)
    const name=kind==='child'?L('Subtask','Подзадача'):L('Blocked by','Зависит от')
    publish((remove?L('Unlink','Отвязать'):L('Link','Связать'))+' · '+t.repo+'#'+t.number,[field(name,target)],
      ()=>({ask:'relation',url:t.url,kind,other:target.value,remove:Boolean(remove)}))
  }

  function folders() {
    const project=projectPicker(state.repo)
    const value=()=>preferences.folders.find(f=>f.repo===project.value)?.name ?? ''
    const name=input(value(),{maxlength:80,placeholder:L('Leave empty to ungroup','Очисти, чтобы убрать из папки')})
    project.onchange=()=>{name.value=value()}
    dialog(L('Group projects','Группировка проектов'),[field(L('Project','Проект'),project),field(L('Folder in BB','Папка в BB'),name)],L('Save','Сохранить'),async()=>{
      const folders=preferences.folders.filter(f=>f.repo!==project.value)
      if(name.value.trim()) folders.push({repo:project.value,name:name.value.trim()})
      await save({...preferences,folders})
    })
  }
  function dispatch(t) {
    const profiles=preferences.profiles
    const agent=select(state.m.agents.map(a=>[a.id,a.name]),state.m.agent)
    const instructions=area()
    instructions.rows=2
    instructions.placeholder=L('Optional. For example, start with a plan.','Необязательно. Например, сначала покажи план.')
    instructions.maxLength=4000
    const privateText=el('span')
    const updatePreview=()=>{privateText.textContent=instructions.value?'\n\n'+instructions.value:''}
    instructions.oninput=updatePreview
    const name=input('',{maxlength:60})
    const preset=select([['',L('Custom','Вручную')],...profiles.map(p=>[p.name,p.name])])
    preset.onchange=()=>{
      const p=preferences.profiles.find(p=>p.name===preset.value)
      name.value=p?.name ?? ''
      instructions.value=p?.instructions ?? ''
      updatePreview()
      agent.value=p?.agent ?? state.m.agents[0].id
    }
    const saveProfile=button(L('Save profile','Сохранить профиль'),read(async()=>{
      if(!name.value.trim() || !agent.value) throw Error(L('Name the profile and select a provider','Назови профиль и выбери исполнителя'))
      const p={name:name.value.trim(),agent:agent.value,instructions:instructions.value}
      await save({...preferences,profiles:[...preferences.profiles.filter(x=>x.name!==p.name),p]})
      if(!Array.from(preset.options).some(o=>o.value===p.name)) preset.add(new Option(p.name,p.name))
      preset.value=p.name
      saveProfile.textContent=success
    }))
    const remove=button(L('Remove profile','Удалить профиль'),read(async()=>{
      if(!preset.value) return
      await save({...preferences,profiles:preferences.profiles.filter(x=>x.name!==preset.value)})
      preset.remove(preset.selectedIndex)
      preset.value=''
      preset.onchange()
    }))
    const sure=input('',{type:'checkbox'})
    const brief=el('span',{},L('Loading…','Загрузка…'))
    const preview=el('pre',{},brief,privateText)
    ask('text',{url:t.url}).then(r=>brief.textContent=r.text).catch(e=>preview.textContent=e.message)
    const settings=el('details',{},el('summary',{},L('Profiles and settings','Профили и настройки')),
      field(L('Profile','Профиль'),preset),field(L('Profile name','Название профиля'),name),
      group(saveProfile,remove),el('small',{},L('The launcher sets model, effort, permissions and workspace.',
        'Модель, глубину рассуждений, права и рабочую папку задаёт команда запуска.')))
    const taskName=t.repo+'#'+t.number
    dialog(L('Assign to an agent','Поручить агенту'),[
      el('div.assignment',{},el('small',{},taskName),el('strong',{},t.title)),
      field(L('Agent','Исполнитель'),agent),
      field(L('Private instructions','Уточнение для агента'),instructions),
      el('small',{},L('The agent will start work in a new chat. Your note stays out of GitHub.',
        'Агент начнёт работу в новом чате. Уточнение не попадёт в GitHub.')),
      settings,
      el('details',{},el('summary',{},L('View assignment','Что получит агент')),preview),
      t.stranger && check(L('I have read this outside request and approve it','Я прочитал запрос стороннего автора и разрешаю запуск'),sure)
    ],L('Start work','Запустить'),async()=>{
      if (!agent.value || (t.stranger&&!sure.checked)) throw Error(L('Check the provider and author','Проверь исполнителя и автора'))
      let result
      try {
        result=await ask('start',{url:t.url,agent:agent.value,instructions:instructions.value,stranger:sure.checked})
      } finally {
        if(state.url===t.url) await load(t.url)
      }
      take(result)
      await threads()
      return result.thread?L('Task assigned','Задача передана'):L('Launcher finished. Check the thread.','Команда выполнена. Проверь чат.')
    })
  }

  function bind(t,id,remove) {
    const thread=input(id ?? '',{placeholder:'thr_…',readonly:Boolean(id)})
    dialog(remove?L('Unlink chat','Отвязать чат'):L('Link a chat','Связать с чатом'),
      [el('b',{},t.title),field(L('Chat ID','Идентификатор чата'),thread)],remove?L('Detach','Отвязать'):L('Attach','Привязать'),async()=>{
        await ask('link',{url:t.url,id:thread.value.trim(),remove})
        await threads()
      })
  }
  function message(t,item) {
    const body=area()
    let token=crypto.randomUUID()
    body.oninput=()=>{token=crypto.randomUUID()}
    dialog(L('Reply in BB','Ответить в BB'),[el('b',{},t.title),el('code',{},item.id),
      field(L('Private message · may resume work','Личное сообщение · может возобновить работу'),body)],
      L('Send privately','Отправить лично'),async()=>{
        const result=await ask('reply',{id:item.id,url:t.url,body:body.value.trim(),token})
        await threads()
        return result.delivery==='queued'?L('Queued in BB','В очереди BB'):L('Sent to BB','Отправлено в BB')
      })
  }
  function checkDelivery(t,id) {
    return read(async()=>{
      const {state:status}=await ask('receipt',{url:t.url,id})
      const statusText={
        unknown:L('No confirmation. Check the thread before retrying','Нет подтверждения. Проверь чат перед повтором'),
        none:L('No reply from this card yet','Из этой карточки пока не отвечали'),
        sent:L('BB accepted the message','BB принял сообщение'),
        failed_exhausted:L('Failed. Open the thread','Ошибка отправки. Открой чат'),
        failed_retrying:L('BB is retrying','BB повторяет отправку'),
        check:L('No longer queued. Check the thread','Сообщение вышло из очереди. Проверь чат')
      }
      say(statusText[status]??L('Queued in BB','В очереди BB'))
    })
  }
  // Use the same popover as the board. Close it before opening a dialog.
  const option=(label,action,glyph)=>el('button',{role:'menuitem',onclick:()=>{
    by('menu').hidePopover()
    action()
  }},el('span.glyph',{},glyph && draw(glyph)),el('span',{},label))
  const more=(label,options,compact=false)=>el('button.'+(compact?'icon':'plain'),{
    'aria-label':label,'aria-haspopup':'menu',title:label,onclick:e=>{
      const r=e.currentTarget.getBoundingClientRect()
      popup(options(),r.left,r.bottom+4)
    }
  },compact?draw('more'):[label,draw('down')])

  function team(t,items) {
    const role={home:L('Coordinator','Координатор'),job:L('Agent','Исполнитель'),manual:L('Linked chat','Связанный чат')}
    return items.map(i=>el('div.person',{},
      el('div.identity',{title:i.id},el('strong',{},role[i.role]),live(i)),
      button(L('Open chat ↗','Открыть чат ↗'),read(()=>ask('openThread',{id:i.id})),'jump'),
      i.state!=='asks the user' && button(L('Reply','Ответить'),()=>message(t,i)),
      more(L('Chat options','Действия с чатом')+' · '+i.id,()=>[
        option(L('Check delivery','Проверить доставку'),checkDelivery(t,i.id),'check'),
        option(L('Unlink chat','Отвязать чат'),()=>bind(t,i.id,true),'minus')
      ],true)))
  }

  function upload(t) {
    const file=input('',{type:'file'})
    dialog(L('Attach in BB','Прикрепить в BB'),[field(L('Private copy · up to 2 MB','Локальная копия · до 2 МБ'),file)],
      L('Attach','Прикрепить'),async()=>{
        const f=file.files[0]
        if(!f || f.size>2097152) throw Error(L('Choose a file up to 2 MB','Выбери файл до 2 МБ'))
        const reader=new FileReader()
        const bytes=await new Promise((resolve,reject)=>{
          reader.onload=()=>resolve(reader.result.split(',')[1])
          reader.onerror=()=>reject(reader.error)
          reader.readAsDataURL(f)
        })
        await ask('upload',{url:t.url,name:f.name,bytes})
        await load(t.url)
        return success
      })
  }
  function fileRow(t,f) {
    const info={url:t.url,file:f.file}
    const download=read(async()=>{
      const {bytes}=await ask('download',info)
      const blob=new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:'application/octet-stream'})
      const href=URL.createObjectURL(blob)
      el('a',{href,download:f.name}).click()
      setTimeout(()=>URL.revokeObjectURL(href),30000)
    })
    return group(button(f.name+' ↓',download,'jump'),el('small',{},Math.ceil(f.size/1024)+L(' KB',' КБ')),
      button('×',()=>dialog(L('Remove local copy?','Удалить локальную копию?'),f.name,L('Remove','Удалить'),async()=>{
        await ask('forget',info)
        await load(t.url)
      }),'detach'))
  }
  function actions(t,whole,thread) {
    if(!whole) return [el('small',{},L('Loading details…','Загружаю подробности…'))]
    const task=whole.task
    const items=thread?.items ?? []
    const connected=items.some(i=>i.id===current)
    const blocked=(whole.blockedBy??[]).some(k=>k.state!=='CLOSED') || whole.count>whole.blockedBy?.length
    const waiting=state.m.columns.find(c=>c.name===task.column)?.role==='waiting'
    const last=decision(whole.comments)
    const notice=el('div.notice')
    if(waiting && last) {
      const doc=new DOMParser().parseFromString(last.text,'text/html')
      notice.append(el('strong',{},L('Waiting for you','Ждёт тебя')+' · @'+last.author),el('div',{},doc.body.textContent.slice(0,600)))
    }
    const related=(list,kind)=>list.map(u=>el('div.related',{},
      button((u.state==='CLOSED'?'✓ ':'')+u.title,go(u.url),'jump'),
      kind && button(L('Unlink','Отвязать'),()=>relation(task,kind,u),'detach')))
    const links=new Set()
    for(const text of [whole.raw,...whole.comments.map(c=>c.text)]) {
      for(const url of text.match(/https?:\/\/[^\s<>"')]+/g)??[]) links.add(url)
    }
    const files=whole.files??[]
    const prs=whole.changes??[]
    const promote=decided(t,state.m)
    const menu=more(L('More','Ещё'),()=>[
      option(L('Edit task','Изменить задачу'),()=>editor(whole),'edit'),
      promote && option(L(`Move to “${promote}”`,`Перенести в «${promote}»`),()=>change(t,'move',{to:promote}),'up'),
      option(L('Comment on GitHub','Комментарий на GitHub'),()=>comment(task),'chat'),
      option(L('Copy assignment','Скопировать поручение'),()=>copyFor(t.url),'copy'),
      el('hr'),
      !connected && option(current?L('Link this chat','Связать с этим чатом'):L('Link a chat','Связать с чатом'),()=>bind(task,current,false),'link'),
      option(L('Add a file','Прикрепить файл'),()=>upload(task),'file'),
      option(L('Add a subtask','Добавить подзадачу'),()=>relation(task,'child'),'plus'),
      option(L('Add a blocker','Добавить зависимость'),()=>relation(task,'blocker'),'plus'),
      el('hr'),
      option(L('Transfer to another project','Перенести в другой проект'),()=>transfer(task),'right'),
      t.open && option(L('Complete task','Завершить задачу'),()=>change(t,'done'),'check')
    ])
    const total=whole.blockedBy.length+whole.blocking.length+whole.under.length
    const results=links.size+files.length+prs.length
    return [
      waiting && last && notice,
      blocked && el('div.blocked',{},L('Resolve dependencies before starting','Сначала заверши задачи, от которых зависит запуск')),
      ...team(task,items),
      group(
        !t.open && button(L('Reopen task','Открыть снова'),()=>change(t,...again(t,state.m))),
        whole.pendingLaunch && !items.length && button(L('Check previous launch','Проверить прошлый запуск'),()=>{
          dialog(L('Already started?','Поручение уже передано?'),
            L('Check BB. Attach the thread if it exists. Only unlock if there is no active assignment.',
              'Проверь BB. Если чат есть, привяжи его. Снимай блокировку только при отсутствии поручения.'),
            L('Checked, unlock','Проверил, разблокировать'),async()=>{
              await ask('clearLaunch',{url:task.url})
              await load(task.url)
            })
        }),
        t.open && !whole.pendingLaunch && !items.length && !blocked && (state.m.agents.length?
          button([draw('play'),L('Assign to an agent','Поручить агенту')],()=>dispatch(task),'main'):
          el('small',{},L('Configure the launcher to delegate','Для запуска настрой команду'))),
      menu),
      el('div.meta',{},[whole.priority,whole.due,...task.who.map(x=>'@'+x)].filter(Boolean).join(' · ')),
      (total>0 || blocked) && el('details.section',{open:blocked},el('summary',{},L('Relationships','Связи')+' · '+total),
        el('b',{},L('Blocked by','Зависит от')),related(whole.blockedBy,'blocker'),
        el('b',{},L('Blocks','Блокирует')),related(whole.blocking),
        el('b',{},L('Subtasks','Подзадачи')),related(whole.under,'child'),
        group(button(L('+ Blocker','+ Зависимость'),()=>relation(task,'blocker')),button(L('+ Subtask','+ Подзадача'),()=>relation(task,'child')))),
      results>0 && el('details.section',{},el('summary',{},L('Results & files','Результаты и файлы')+' · '+results),
        prs.map(p=>link(p.url,[p.state,p.checks,p.title].filter(Boolean).join(' · '))),[...links].map(url=>link(url,url)),
        files.map(f=>fileRow(task,f)),button(L('+ Local file','+ Локальный файл'),()=>upload(task)))
    ]
  }

  const order=select([['queue',L('Queue','Очередь')],['date',L('Recently updated','Сначала свежие')],['title',L('Title','Название')]],'queue',render)
  const filter=select([['all',L('All tasks','Все задачи')],['open',L('Open','Открытые')],['work',L('With chats','С чатами')],['wait',L('Waiting for me','Ждёт меня')]],'all',render)
  const bar=el('div.tools',{},filter,order,button(L('Folders','Папки'),folders))
  by('filter').after(bar)
  const add=button(L('+ New task','+ Задача'),()=>editor(),'main')
  by('top').append(add)
  by('views').prepend(el('button',{role:'tab','data-view':'list',onclick:view('list')},L('List','Список')))
  const folded=new Set()
  function list(m) {
    const tasks=taskList(m,state.words,filter.value,order.value,state.threads)
    const groups=new Map()
    for(const t of tasks) {
      const key=folder(t.repo)
      if(!groups.has(key)) groups.set(key,new Map())
      const projects=groups.get(key)
      if(!projects.has(t.repo)) projects.set(t.repo,[])
      projects.get(t.repo).push({task:t,depth:0})
    }
    function section(key,title,children) {
      const details=el('details.tree',{open:!folded.has(key)},el('summary',{},title),children)
      details.ontoggle=()=>details.open?folded.delete(key):folded.add(key)
      return details
    }
    return el('div.grouped',{},!tasks.length && el('div.empty',{},L('Nothing found','Ничего не найдено')),
      [...groups].map(([name,repos])=>section('folder:'+name,name,
        [...repos].map(([repo,tasks])=>section(repo,repo+' · '+tasks.length,rows(tasks,{column:true}))))))
  }
  async function ready() {
    try {
      preferences=await ask('preferences')
      if(window.requestedIssue) go(window.requestedIssue)()
      else if(current){
        await threads()
        const first=Object.entries(state.threads).find(([,v])=>v.items?.some(i=>i.id===current))
        if(first && !state.url) go(state.m?.tasks.find(t=>t.url.toLowerCase()===first[0])?.url ?? first[0])()
      }
      render()
    } catch(e){ trouble(e.message) }
  }
  function toolbar(m) {
    bar.hidden=!m || state.view!=='list'
    add.disabled=!m?.projects.length
  }
  return {actions,toolbar,list,ready}
}
