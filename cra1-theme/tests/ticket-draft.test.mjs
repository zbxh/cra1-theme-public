import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
const script=fs.readFileSync(new URL('../../public/clientarea/template/pc/cra1/js/ticket-assist.js',import.meta.url),'utf8')
function visit(storage,actor,mobile=false,identity=async()=>({data:{actor}})){
  const location=new URL('https://example.invalid/plugin/91/addTicket.htm'),events={},intervals=[]
  const ticketData={title:'',content:'',ticket_type_id:'',host_ids:mobile?'':[],attachment:[]}
  const form={ticketData,ticketType:[{id:4}],hostList:[{id:15}],fileList:[]}
  if(!mobile){
    form.selectHost=function(h){this.ticketData.host_ids=[h.id];this.ticketData.ticket_type_id=''}
    form.selectType=function(t){this.ticketData.ticket_type_id=t.id;this.currentStep=3}
  }
  const root=mobile?{_vnode:{component:{proxy:form}}}:{__vue__:form},buttons=[]
  root.querySelector=()=>null;root.before=node=>{node.isConnected=true}
  const document={readyState:'complete',addEventListener(){},removeEventListener(){},createElement(tag){
    const node={setAttribute(){},remove(){this.isConnected=false},appendChild(){},addEventListener(name,fn){this[name]=fn}}
    if(tag==='button')buttons.push(node)
    return node
  },querySelector(s){
    if(s.includes('script[src*="/ticket_premium/"]'))return {}
    if(s.startsWith('.template.add-ticket')&&!mobile||s==='#template.create-box'&&mobile)return root
    if(s==='.main-form'&&!mobile)return root
    return null
  }}
  const sessionStorage={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)}
  const window={location,addEventListener:(name,fn)=>(events[name]||=[]).push(fn),CRA1Shared:{Request:{getToken:()=>actor,request:identity}},
    createTicket:input=>Promise.resolve({data:{status:input.ok?200:400,data:input.ok?{id:93}:null}})}
  vm.runInNewContext(script,{window,document,location,URL,sessionStorage,setTimeout,clearTimeout,setInterval:fn=>(intervals.push(fn),intervals.length),clearInterval(){}})
  intervals.forEach(fn=>fn())
  return {ready:()=>new Promise(resolve=>setTimeout(resolve,0)),form,buttons,submit:ok=>window.createTicket({ok}),leave:()=>events.pagehide?.forEach(fn=>fn({persisted:false}))}
}
for(const mobile of [false,true])test((mobile?'phone':'desktop')+' drafts resume only for their actor and survive a failed submit',async()=>{
  const storage=new Map(),a=visit(storage,'7.7',mobile)
  await a.ready()
  Object.assign(a.form.ticketData,{title:'Example',content:'Body',ticket_type_id:4,host_ids:mobile?15:[15],attachment:['uploaded-image']})
  a.form.fileList=[{name:'example.png',save_name:'uploaded-image',status:'success'},{name:'pending.png',status:'uploading'}]
  a.leave()
  const other=visit(storage,'7.12',mobile);await other.ready()
  assert.equal(other.form.ticketData.title,'');other.leave()
  const restored=visit(storage,'7.7',mobile);await restored.ready()
  assert.equal(restored.form.ticketData.title,'Example');assert.equal(restored.form.ticketData.content,'Body')
  assert.equal(restored.form.ticketData.ticket_type_id,4);assert.equal(Number(restored.form.ticketData.host_ids),15)
  if(!mobile)assert.equal(restored.form.currentStep,3)
  assert.equal(restored.form.fileList[0].name,'example.png');assert.equal(restored.form.ticketData.attachment[0],'uploaded-image')
  restored.form.fileList.push({name:'pending.png',save_name:'finished',status:'success'});restored.form.ticketData.attachment.push('finished')
  await restored.submit(false);restored.leave();assert.equal(storage.size,1)
  assert.deepEqual(JSON.parse([...storage.values()][0]).pending,[])
  const last=visit(storage,'7.7',mobile);await last.ready();await last.submit(true);last.leave();assert.equal(storage.size,0)
})

const key='cra1.ticket.draft.7.7:/plugin/91/addTicket.htm:'
function existingDraft(){
  return new Map([[key,JSON.stringify({title:'草稿标题',content:'草稿正文',hosts:[15],category:4,
    attachment:[{id:'old-file',name:'old.png'}],pending:[],path:[]})]])
}

test('typing, choosing another product and uploading while identity loads take precedence',async()=>{
  const storage=existingDraft()
  let resolve
  const page=visit(storage,'7.7',false,()=>new Promise(done=>{resolve=done}))
  page.form.ticketData.content='正在输入的新正文'
  page.form.hostList.push({id:16});page.form.selectHost({id:16})
  page.form.fileList=[{name:'new.png',status:'uploading'}]
  resolve({data:{actor:'7.7'}});await page.ready()
  assert.equal(page.form.ticketData.title,'草稿标题')
  assert.equal(page.form.ticketData.content,'正在输入的新正文')
  assert.deepEqual(page.form.ticketData.host_ids,[16])
  assert.equal(page.form.ticketData.ticket_type_id,'')
  assert.equal(page.form.fileList[0].name,'new.png')
  page.leave()
  assert.equal(JSON.parse(storage.get(key)).content,'正在输入的新正文')
})

test('reload while options load preserves text edits and outstanding associations',async()=>{
  const storage=existingDraft(),page=visit(storage,'7.7')
  page.form.hostList=[];await page.ready()
  assert.equal(page.form.ticketData.content,'草稿正文')
  page.form.ticketData.title='修改后的标题';page.form.ticketData.content=''
  page.leave()
  const saved=JSON.parse(storage.get(key))
  assert.equal(saved.title,'修改后的标题');assert.equal(saved.content,'')
  assert.deepEqual(saved.hosts,[15]);assert.equal(saved.attachment[0].name,'old.png')
})

test('draft identity can be retried after a temporary failure without replacing current text',async()=>{
  const storage=existingDraft()
  let attempts=0
  const page=visit(storage,'7.7',true,async()=>{if(++attempts===1)throw Error('temporary error');return {data:{actor:'7.7'}}})
  await page.ready();page.form.ticketData.content='新正文'
  const retry=page.buttons.find(button=>button.textContent==='重试草稿')
  assert.ok(retry);retry.click();await page.ready()
  assert.equal(page.form.ticketData.content,'新正文');assert.equal(page.form.ticketData.title,'草稿标题')
  page.leave()
})

test('a confirmed submit while identity is pending clears the submitted account draft',async()=>{
  const storage=existingDraft()
  let resolve
  const page=visit(storage,'7.7',true,()=>new Promise(done=>{resolve=done}))
  await page.submit(true);resolve({data:{actor:'7.7'}});await page.ready()
  page.leave();assert.equal(storage.has(key),false)
})
