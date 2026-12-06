import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
const code=fs.readFileSync(new URL('../../public/cra1-shared/src/checkout.js',import.meta.url),'utf8')
const payload={product_id:3,config_options:{cycle:7},qty:1}
const reply=id=>({data:{status:200,data:{order_id:id}}})
function fixture(records=new Map(),id=2,locks=true){
 const token='h.'+Buffer.from(JSON.stringify({info:{id}})).toString('base64')+'.s'
 const window={setTimeout,atob,navigator:locks?{locks:{request:(_key,run)=>run()}}:{},localStorage:{getItem:k=>records.get(k)||null,setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)},CRA1Shared:{CheckoutHash:v=>createHash('sha256').update(v).digest('hex'),Request:{getToken:()=>token,request:async()=>({status:200,data:{order:{id:7,status:'Unpaid'}}})}}}
 vm.runInNewContext(code,{window})
 return {submit:window.CRA1Shared.Checkout.submit,records,window}
}
test('a lost reply stays blocked after a fresh document and does not store payload or credentials',async()=>{
 const a=fixture();let calls=0
 await assert.rejects(a.submit('product',payload,async()=>{calls++;throw Error('lost')},{intent:'visit1'}))
 const b=fixture(a.records)
 await assert.rejects(b.submit('product',payload,async()=>{calls++;return reply(8)},{intent:'visit1'}),{code:'CHECKOUT_UNCERTAIN'})
 assert.equal(calls,1)
 assert.equal([...a.records.values()].join('').includes('config_options'),false)
})
test('created order survives navigation failure and refresh; an unpaid order is reused across new selections',async()=>{
 const a=fixture();let calls=0;const send=async()=>{calls++;return reply(7)}
 await a.submit('product',payload,send,{intent:'visit1'})
 const b=fixture(a.records)
 assert.equal((await b.submit('product',payload,send,{intent:'visit1'})).data.data.order_id,7)
 assert.equal((await b.submit('product',payload,send,{intent:'visit2'})).data.data.order_id,7)
 assert.equal(calls,1)
 b.window.CRA1Shared.Request.request=async()=>({status:200,data:{order:{id:7,status:'Paid'}}})
 await b.submit('product',payload,send,{intent:'visit2'});assert.equal(calls,2)
})
test('definite rejection can be corrected, malformed and server responses remain uncertain',async()=>{
 for(const rejected of [{data:{status:400}}, {response:{data:{status:422},status:200}}, {status:401}]){
  const a=fixture();await assert.rejects(a.submit('product',payload,async()=>{throw rejected},{intent:'a'}))
  assert.equal((await a.submit('product',payload,async()=>reply(9),{intent:'a'})).data.data.order_id,9)
 }
 for(const rejected of [{code:'BAD_RESPONSE',status:400},{data:{status:503}}, {code:'NETWORK'}]){
  const a=fixture();await assert.rejects(a.submit('product',payload,async()=>{throw rejected},{intent:'a'}))
  await assert.rejects(a.submit('product',payload,async()=>reply(9),{intent:'a'}),{code:'CHECKOUT_UNCERTAIN'})
 }
})
test('accounts and changed cart contents use separate receipts even when position zero is reused',async()=>{
 const a=fixture();await a.submit('cart',{positions:[0]},async()=>reply(7),{intent:'a',identity:[payload]})
 const changed={...payload,product_id:4}
 assert.equal((await a.submit('cart',{positions:[0]},async()=>reply(8),{intent:'b',identity:[changed]})).data.data.order_id,8)
 const b=fixture(a.records,3)
 assert.equal((await b.submit('cart',{positions:[0]},async()=>reply(9),{intent:'a',identity:[payload]})).data.data.order_id,9)
})
test('without Web Locks, two tabs cannot submit the same checkout concurrently',async()=>{
 const records=new Map(),a=fixture(records,2,false),b=fixture(records,2,false);let calls=0
 const send=async()=>{calls++;return reply(7)}
 const results=await Promise.allSettled([a.submit('product',payload,send,{intent:'a'}),b.submit('product',payload,send,{intent:'b'})])
 assert.equal(calls,1);assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
})
test('blocked browser storage stops the business request before it leaves the page',async()=>{
 const a=fixture();let calls=0;a.window.localStorage.setItem=()=>{throw Error('storage blocked')}
 await assert.rejects(a.submit('product',payload,async()=>{calls++;return reply(8)}))
  assert.equal(calls,0)
})
test('an interrupted document remains blocked, while a later deliberate selection can start after the request window',async()=>{
 const records=new Map(),a=fixture(records);let release
 const pending=a.submit('product',payload,()=>new Promise(r=>release=r),{intent:'old'})
 const b=fixture(records)
 await assert.rejects(b.submit('product',payload,async()=>reply(8),{intent:'new'}),{code:'CHECKOUT_UNCERTAIN'})
 for(const[key,value]of records){const r=JSON.parse(value);r.startedAt-=121000;records.set(key,JSON.stringify(r))}
 await assert.rejects(b.submit('product',payload,async()=>reply(8),{intent:'old'}),{code:'CHECKOUT_UNCERTAIN'})
 assert.equal((await b.submit('product',payload,async()=>reply(8),{intent:'new'})).data.data.order_id,8)
 release(reply(7));await pending
 b.window.CRA1Shared.Request.request=async path=>({status:200,data:{order:{id:Number(path.split('/').pop()),status:'Unpaid'}}})
 assert.equal((await b.submit('product',payload,async()=>reply(9),{intent:'new'})).data.data.order_id,8)
 assert.equal((await b.submit('product',payload,async()=>reply(9),{intent:'third'})).data.data.order_id,8)
 assert.equal(JSON.parse(records.get([...records.keys()].find(k=>k.endsWith(':old')))).orderId,7)
})
for(const kind of ['product','cart'])for(const revisit of ['same','fresh'])test(`${kind}: deleting a created order allows ${revisit} checkout without leaving a stale receipt`,async()=>{
 const a=fixture();let calls=0
 const send=async()=>reply(++calls===1?7:8),opts=intent=>({intent,identity:[payload]})
 await a.submit(kind,payload,send,opts('first'))
 const b=fixture(a.records)
 b.window.CRA1Shared.Request.request=async()=>({status:200,data:{order:{}}})
 assert.equal((await b.submit(kind,payload,send,opts(revisit==='same'?'first':'second'))).data.data.order_id,8)
 b.window.CRA1Shared.Request.request=async()=>({status:200,data:{order:{id:8,status:'Unpaid'}}})
 assert.equal((await b.submit(kind,payload,send,opts('first'))).data.data.order_id,8)
 assert.equal((await b.submit(kind,payload,send,opts('third'))).data.data.order_id,8)
 assert.equal(calls,2)
})
test('order lookup failures preserve the created receipt and recover on retry without sending a second purchase',async()=>{
 for(const result of [()=>{throw {status:401}},()=>{throw {status:403}},()=>{throw {code:'NETWORK'}},()=>({status:503,data:{order:{}}}),()=>({status:200,data:{}}),()=>({status:200,data:{order:[]}}),()=>({status:200,data:{order:{id:8,status:'Unpaid'}}})]){
  const a=fixture();let calls=0;const send=async()=>{calls++;return reply(7)}
  await a.submit('product',payload,send,{intent:'first'})
  const before=JSON.stringify([...a.records]);a.window.CRA1Shared.Request.request=async()=>result()
  await assert.rejects(a.submit('product',payload,send,{intent:'second'}),{code:'CHECKOUT_LOOKUP_FAILED'})
  assert.equal(JSON.stringify([...a.records]),before);assert.equal(calls,1)
  a.window.CRA1Shared.Request.request=async()=>({status:200,data:{order:{id:7,status:'Unpaid'}}})
  assert.equal((await a.submit('product',payload,send,{intent:'second'})).data.data.order_id,7);assert.equal(calls,1)
 }
})
test('finished orders permit a new selection while an old paid visit continues its own order',async()=>{
 for(const status of ['Paid','Cancelled','Refunded']){
  const a=fixture();let calls=0;const send=async()=>reply(++calls===1?7:8)
  await a.submit('cart',payload,send,{intent:'first'})
  a.window.CRA1Shared.Request.request=async path=>({status:200,data:{order:{id:Number(path.split('/').pop()),status:path.endsWith('/7')?status:'Unpaid'}}})
  assert.equal((await a.submit('cart',payload,send,{intent:'second'})).data.data.order_id,8)
  assert.equal((await a.submit('cart',payload,send,{intent:'first'})).data.data.order_id,7)
  assert.equal((await a.submit('cart',payload,send,{intent:'third'})).data.data.order_id,8);assert.equal(calls,2)
 }
})
test('a deleted older visit cannot erase a newer unpaid order stored under the same product',async()=>{
 const a=fixture();let calls=0;const send=async()=>reply(++calls===1?7:8)
 await a.submit('product',payload,send,{intent:'first'})
 a.window.CRA1Shared.Request.request=async path=>({status:200,data:{order:{id:Number(path.split('/').pop()),status:path.endsWith('/7')?'Paid':'Unpaid'}}})
 await a.submit('product',payload,send,{intent:'second'})
 a.window.CRA1Shared.Request.request=async path=>({status:200,data:{order:path.endsWith('/7')?{}:{id:8,status:'Unpaid'}}})
 assert.equal((await a.submit('product',payload,send,{intent:'first'})).data.data.order_id,8)
 assert.equal((await a.submit('product',payload,send,{intent:'third'})).data.data.order_id,8);assert.equal(calls,2)
})
test('offline review and future native order states keep their existing order instead of blocking or resubmitting',async()=>{
 for(const status of ['WaitReview','ReviewFail','Pending',undefined]){
  const a=fixture();let calls=0;const send=async()=>{calls++;return reply(7)}
  await a.submit('product',payload,send,{intent:'first'})
  a.window.CRA1Shared.Request.request=async()=>({status:200,data:{order:{id:7,...(status?{status}:{})}}})
  assert.equal((await a.submit('product',payload,send,{intent:'second'})).data.data.order_id,7);assert.equal(calls,1)
 }
})
test('changing accounts during a receipt query does not clear the original receipt or submit an order',async()=>{
 const a=fixture();await a.submit('product',payload,async()=>reply(7),{intent:'first'});const before=JSON.stringify([...a.records]);let sent=0
 a.window.CRA1Shared.Request.request=async()=>{a.window.CRA1Shared.Request.getToken=()=>'';return {status:200,data:{order:{}}}}
 await assert.rejects(a.submit('product',payload,async()=>{sent++;return reply(8)},{intent:'second'}),{code:'CHECKOUT_UNCERTAIN'})
 assert.equal(sent,0);assert.equal(JSON.stringify([...a.records]),before)
})

test('an embedded product forwards checkout before the frame can consume its purchase draft', () => {
  const script=fs.readFileSync(new URL('../source/legacy-assets/cart/20261017-compat-v3/js/settlement.js',import.meta.url),'utf8')
  let previousLoads=0, checkouts=0
  const window={onload:()=>previousLoads++,frameElement:{matches:selector=>selector==='iframe[data-cra1-cart-catalog]'}}
  function Vue(){checkouts++;this.$mount=()=>{}}
  vm.runInNewContext(script,{window,Vue,location:new URL('https://shop.invalid/cart/settlement.htm?id=3'),
    document:{getElementsByClassName:()=>[{}]},asideMenu:{},topMenu:{},payDialog:{},eventCode:{}})
  window.onload()
  assert.equal(checkouts,0)
  assert.equal(previousLoads,1)
  window.frameElement=null
  window.onload()
  assert.equal(checkouts,1)
  assert.equal(previousLoads,2)
})
