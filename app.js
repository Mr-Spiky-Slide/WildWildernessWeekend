const first=['Jack','Hollie','Jazmin','Romeo','Logan','Josie','Jocelyn']
const days=['Thu','Fri','Sat','Sun'], meals=['Breakfast','Lunch','Dinner']
const $=id=>document.getElementById(id)
const host='https://wild-wilderness-meals-2027.peacefulchord4.chatgpt.site'
const api=(location.hostname.endsWith('.github.io') ? host : location.origin)+'/api/meals'
let credentials, me, saving=false, polling=false
const data=Array(84).fill(0), revisions=Array(84).fill(0)

const dishes=Array(84).fill(''), groups=Array(84).fill(false)
const personal=Array(84).fill(''), personalRevisions=Array(84).fill(0)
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
    dishes[i]=row.dish
    groups[i]=Boolean(row.cooking && row.feeds_all)
    changed=true
  }
  for(const row of sheet.personal){
    const i=row.guest*12+row.slot
    if(row.revision<=personalRevisions[i]) continue
    personalRevisions[i]=row.revision
    personal[i]=row.dish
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
    if(v>0 && !revisions[i] && modes[slot]==='cook' && owner(slot)<0) picks.push(days[Math.floor(slot/3)]+' '+meals[slot%3])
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
function escapeText(value){
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
function owner(slot){
  return first.findIndex((_,p)=>groups[p*12+slot])
}
function hasDish(slot,p){
  const i=p*12+slot
  return modes[slot]==='own' ? Boolean(personal[i]) : Boolean(data[i])
}
function dishText(slot,p){
  const i=p*12+slot
  return escapeText(modes[slot]==='own' ? personal[i] : dishes[i] || 'Dish TBD')
}
function when(slot){
  return days[Math.floor(slot/3)]+' '+(7+Math.floor(slot/3))+' · '+meals[slot%3]
}
function render(){
  let covered=0
  $('grid').innerHTML=days.map((day,d)=>{
    const cards=meals.map((meal,m)=>{
      const slot=d*3+m, mode=modes[slot], cook=owner(slot)
      const mine=hasDish(slot,me)
      const contributions=first.flatMap((person,p)=>hasDish(slot,p)?[person+' · '+dishText(slot,p)]:[])
      if(contributions.length || mode!=='cook')covered++
      const locked=cook>=0 && cook!==me
      const summary=mode==='out'?'Eating out':mode==='own'?'Everyone makes their own meal':
        cook>=0?first[cook]+' is cooking for everyone':contributions.length?'Shared dishes':'Open'
      const body=`<b>${meal}</b><span>${summary}</span>`+
        (mode==='out'?'':contributions.map(text=>`<span>${text}</span>`).join(''))
      const tone=cook>=0?'group':mode==='cook'&&mine?'mine':mode
      const signup=mode==='out'||locked
        ? `<div class="slot ${tone}">${body}</div>`
        : `<button class="slot ${tone}" data-slot="${slot}" data-action="edit">${body}${mine?'Edit my dish':mode==='own'?'+ My own meal':'+ Sign up'}</button>`
      const switches=cook>=0?'':Object.entries(labels).map(([key,label])=>
        `<button role="switch" aria-checked="${mode===key}" aria-label="${label} · ${when(slot)}" class="switch ${mode===key?key:''}" data-slot="${slot}" data-action="${key}">${label}</button>`
      ).join('')
      return `<div class="meal" role="group" aria-label="${when(slot)}">${signup}${switches}</div>`
    })
    return '<div><h3>'+day+' '+(d+7)+'</h3>'+cards.join('')+'</div>'
  }).join('')
  $('count').textContent=covered+' of 12 meals planned'+(covered===12?' · Time for the lazy river!':'')
  const plans=modes.map((mode,i)=>{
    const cook=owner(i)
    const label=cook>=0?first[cook]+' cooks for all':mode==='own'?'Make your own':mode==='out'?'Eating out':'Shared dishes'
    return `<div class="plan ${cook>=0?'group':mode}">${label}</div>`
  })
  $('chart').innerHTML='<strong>Day</strong>'+days.map((d,i)=>'<b style="grid-column:span 3">'+d+' '+(7+i)+'</b>').join('')+
    '<strong>Meal</strong>'+modes.map((_,i)=>'<div>'+meals[i%3]+'</div>').join('')+
    '<strong>Plan</strong>'+plans.join('')+
    first.map((person,p)=>'<strong>'+person+'</strong>'+modes.map((mode,i)=>{
      const cook=owner(i)
      const label=person+' · '+when(i)
      if(mode==='out'||(cook>=0 && cook!==p))
        return `<div class="cell paused" aria-label="${label} · No signup needed">—</div>`
      const active=hasDish(i,p)
      const text=active?dishText(i,p):mode==='own'?'Own meal':''
      return `<div class="cell ${active?'on':''}" style="--bar:hsl(${p*49} 75% 84%)">${text}</div>`
    }).join('')).join('')
  previousPicks()
}

let editing
function openEntry(slot){
  const i=me*12+slot, mode=modes[slot], own=mode==='own'
  const others=first.some((_,p)=>p!==me && hasDish(slot,p))
  editing={slot,mode,revision:own?personalRevisions[i]:revisions[i]}
  $('mealTitle').textContent=when(slot)
  $('dayTitle').textContent=own?'MY OWN FOOD':'MEAL SIGNUP'
  $('dish').value=own?personal[i]:dishes[i]
  $('groupOption').hidden=own
  $('group').checked=!own && groups[i]
  $('group').disabled=own || others
  $('explain').textContent=own?'Everyone makes their own food. This dish is just for you.':
    others?'Others have signed up. You can add a dish to share. To cook for everyone, you need to be the only cook.':
    'Check this to cover the whole meal and close signups. Leave it unchecked to share a dish with other cooks.'
  $('remove').hidden=!hasDish(slot,me)
  $('editError').textContent=''
  $('editor').showModal()
}
async function saveChange(action,fields){
  if(saving)return
  saving=true
  $('sync').textContent='Saving…'
  $('status').textContent=''
  for(const b of document.querySelectorAll('#grid button,#editor button')) b.disabled=true
  try{
    const sheet=await request(action,fields)
    apply(sheet)
    if(sheet.conflict){
      $('sync').textContent='This meal changed. Check the latest plan before trying again.'
      $('status').textContent=$('sync').textContent
    }
    if($('editor').open) $('editor').close()
  }catch{
    $('sync').textContent='Could not confirm your change. Checking again…'
    $('editError').textContent='Could not save. Check your connection and try again.'
    $('status').textContent='Check your meal once the schedule reconnects.'
  }finally{
    saving=false
    for(const b of document.querySelectorAll('#grid button,#editor button')) b.disabled=false
  }
}
$('grid').onclick=e=>{
  const button=e.target.closest('button')
  if(!button || saving)return
  const slot=Number(button.dataset.slot), action=button.dataset.action
  if(action==='edit')return openEntry(slot)
  return saveChange('plan',{slot,mode:modes[slot]===action?'cook':action,revision:planRevisions[slot]})
}
$('cancel').onclick=()=>$('editor').close()
$('remove').onclick=()=>saveChange('set',{...editing,cooking:false})
$('entry').onsubmit=e=>{
  e.preventDefault()
  const dish=$('dish').value.trim()
  if(!dish){$('editError').textContent='Enter a dish to save your signup.';return}
  return saveChange('set',{...editing,cooking:true,dish,group:$('group').checked})
}
$('share').onclick=async()=>{
  const link=location.origin+location.pathname
  try{await navigator.clipboard.writeText(link);$('status').textContent='Link copied! Share the PIN separately.'}
  catch{prompt('Copy this link for the group',link)}
}
