const names=['Jack Howard','Hollie Rochon','Jazmin Rochon','Romeo Rochon','Logan Schiller','Josie Schiller','Jocelyn Rochon']
const first=names.map(n=>n.split(' ')[0])
const days=['Thu','Fri','Sat','Sun'], meals=['Breakfast','Lunch','Dinner']
const $=id=>document.getElementById(id)
const key='www-2027'
let me, data=Array(84).fill(0)
// Signed timestamps keep removals when an older link is opened.
function merge(values){
  if(!Array.isArray(values)||values.length!==84)return
  values.forEach((v,i)=>{
    if(Number.isSafeInteger(v)&&Math.abs(v)<=Date.now()+300000&&Math.abs(v)>Math.abs(data[i]))data[i]=v
  })
}
function read(){
  try{merge(JSON.parse(localStorage.getItem(key)))}catch{}
}
function save(){
  try{localStorage.setItem(key,JSON.stringify(data))}
  catch{$('status').textContent='Storage unavailable. Copy a link before leaving.'}
}
read()
if(location.hash.startsWith('#sheet=')){
  merge(location.hash.slice(7).split('.').map(x=>parseInt(x,36)))
  save()
  history.replaceState(null,'',location.pathname+location.search)
}
document.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  me=names.indexOf($('guest').value)
  if(me<0){$('error').textContent='Use your exact first and last name, including capitals and one space, like John Doe.';return}
  $('gate').hidden=true
  $('board').hidden=false
  $('out').textContent=first[me]+' · Sign out'
  render()
}
$('out').onclick=()=>location.reload()
window.onstorage=()=>{read();if(me>=0)render()}
function render(){
  let covered=0
  $('grid').innerHTML=days.map((day,d)=>{
    const buttons=meals.map((meal,m)=>{
      const slot=d*3+m
      const cooks=first.filter((_,p)=>data[p*12+slot]>0)
      if(cooks.length)covered++
      const mine=cooks.includes(first[me])
      return `<button data-slot="${slot}" aria-pressed="${mine}" class="slot ${mine?'mine':''}">${meal}<span>${cooks.join(', ')||'Open'}</span>${mine?'✓ Leave':cooks.length?'+ Join':'+ Sign up'}</button>`
    })
    return '<div><h3>'+day+' '+(d+7)+'</h3>'+buttons.join('')+'</div>'
  }).join('')
  $('count').textContent=covered+' of 12 meals covered · '+(covered===12?'Time for the lazy river!':'Team up or take a meal solo.')
  $('chart').innerHTML='<div></div>'+days.map((d,i)=>'<b style="grid-column:span 3">'+d+' '+(7+i)+'</b>').join('')+
    '<div></div>'+'BLDBLDBLDBLD'.split('').map(x=>'<div>'+x+'</div>').join('')+
    first.map((person,p)=>'<strong>'+person+'</strong>'+data.slice(p*12,p*12+12).map((v,i)=>{
      const label=person+' · '+days[Math.floor(i/3)]+' '+meals[i%3]+(v>0?' · Cooking':' · Free')
      return `<i role="img" aria-label="${label}" title="${label}" class="${v>0?'on':''}" style="--bar:hsl(${p*49} 80% 65%)"></i>`
    }).join('')).join('')
  $('info').textContent='Saved on this device. Open the latest group link, make your picks, then send a fresh link to the group. Links merge when opened.'
}
$('grid').onclick=e=>{
  const button=e.target.closest('button')
  if(!button)return
  read()
  const slot=Number(button.dataset.slot), i=me*12+slot
  data[i]=(button.getAttribute('aria-pressed')==='true'?-1:1)*Math.max(Date.now(),Math.abs(data[i])+1)
  save()
  render()
  document.querySelector('[data-slot="'+slot+'"]').focus({preventScroll:true})
  $('status').textContent='Changes saved here. Copy a new link to share.'
}
$('share').onclick=async()=>{
  read()
  const link=location.href.split('#')[0]+'#sheet='+data.map(v=>v.toString(36)).join('.')
  try{await navigator.clipboard.writeText(link);$('status').textContent='Link copied! Paste it into the group chat.'}
  catch{prompt('Copy this link for the group',link)}
}
window.onhashchange=()=>{
  if(location.hash.startsWith('#sheet='))location.reload()
}
