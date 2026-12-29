const first=['Jack','Hollie','Jazmin','Romeo','Logan','Josie','Jocelyn']
const days=['Thu','Fri','Sat','Sun'], meals=['Breakfast','Lunch','Dinner']
const $=id=>document.getElementById(id)
const host='https://wild-wilderness-meals-2027.peacefulchord4.chatgpt.site'
const api=(location.hostname.endsWith('.github.io') ? host : location.origin)+'/api/meals'
let credentials, me, saving=false, polling=false
const data=Array(84).fill(0), revisions=Array(84).fill(0)

const modes=Array(12).fill('cook'), planRevisions=Array(12).fill(0)
const labels={out:'Eating out',own:'Own food'}

async function request(action, fields={}){
  const response=await fetch(api,{
    method:'POST',cache:'no-store',signal:AbortSignal.timeout(12000),
    body:JSON.stringify({...credentials,action,...fields})
  })
  if(response.status===403) throw new Error('denied')
  if(!response.ok && response.status!==409) throw new Error('unavailable')
  const sheet=await response.json()
  if(!Array.isArray(sheet.rows)) throw new Error('unavailable')
  return {...sheet, conflict:response.status===409}
}

// Polls and edits can finish out of order. Only accept newer cell revisions.
function apply(sheet,initial=false){
  let changed=initial
  for(const row of sheet.rows){
    const i=row.guest*12+row.slot
    if(row.revision<=revisions[i]) continue
    revisions[i]=row.revision
    data[i]=row.cooking
    changed=true
  }
  for(const plan of sheet.plans){
    if(plan.revision<=planRevisions[plan.slot]) continue
    planRevisions[plan.slot]=plan.revision
    modes[plan.slot]=plan.mode
    changed=true
  }
  if(changed) render()
  $('sync').textContent='Shared schedule · Updates automatically'
}

// Display earlier local picks as a reminder, never silently overwrite a shared edit.
function previousPicks(){
  let local=[]
  try{local=JSON.parse(localStorage.getItem('www-2027'))||[]}catch{}
  const old=location.hash.startsWith('#sheet=')?
    location.hash.slice(7).split('.').map(x=>parseInt(x,36)):[]
  if(old.length) history.replaceState(null,'',location.pathname)
  const picks=[]
  for(let slot=0;slot<12;slot++){
    const i=me*12+slot
    const v=Math.abs(old[i]||0)>Math.abs(local[i]||0)?old[i]:local[i]
    if(v>0 && !revisions[i] && modes[slot]==='cook') picks.push(days[Math.floor(slot/3)]+' '+meals[slot%3])
  }
  $('previous').hidden=!picks.length
  $('previous').textContent='Your old device-only picks: '+picks.join(', ')+'. Tap those meals below to confirm them for everyone.'
}

const form=document.querySelector('form')
form.onsubmit=async e=>{
  e.preventDefault()
  const submit=form.querySelector('button')
  if(submit.disabled)return
  submit.disabled=true
  $('error').textContent='Checking your pass…'
  credentials={name:$('guest').value,pin:$('pin').value}
  try{
    const sheet=await request('read')
    me=sheet.guest
    apply(sheet,true)
    form.reset()
    $('gate').hidden=true
    $('board').hidden=false
    $('out').textContent=first[me]+' · Sign out'
    $('info').textContent='Everyone uses this link. Share the PIN separately.'
    setInterval(refresh,10000)
    document.addEventListener('visibilitychange',refresh)
  }catch(err){
    credentials=null
    $('error').textContent=err.message==='denied'?
      'Check your first name and trip PIN. Capitalization doesn’t matter.':
      'Could not reach the schedule. Try again.'
    if(location.hostname.endsWith('.github.io') && err.message!=='denied'){
      const link=document.createElement('a')
      link.href=host
      link.textContent='Open the schedule directly'
      $('error').append(' ',link)
    }
  }finally{submit.disabled=false}
}
$('out').onclick=()=>location.reload()
async function refresh(){
  if(document.hidden || saving || polling)return
  polling=true
  try{apply(await request('read'))}
  catch{$('sync').textContent='Connection lost · Showing the last schedule. Retrying…'}
  finally{polling=false}
}
function render(){
  let covered=0
  $('grid').innerHTML=days.map((day,d)=>{
    const buttons=meals.map((meal,m)=>{
      const slot=d*3+m
      const cooks=first.filter((_,p)=>data[p*12+slot]>0)
      const mode=modes[slot]
      const when=day+' '+(d+7)+' '+meal
      if(cooks.length || mode!=='cook')covered++
      const mine=cooks.includes(first[me])
      const signup=mode==='cook'
        ? `<button data-slot="${slot}" data-action="cook" aria-pressed="${mine}" class="slot ${mine?'mine':''}">${meal}<span>${cooks.join(', ')||'Open'}</span>${mine?'✓ Leave':cooks.length?'+ Join':'+ Sign up'}</button>`
        : `<div class="slot ${mode}"><b>${meal}</b><span>${mode==='out'?'Eating out':'Everyone handles their own food'}</span></div>`
      const switches=Object.entries(labels).map(([key,label])=>
        `<button role="switch" aria-checked="${mode===key}" aria-label="${label} · ${when}" class="switch ${mode===key?key:''}" data-slot="${slot}" data-action="${key}">${label}</button>`
      ).join('')
      return `<div class="meal" role="group" aria-label="${when}">${signup}${switches}</div>`
    })
    return '<div><h3>'+day+' '+(d+7)+'</h3>'+buttons.join('')+'</div>'
  }).join('')
  $('count').textContent=covered+' of 12 meals covered · '+(covered===12?'Time for the lazy river!':'Team up or take a meal solo.')
  $('chart').innerHTML='<div></div>'+days.map((d,i)=>'<b style="grid-column:span 3">'+d+' '+(7+i)+'</b>').join('')+
    '<div></div>'+'BLDBLDBLDBLD'.split('').map(x=>'<div>'+x+'</div>').join('')+
    '<strong>Plan</strong>'+modes.map((mode,i)=>{
      const label=days[Math.floor(i/3)]+' '+meals[i%3]+' · '+(labels[mode]||'Group cooking')
      return `<i class="plan ${mode}" role="img" aria-label="${label}" title="${label}">${mode==='out'?'E':mode==='own'?'O':'·'}</i>`
    }).join('')+
    first.map((person,p)=>'<strong>'+person+'</strong>'+data.slice(p*12,p*12+12).map((v,i)=>{
      if(modes[i]!=='cook') return '<i class="paused" aria-hidden="true"></i>'
      const label=person+' · '+days[Math.floor(i/3)]+' '+meals[i%3]+(v>0?' · Cooking':' · Free')
      return `<i role="img" aria-label="${label}" title="${label}" class="${v>0?'on':''}" style="--bar:hsl(${p*49} 80% 65%)"></i>`
    }).join('')).join('')
  previousPicks()
}
$('grid').onclick=async e=>{
  const button=e.target.closest('button')
  if(!button || saving)return
  const slot=Number(button.dataset.slot)
  const action=button.dataset.action
  const isSignup=action==='cook'
  const fields=isSignup
    ? {slot,cooking:button.getAttribute('aria-pressed')!=='true',revision:revisions[me*12+slot]}
    : {slot,mode:modes[slot]===action?'cook':action,revision:planRevisions[slot]}
  saving=true
  $('sync').textContent='Saving…'
  $('status').textContent=''
  for(const b of document.querySelectorAll('#grid button')) b.disabled=true
  try{
    const sheet=await request(isSignup?'set':'plan',fields)
    apply(sheet)
    if(sheet.conflict) $('sync').textContent='Someone changed this pick. Review the latest schedule and try again.'
  }catch{
    $('sync').textContent='Could not confirm your change. Checking again…'
    $('status').textContent='Check your meal once the schedule reconnects.'
  }finally{
    saving=false
    for(const b of document.querySelectorAll('#grid button')) b.disabled=false
    document.querySelector(`[data-slot="${slot}"][data-action="${action}"]`)?.focus({preventScroll:true})
  }
}
$('share').onclick=async()=>{
  const link=location.origin+location.pathname
  try{await navigator.clipboard.writeText(link);$('status').textContent='Link copied! Share the PIN separately.'}
  catch{prompt('Copy this link for the group',link)}
}
