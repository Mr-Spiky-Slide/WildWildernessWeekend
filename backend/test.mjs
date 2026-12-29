import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from './worker/index.js'

const sql = new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_signups.sql','utf8'))
sql.exec(readFileSync('drizzle/0001_meal_plans.sql','utf8'))
sql.exec(readFileSync('drizzle/0002_dishes.sql','utf8'))
const DB = {
  prepare(query) {
    const statement = sql.prepare(query)
    return {
      bind(...params) {
        return {run:()=>({meta:statement.run(Object.fromEntries(params.map((v,i)=>['?'+(i+1),v])))})}
      },
      all:()=>({results:statement.all()})
    }
  },
  batch:queries=>queries.map(q=>q.run ? q.run() : q.all())
}
const origin = 'https://mr-spiky-slide.github.io'
const post = (body, from=origin) => worker.fetch(new Request('https://example.com/api/meals',
  {headers:{Origin:from}, method:'POST',body:JSON.stringify({pin:'test-only',...body})}), {DB,TRIP_PIN:'test-only'})
const start = {name:'Jack Howard',action:'set',slot:0,dish:'Pancakes',cooking:true,revision:0}
test('guest names, origin, slot and revision checks',async()=>{
  for (const pin of [undefined, '', 'wrong', 1])
    assert.equal((await post({...start,pin})).status,403)
  for (const name of ['John Doe','j','Jack Other',null,42,''])
    assert.equal((await post({...start,name})).status,403)
  assert.equal((await post(start,'https://invalid.example')).status,403)
  for (const patch of [{slot:12},{slot:-1},{slot:0.5},{revision:-1},{cooking:1}])
    assert.equal((await post({...start,...patch})).status,400)
})
test('two guests can join, leave and recover from stale edits',async()=>{
  const responses = await Promise.all([post(start),post({...start,name:'Josie Schiller'})])
  for (const res of responses) {
    assert.equal(res.status,200)
    assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin)
  }
  assert.equal((await post({...start,cooking:false})).status,409)
  assert.equal((await post({...start,cooking:false,revision:1})).status,200)
  assert.equal((await post(start)).status,409)
  const {rows} = await (await post({name:'Jazmin Rochon',action:'read'})).json()
  assert.equal(rows.length,2)
  assert.deepEqual(rows.filter(row=>row.cooking).map(row=>row.guest),[5])
  assert.equal((await post({...start,revision:2})).status,200)
})
test('first names preserve all seven IDs, ignoring case and surrounding spaces',async()=>{
  for (const [guest,name] of ['jack','HoLLie','Jazmin','ROMEO',' logan ','josie','Jocelyn'].entries()){
    const res=await post({name,action:'read'})
    assert.equal((await res.json()).guest,guest)
  }
})
test('meal plans are shared, versioned, and preserve cooks while paused',async()=>{
  const pick={...start,slot:11}
  assert.equal((await post(pick)).status,200)
  const plan={name:'hollie',action:'plan',slot:11,mode:'out',revision:0}
  for(const patch of [{mode:'other'},{slot:12},{revision:null}]){
    assert.equal((await post({...plan,...patch})).status,400)
  }
  assert.equal((await post(plan)).status,200)
  const read=async()=> (await post({name:'jack',action:'read'})).json()
  assert.deepEqual((await read()).plans,[{slot:11,mode:'out',revision:1}])
  assert.equal((await post({...pick,name:'josie'})).status,409)
  assert.equal((await post({...plan,mode:'own'})).status,409)
  assert.equal((await post({...plan,mode:'own',revision:1})).status,200)
  assert.equal((await read()).plans[0].mode,'own')
  assert.equal((await post({...pick,cooking:false,revision:1})).status,409)
  assert.equal((await post({...plan,mode:'cook',revision:2})).status,200)
  const sheet=await read()
  assert.equal(sheet.plans[0].mode,'cook')
  assert.equal(sheet.rows.find(r=>r.slot===11).cooking,1)
})
test('a group cook holds the slot until they release it',async()=>{
  const group={...start,slot:3,group:true,dish:' French toast '}
  const guest={...start,name:'logan',slot:3}
  const plan={action:'plan',slot:3,name:'logan',mode:'own',revision:0}
  const [a,b]=await Promise.all([post(group),post({...guest,group:true})])
  assert.equal(a.status,200)
  assert.equal(b.status,409)
  assert.equal((await a.json()).rows.find(r=>r.slot===3).dish,'French toast')
  assert.equal((await post(guest)).status,409)
  assert.equal((await post(plan)).status,409)
  assert.equal((await post({...group,revision:1,dish:'Crepes'})).status,200)
  assert.equal((await post({...group,revision:2,group:false,cooking:false})).status,200)
  assert.equal((await post(guest)).status,200)
  assert.equal((await post({...group,revision:3})).status,409)
})
test('own food is individual and separate from group contributions',async()=>{
  const pick={...start,slot:5}
  const plan={action:'plan',slot:5,name:'josie',mode:'own',revision:0}
  assert.equal((await post(pick)).status,200)
  assert.equal((await post(plan)).status,200)
  const own={...pick,mode:'own',dish:'Eggs'}
  assert.equal((await post({...own,group:true})).status,400)
  assert.equal((await post(own)).status,200)
  const res=await post({...own,name:'Jocelyn',dish:'Toast'})
  const sheet=await res.json()
  assert.equal(sheet.personal.length,2)
  assert.equal(sheet.rows.find(r=>r.slot===5).dish,'Pancakes')
  assert.equal((await post({...plan,mode:'cook',revision:1})).status,200)
  assert.equal((await post({...own,revision:1})).status,409)
})
test('reject blank, invalid and oversized dish entries',async()=>{
  for (const dish of ['   ',null,123,'x'.repeat(81)])
    assert.equal((await post({...start,slot:6,dish})).status,400)
})
