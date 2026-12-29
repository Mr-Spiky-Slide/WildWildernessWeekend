import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from './worker/index.js'

const sql = new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_signups.sql','utf8'))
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
  batch:([write,read])=>[write.run(),read.all()]
}
const origin = 'https://mr-spiky-slide.github.io'
const post = (body, from=origin) => worker.fetch(new Request('https://example.com/api/meals',
  {headers:{Origin:from}, method:'POST',body:JSON.stringify({pin:'test-only',...body})}), {DB,TRIP_PIN:'test-only'})
const start = {name:'Jack Howard',action:'set',slot:0,cooking:true,revision:0}
test('exact names, origin, slot and revision checks',async()=>{
  for (const pin of [undefined, '', 'wrong', 1])
    assert.equal((await post({...start,pin})).status,403)
  for (const name of ['John Doe','jack Howard','Jack  Howard','Jack Howard '])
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
