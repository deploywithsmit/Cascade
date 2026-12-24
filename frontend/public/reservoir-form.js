const labels = {
  observed_at:'Reading date and time (IST)', storage:'Water stored', level_m:'Water height (m)',
  inflow:'Water received', outflow:'Total water released, including losses',
  demand:'Water needed', consumption:'Water used', leakage:'Water lost to leaks',
  other_losses:'Other losses', source:'Reading source (station or logbook)',
  latitude:'Latitude', longitude:'Longitude', capacity:'Total capacity', area_km2:'Surface area (km²)',
  dead:'Unusable storage', reserve:'Emergency reserve', essential:'Minimum daily supply',
  fixed_release:'Required daily release', max_outflow:'Maximum daily outflow',
  evaporation_factor:'Approved evaporation factor', day:'Date', temperature_c:'Temperature (°C)',
  humidity_pct:'Humidity (%)', wind_kmh:'Wind speed (km/h)', rain_mm:'Rainfall (mm)',
  note:'Work completed and any problems'
}
const limits = {latitude:[-90,90],longitude:[-180,180],level_m:[-500,9000],temperature_c:[-40,60],humidity_pct:[0,100],wind_kmh:[0,400]}
const coords = {'Khadakwasla Dam':[18.44167,73.76806],'Panshet Dam':[18.37806,73.61346],'Varasgaon Dam':[18.38694,73.6125],'Temghar Dam':[18.45,73.53333]}
const ist = date => new Date(date.getTime()+19800000).toISOString().slice(0,19)
const make = (tag,parent,text) => {
  const n=document.createElement(tag)
  if(text!=null)n.textContent=text
  parent.append(n)
  return n
}
function setup(task){
  const form=el('form'), page=el('page'), error=el('error')
  const stages=update?['Daily readings','Check your update']:['Current readings','Dam limits','Past readings','Check your report']
  let data=structuredClone(task.template), step=0
  if(!update && coords[task.dam]) [data.latitude,data.longitude]=coords[task.dam]
  function fields(parent,obj,keys){
    const grid=make('div',parent)
    grid.className='grid'
    for(const key of keys){
      const input=make('input',make('label',grid,labels[key]))
      input.required=true
      input.name=key
      if(key==='observed_at'){
        input.type='datetime-local'
        input.step='any'
        input.max=ist(new Date())
        input.min=ist(new Date(Date.now()-86400000))
      }else if(key==='day'){
        input.type='date'
        input.max=new Date(Date.parse(data.observed_at.slice(0,10)) - 86400000).toISOString().slice(0,10)
      }else if(['source','note'].includes(key)){
        input.minLength=3
        input.maxLength=key==='source'?160:500
      }else{
        input.type='number'
        input.step='any'
        const [min,max]=limits[key]||[0,100000]
        input.min=min
        input.max=max
      }
      input.value=obj[key]??''
      input.oninput=()=>{
        obj[key]=input.type==='number'?(input.value===''?null:input.valueAsNumber):input.value
        input.setCustomValidity('')
      }
    }
  }
  function draw(){
    page.replaceChildren()
    error.textContent=''
    el('import').hidden=step!==0
    el('steps').textContent='Step '+(step+1)+' of '+stages.length
    Object.assign(make('progress',el('steps')),{max:stages.length,value:step+1})
    const heading=make('h2',page,stages[step])
    heading.tabIndex=-1
    const final=step===stages.length-1
    el('back').hidden=!step
    el('submit').textContent=final?(update?'Submit daily update':'Submit report'):'Continue'
    if(final){
      make('small',page,'Check the figures before sending. All water volumes are in million cubic metres (MCM).')
      const list=make('dl',page)
      for(const [key,label] of Object.entries(labels)){
        if(data[key]==null)continue
        make('dt',list,label)
        make('dd',list,String(data[key]).replace(/(\d)T(\d)/,'$1 $2'))
      }
      if(data.history)make('p',page,data.history.length+' days of past readings included.')
    }else if(step===0){
      make('small',page,'Use a reading from the last 24 hours. Enter water volumes in million cubic metres (MCM).')
      fields(page,data,update?['observed_at','note']:['observed_at','source'])
      make('h3',page,'Water in the reservoir')
      fields(page,data,['storage','level_m'])
      make('h3',page,'Daily totals (MCM)')
      fields(page,data,['inflow','outflow','demand','consumption','leakage','other_losses'])
    }else if(step===1){
      make('small',page,'Use approved department limits in MCM. Check the dam coordinates before continuing.')
      fields(page,data,['latitude','longitude','capacity','area_km2','dead','reserve','essential','fixed_release','max_outflow','evaporation_factor'])
    }else{
      make('small',page,'Enter daily totals in MCM and weather for at least seven different days before your reading. Open each date to fill it in.')
      data.history.forEach((day,i)=>{
        day.day ||= new Date(Date.parse(data.observed_at.slice(0,10))-(i+1)*86400000).toISOString().slice(0,10)
        const box=make('details',page)
        box.open=i===0
        const title=make('summary',box)
        fields(box,day,['day','inflow','demand','consumption','temperature_c','humidity_pct','wind_kmh','rain_mm'])
        box.oninput=()=>title.textContent=(day.day||'Select date')+' · '+[...box.querySelectorAll('input')].filter(n=>n.validity.valid).length+'/8 fields'
        box.oninput()
      })
    }
  }
  el('back').onclick=()=>{step--;draw();el('steps').scrollIntoView()}
  form.noValidate=true
  form.onsubmit=async event=>{
    event.preventDefault()
    const time=page.querySelector('[name=observed_at]')
    if(time){
      time.max=ist(new Date())
      time.min=ist(new Date(Date.now()-86400000))
    }
    const seen=new Set()
    for(const input of page.querySelectorAll('input')){
      input.setCustomValidity('')
      if(input.name==='day'){
        if(seen.has(input.value))input.setCustomValidity('Choose a different date for each day.')
        seen.add(input.value)
      }
      if(input.type==='text' && input.value.trim().length<3)input.setCustomValidity('Enter at least three characters.')
      if(['capacity','area_km2','max_outflow','evaporation_factor'].includes(input.name)&&input.valueAsNumber<=0)input.setCustomValidity('Enter a value above zero.')
      if(!input.validity.valid){
        const box=input.closest('details')
        if(box)box.open=true
        input.reportValidity()
        return
      }
    }
    if(!update && step===1){
      if(Math.max(data.storage,data.dead+data.reserve)>data.capacity){
        error.textContent='Stored water and protected reserves must fit within total capacity.'
        return
      }
      if(data.essential+data.fixed_release+data.leakage+data.other_losses>data.max_outflow){
        error.textContent='Required supply, releases and losses exceed the maximum daily outflow.'
        return
      }
    }
    if(step<stages.length-1){step++;draw();el('steps').scrollIntoView();return}
    const age = Date.now() - Date.parse(data.observed_at + '+05:30')
    if (!Number.isFinite(age) || age < 0 || age >= 86400000) {
      step=0
      draw()
      error.textContent='Use a reading from the past 24 hours. Check the date and time in IST.'
      page.querySelector('input').focus()
      return
    }
    const {note='',...payload}=data
    payload.observed_at+='+05:30'
    el('submit').disabled=el('back').disabled=true
    try{
      await call({action:update?'update':'report',[update?'reading':'report']:payload,note})
      form.hidden=true
      el('status').textContent='Saved successfully. Reopen this private link for the next update.'
    }catch(err){error.textContent=err.message}
    finally{el('submit').disabled=el('back').disabled=false}
  }
  el('file').onchange=async event=>{
    const file=event.target.files[0]
    if(!file)return
    try{
      const obj=JSON.parse(await file.text())
      if(!update && obj.dam!==task.dam)throw Error('Choose a report for '+task.dam+'.')
      if(!update && (!Array.isArray(obj.history)||obj.history.length<7||obj.history.length>730||obj.history.some(x=>!x||typeof x!=='object')))throw Error('Include 7 to 730 days of readings.')
      if(!/(Z|[+-]\d\d:\d\d)$/.test(obj.observed_at))throw Error('The reading time needs a time zone.')
      obj.observed_at=ist(new Date(obj.observed_at))
      data=Object.fromEntries(Object.keys(task.template).map(k=>[k,obj[k]??null]))
      draw()
      el('feedback').textContent='File loaded. Check the fields below.'
    }catch(err){el('feedback').textContent=err instanceof SyntaxError?'Choose a valid JSON file.':err.message}
    event.target.value=''
  }
  draw()
}
load().then(task => { if (!el("form").hidden) setup(task) }).catch(e=>el('status').textContent=e.message)
