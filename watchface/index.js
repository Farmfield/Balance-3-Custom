// Modern API bridge (API 2.0+): maps @zos modules onto the hmUI/hmSensor/hmSetting/hmApp/hmFS/timer
// globals used by the renderer. Optional modules (share-storage, fs, world clock, device info)
// degrade gracefully on older firmware; app shortcuts only launch when the target app is installed.
function __zosModule(name) { try { return __$$R$$__(name) } catch (_) { return null } }
const modernUI = __zosModule('@zos/ui')
const modernSensors = __zosModule('@zos/sensor') || {}
const modernApp = __zosModule('@zos/app') || {}
const modernRouter = __zosModule('@zos/router') || {}
const modernFS = __zosModule('@zos/fs') || {}
const modernDevice = __zosModule('@zos/device') || {}
const sharedAPI = __zosModule('@zos/share-storage')
const hmUI = modernUI || {}
const SCENE_WATCHFACE = modernApp.SCENE_WATCHFACE !== undefined ? modernApp.SCENE_WATCHFACE : 1
const SCENE_AOD = modernApp.SCENE_AOD !== undefined ? modernApp.SCENE_AOD : 2
const hmSetting = {
  getScreenType: () => { try { return modernApp.getScene() } catch (_) { return SCENE_WATCHFACE } },
  screen_type: { WATCHFACE: SCENE_WATCHFACE, AOD: SCENE_AOD },
  getDeviceInfo: () => { try { const i = modernDevice.getDeviceInfo(); return i && i.width > 0 ? i : { width: 480, height: 480, screenShape: 1 } } catch (_) { return { width: 480, height: 480, screenShape: 1 } } }
}
const hmApp = {
  startApp: function (p) {
    try {
      if (p.name) {
        if (typeof modernRouter.getAppIdByName !== 'function') return false
        if (modernRouter.getAppIdByName(p.name) !== p.appid) return false
      }
      modernRouter.launchApp({ appId: p.appid, url: p.url, native: false })
      return true
    } catch (_) { return false }
  }
}
const hmFS = {
  O_RDONLY: modernFS.O_RDONLY, O_WRONLY: modernFS.O_WRONLY, O_CREAT: modernFS.O_CREAT, O_TRUNC: modernFS.O_TRUNC,
  open: (path, flag) => modernFS.openSync({ path, flag }), close: fd => modernFS.closeSync({ fd }),
  read: (fd, buffer, offset, length) => modernFS.readSync({ fd, buffer, options: { offset, length } }),
  write: (fd, buffer, offset, length) => modernFS.writeSync({ fd, buffer, options: { offset, length } })
}
const hmSensor = {
  id: { TIME: 'TIME', BATTERY: 'BATTERY', STEP: 'STEP', DISTANCE: 'DISTANCE', HEART: 'HEART', WEATHER: 'WEATHER', WORLD_CLOCK: 'WORLD_CLOCK', CALORIE: 'CALORIE' },
  event: { CHANGE: 'CHANGE', LAST: 'LAST', MINUTEEND: 'MINUTE' },
  createSensor(name) {
    const types = { TIME: 'Time', BATTERY: 'Battery', STEP: 'Step', DISTANCE: 'Distance', HEART: 'HeartRate', WEATHER: 'Weather', WORLD_CLOCK: 'WorldClock', CALORIE: 'Calorie' }
    let native
    try { native = new modernSensors[types[name]]() } catch (error) {
      // WorldClock and some sensors are unavailable on older firmware; renderers carry fallbacks.
      if (name === 'WORLD_CLOCK') return { init() {}, uninit() {}, event: { CHANGE: 'CHANGE', LAST: 'LAST', MINUTEEND: 'MINUTE' }, getWorldClockCountInfo() { return 0 }, getWorldClockInfo() { return null } }
      throw error
    }
    let minuteCallback = null, minuteRegistered = false
    const sensor = {
      event: { CHANGE: 'CHANGE', LAST: 'LAST', MINUTEEND: 'MINUTE' },
      addEventListener(event, callback) {
        if (event === 'MINUTE') {
          minuteCallback = callback
          if (!minuteRegistered && typeof native.onPerMinute === 'function') { native.onPerMinute(() => { if (minuteCallback) minuteCallback() }); minuteRegistered = true }
        } else {
          const method = event === 'LAST' ? 'onLastChange' : 'onChange'
          if (typeof native[method] === 'function') native[method](callback)
        }
      },
      removeEventListener(event, callback) {
        if (event === 'MINUTE') minuteCallback = null
        else {
          const method = event === 'LAST' ? 'offLastChange' : 'offChange'
          if (typeof native[method] === 'function') native[method](callback)
        }
      }
    }
    if (name === 'TIME') {
      const getters = { hour: 'getHours', minute: 'getMinutes', week: 'getDay', day: 'getDate', month: 'getMonth', utc: 'getTime' }
      Object.keys(getters).forEach(key => Object.defineProperty(sensor, key, { get: () => native[getters[key]]() }))
    } else if (name === 'HEART') Object.defineProperty(sensor, 'last', { get: () => native.getLast() })
    else if (name === 'WEATHER') sensor.getForecastWeather = () => typeof native.getForecastWeather === 'function' ? native.getForecastWeather() : native.getForecast()
    else if (name === 'WORLD_CLOCK') { sensor.init = () => {}; sensor.uninit = () => {}; sensor.getWorldClockCountInfo = () => typeof native.getCount === 'function' ? native.getCount() : 1; sensor.getWorldClockInfo = i => native.getInfo(i) }
    else Object.defineProperty(sensor, 'current', { get: () => native.getCurrent() })
    return sensor
  }
}
const timer = { createTimer: (_, repeat, callback) => setInterval(callback, repeat), stopTimer: id => clearInterval(id) }

// Companion app IDs. Balance Timer publishes its countdown in shared storage scope 'balance21-timer'
// and in timer-state.json (API 3.0+ share-storage; unavailable firmware shows the world clock only).
const TIMER_APP_ID = 1139772
const HEALTH_APP_ID = 1139582
let timerStorage = null, timerFiles = null
if (sharedAPI) try { timerStorage = new sharedAPI.TypedStorage(TIMER_APP_ID, 'balance21-timer'); timerFiles = new sharedAPI.FileSystem(TIMER_APP_ID) } catch (_) {}
let lastTimerRaw = '', lastTimerState = null
function readSharedTimer(fromFile = false) {
  // The app can only change its state while it is open. Capture its durable
  // state on entry/normal refresh; countdown ticks only need the cached deadline.
  if (!fromFile) return lastTimerState
  let raw = ''
  // A shared-storage reader may still hold the previous running value after
  // Stop/Done. The JSON file written by the app is authoritative on resume.
  try { if (timerFiles) raw = timerFiles.readFileSync({ path: 'timer-state.json', options: { encoding: 'utf8' } }) } catch (_) {}
  if (!raw) try { if (timerStorage) raw = timerStorage.getString('timer', '') } catch (_) {}
  if (raw !== lastTimerRaw) {
    lastTimerRaw = raw; lastTimerState = null
    try { const s = JSON.parse(raw); if (s.version === 1 && s.state === 'running' && Number.isFinite(s.endMs) && Number.isInteger(s.durationSeconds) && s.durationSeconds > 0 && s.durationSeconds <= 86399 && typeof s.token === 'string') lastTimerState = s } catch (_) {}
  }
  return lastTimerState
}
function timerRemaining(state) { return state ? Math.max(0, Math.ceil((state.endMs - Date.now()) / 1000)) : 0 }


// Balance X: layered 480-design artwork with native 466/454 scaling, configurable edge
// complications (six independent field slots), main and accent colours, white Balance 3
// digits, Balance Timer countdown in any World time slot and Time/Full AOD.
const DESIGN = {"chars":" 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ.:%-","rimWidths":[7.238,14.87,8.961,13.923,14.252,15.331,14.673,13.83,13.567,15.16,13.83,17.449,17.397,16.673,17.686,16.107,15.067,17.423,18.291,7.422,13.62,17.291,15.449,21.002,18.87,17.397,16.778,17.712,17.568,16.594,12.975,17.66,15.817,22.818,15.291,13.554,14.659,6.106,6.106,18.515,12.922],"numberWidths":[16,8,16,16,18,16,16,16,16,16],"time":[{"x":0,"y":201,"w":84,"h":82},{"x":11.68,"y":201,"w":87,"h":84},{"x":0,"y":201,"w":84,"h":82},{"x":0,"y":201,"w":84,"h":82},{"x":0,"y":201,"w":84,"h":82},{"x":0,"y":201,"w":84,"h":82},{"x":0,"y":201,"w":84,"h":82},{"x":0,"y":201,"w":84,"h":82},{"x":0,"y":201,"w":84,"h":82},{"x":0.37,"y":200,"w":83,"h":87}],"weatherCrop":{"x":154,"y":74,"w":172,"h":37},"minusWidth":13,"degreeWidth":9}
// Index 0 is the original face colour; 1-20 use the shared Neo palette.
const COLOURS = [['Original green','52875e'],['Teal','217785'],['Turquoise','2cbfae'],['Mint','5acb99'],['Green','50b65b'],['Lime','96bd3f'],['Yellow','e5cc43'],['Gold','e5a43c'],['Orange','ff6b2c'],['Coral','ef6351'],['Red','e84444'],['Crimson','cb3b60'],['Rose','df548d'],['Pink','e375bb'],['Magenta','cb4cc7'],['Purple','9d60d7'],['Violet','785ed7'],['Indigo','5b6dd6'],['Blue','438edb'],['Sky','4fb7df'],['Cyan','39c7d4']]
const ACCENT_NAMES = ['White','Teal','Turquoise','Mint','Green','Lime','Yellow','Gold','Orange','Coral','Red','Crimson','Rose','Pink','Magenta','Purple','Violet','Indigo','Blue','Sky','Cyan']
// Edge complication choices: 0 Date, 1 World time, 2 Distance, 3 Battery, 4 Steps, 5 Next sun event,
// 6 Calories, 7 Heart rate, 8 Temperature, 9 Sunrise, 10 Sunset, 11 Empty (same order as Infocal Classic).
const FIELD_COUNT = 12
// Compact Infocal Classic style editor rows (9 rows: six fields, Main, Accent, AOD).
const EDIT = { startY: 118, step: 24, h: 24, widths: [360,360,360,360,360,360,360,360,360] }

// Native-resolution scaling: artwork exists for 480, 466 and 454 px screens.
// All widget geometry below is written in the 480-pixel reference space.
let SCREEN_WIDTH = 480
function refreshScreenWidth() { try { const i = hmSetting.getDeviceInfo(); if (i && i.width > 0) SCREEN_WIDTH = i.width } catch (_) {} }
const S = v => Math.round(v * SCREEN_WIDTH / 480)
const SCALE_KEYS = {x:1,y:1,w:1,h:1,radius:1,line_width:1,text_size:1,h_space:1,pos_x:1,pos_y:1,center_x:1,center_y:1,tips_x:1,tips_y:1,tips_width:1,tips_margin:1,title_font_size:1,list_item_vspace:1,list_tips_text_font_size:1}
function scaleProps(props) {
  if (!props || typeof props !== 'object') return props
  const out = {}
  for (const k in props) {
    const v = props[k]
    if (SCALE_KEYS[k] && typeof v === 'number') out[k] = S(v)
    else if (k === 'select_list' && v && typeof v === 'object') {
      const list = {}
      for (const q in v) list[q] = SCALE_KEYS[q] && typeof v[q] === 'number' ? S(v[q]) : v[q]
      out[k] = list
    } else out[k] = v
  }
  return out
}
const wrapWidget = w => w && ({
  setProperty(p, v) { return w.setProperty(p, p === hmUI.prop.MORE ? scaleProps(v) : v) },
  getProperty(p, d) { return w.getProperty(p, d) },
  addEventListener(e, cb) { return w.addEventListener(e, cb) }
})
const createWidget = (type, props) => { if (type === undefined || type === null) return null; return wrapWidget(hmUI.createWidget(type, scaleProps(props))) }
function getTextLayout(text, opts) { try { return hmUI.getTextLayout(text, scaleProps(opts)) } catch (_) { return null } }

const pad=n=>('0'+n).slice(-2)
const font=prefix=>Array.from({length:10},(_,i)=>prefix+i+'.png')
const polar=(r,a)=>({x:240+r*Math.sin(a*Math.PI/180),y:240-r*Math.cos(a*Math.PI/180)})
const clamp=v=>Math.max(0,Math.min(1,v))
const WEEK=['MON','TUE','WED','THU','FRI','SAT','SUN'],MONTH=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC']
// Transparent tap zones over the six rim slots (480-space boxes aligned to each field arc).
const TIMER_ZONE_BOXES = [[160,0,160,64],[376,60,104,150],[360,270,120,150],[150,404,180,76],[0,270,120,150],[0,60,104,150]]
function temperatureValue(value){
  if(typeof value==='number')return isFinite(value)&&value>=-100&&value<=150?value:null
  if(typeof value!=='string'||!/^\s*-?\d{1,3}(?:[°uCF])?\s*$/.test(value))return null
  return temperatureValue(parseInt(value,10))
}
function readNativeTemperature(widget){
  try{const v=temperatureValue(widget.getProperty(hmUI.prop.TEXT));if(v!==null)return v}catch(_){}
  try{const p=widget.getProperty(hmUI.prop.MORE,{});if(p&&typeof p==='object')return temperatureValue(p.text)}catch(_){}
  return null
}
function washingtonTime(utc){
  if(!(utc>0)||!isFinite(utc))return null
  const year=new Date(utc).getUTCFullYear()
  const march=1+(7-new Date(Date.UTC(year,2,1)).getUTCDay())%7+7
  const november=1+(7-new Date(Date.UTC(year,10,1)).getUTCDay())%7
  const dst=utc>=Date.UTC(year,2,march,7)&&utc<Date.UTC(year,10,november,6)
  const d=new Date(utc+(dst?-4:-5)*3600000)
  return {hour:d.getUTCHours(),minute:d.getUTCMinutes()}
}
function readWorldClock(world,utc){
  for(const method of ['getWorldClockCountInfo','getWorldClockInfo'])try{
    if(typeof world[method]!=='function')continue
    const c=world[method](0)
    if(c&&Number.isInteger(c.hour)&&Number.isInteger(c.minute)&&c.hour>=0&&c.hour<24&&c.minute>=0&&c.minute<60)return c
  }catch(_){}
  return washingtonTime(utc)
}
function validSun(v){return v&&Number.isInteger(v.hour)&&Number.isInteger(v.minute)&&v.hour>=0&&v.hour<24&&v.minute>=0&&v.minute<60}
function weatherIconIndex(index,tides,minutes){
  if(index>=26&&index<=28)return index
  const day=Array.isArray(tides)&&tides[0]
  if(!day||!validSun(day.sunrise)||!validSun(day.sunset))return index
  const rise=day.sunrise.hour*60+day.sunrise.minute,set=day.sunset.hour*60+day.sunset.minute
  if(rise>=set||minutes>=rise&&minutes<set)return index
  return index===3?28:index===0?26:index===1?27:index
}
function sunText(kind,v){return (kind==='sunrise'?'RISE ':'SET ')+(validSun(v)?pad(v.hour)+':'+pad(v.minute):'--:--')}
function nextSun(tides,now){
  let next=null
  ;(Array.isArray(tides)?tides:[]).slice(0,2).forEach((day,d)=>{
    for(const kind of ['sunrise','sunset']){
      const v=day&&day[kind]
      if(validSun(v)){const at=d*1440+v.hour*60+v.minute;if(at>now&&(!next||at<next.at))next={at,label:sunText(kind,v)}}
    }
  })
  return next?next.label:'SUN --:--'
}
WatchFace({
 build(){
  refreshScreenWidth()
  const sensors={},sensor=name=>sensors[name]=hmSensor.createSensor(hmSensor.id[name])
  const time=sensor('TIME'),battery=sensor('BATTERY'),step=sensor('STEP'),distance=sensor('DISTANCE'),heart=sensor('HEART'),weather=sensor('WEATHER'),world=sensor('WORLD_CLOCK')
  let calorie=null;try{calorie=sensors.CALORIE||sensor('CALORIE')}catch(_){}
  const N=hmUI.show_level.ONLY_NORMAL,A=hmUI.show_level.ONLY_AOD
  let paused=false,listening=false,worldReady=false
  let aodStyle=0,mainColour=0,accentColour=0,selectedFields=[0,1,2,3,4,5],settingsRead=false,fullRendered=false,aodTicks=null,lastSavedSnapshot=''
  const snapshotFields=Array(6).fill(''),aodFields=Array.from({length:6},()=>[])
  const active=()=>!paused&&hmSetting.getScreenType()===hmSetting.screen_type.WATCHFACE
  const cache=new Map(),normalListeners=[]
  const set=(w,p,v)=>{if(!w)return;let c=cache.get(w);if(!c){c=new Map();cache.set(w,c)}const key=JSON.stringify(v);if(c.get(p)!==key){w.setProperty(p,v);c.set(p,key)}}
  const img=(x,y,src,layer=N)=>createWidget(hmUI.widget.IMG,{x,y,src,show_level:layer})
  // Layered face: black base, glow, fixed arms/ticks, main-colour arcs and battery track.
  createWidget(hmUI.widget.FILL_RECT,{x:0,y:0,w:480,h:480,color:0,show_level:N})
  const glow=img(0,0,'layers/glow-0.png')
  const back=img(0,0,'layers/back.png')
  const front=img(0,0,'layers/front-0.png')
  createWidget(hmUI.widget.FILL_RECT,{x:0,y:0,w:480,h:480,color:0,show_level:A})
  const fields=Array.from({length:6},()=>[])
  const lastSlotText=new Map()
  // Balance Timer countdown state (shared storage is read on normal refresh/resume only).
  let countdownPoll=null,countdownTemplate='00:00',worldTimerOn=false
  function stopCountdownPoll(){ if(countdownPoll!==null){const old=countdownPoll;countdownPoll=null;try{timer.stopTimer(old)}catch(_){}} }
  function hideRim(target){target.forEach(slot=>slot.forEach(w=>set(w,hmUI.prop.VISIBLE,false)))}
  function rim(slot,parts,isAod=false){
    const timed=!isAod&&parts.length>0&&parts[0][0]==='TMR '
    const slotKey=(isAod?'aod':'normal')+slot,key=JSON.stringify(parts)+(isAod?'':':'+accentColour)+(timed?':'+countdownTemplate:'')
    if(lastSlotText.get(slotKey)===key)return
    lastSlotText.set(slotKey,key)
    const list=parts.reduce((all,p)=>all.concat(p[0].split('').map(c=>({c,color:p[1]}))),[]).slice(0,18)
    if(!isAod)snapshotFields[slot]=list.map(c=>c.c).join('')
    const target=isAod?aodFields:fields
    // Equal digit advances within an active countdown keep the TMR prefix anchored.
    const advance=c=>timed&&/^[0-9]$/.test(c)?Math.max(...DESIGN.rimWidths.slice(1,11)):DESIGN.rimWidths[Math.max(0,DESIGN.chars.indexOf(c))]
    const reserved=timed?('TMR '+countdownTemplate).split('').map(c=>({c})):list
    const total=reserved.reduce((n,c)=>n+advance(c.c),0)+2.78*Math.max(0,reserved.length-1)
    let cursor=-total/2
    const bottom=slot>=2&&slot<=4
    for(let i=0;i<Math.max(list.length,target[slot].length);i++){
      if(i>=list.length){set(target[slot][i],hmUI.prop.VISIBLE,false);continue}
      const c=list[i],index=Math.max(0,DESIGN.chars.indexOf(c.c)),width=advance(c.c)
      const angle=slot*60+(bottom?-1:1)*(cursor+width/2)/217*180/Math.PI,p=polar(217,angle)
      cursor+=width+2.78
      const props={x:Math.round(p.x-16),y:Math.round(p.y-16),w:32,h:32,center_x:16,center_y:16,angle:bottom?angle-180:angle,src:'rim/'+(isAod?'aod':'text/'+accentColour)+'/'+index+'.png'}
      if(!target[slot][i])target[slot][i]=createWidget(hmUI.widget.IMG,Object.assign({show_level:isAod?A:N},props))
      else{set(target[slot][i],hmUI.prop.MORE,props);set(target[slot][i],hmUI.prop.VISIBLE,true)}
    }
  }
  const positions=[56,144,252,340]
  function clockLayer(layer,folder){
    img(232,201,'time/balance3/'+folder+'/colon.png',layer)
    return positions.map(x=>img(x,201,'time/balance3/'+folder+'/0.png',layer))
  }
  const digits=clockLayer(N,'hour'),aod=clockLayer(A,'aod')
  function clock(isAod){
    const value=pad(time.hour)+pad(time.minute)
    const folder=isAod?'aod':'hour'
    ;(isAod?aod:digits).forEach((w,i)=>{
      set(w,hmUI.prop.MORE,{x:positions[i],y:201,w:84,h:84,src:'time/balance3/'+folder+'/'+value[i]+'.png'})
    })
  }
  // Frame zero remains visible when the native IMG_LEVEL suppresses zero progress.
  // Frames are transparent dots drawn over the layered background.
  const crop=DESIGN.weatherCrop
  const zero=img(crop.x,crop.y,'weather-frames/000.png')
  const weatherMarker=createWidget(hmUI.widget.IMG_LEVEL,{x:crop.x,y:crop.y,w:crop.w,h:crop.h,image_array:Array.from({length:101},(_,i)=>'weather-frames/'+('00'+i).slice(-3)+'.png'),image_length:101,type:hmUI.data_type.WEATHER_CURRENT,show_level:N})
  const makeText=(x,y,w,h,size,text='--')=>createWidget(hmUI.widget.TEXT,{x,y,w,h,text,text_size:size,color:0xf5f6f5,align_h:hmUI.align.CENTER_H,align_v:hmUI.align.CENTER_V,show_level:N})
  const lowText=makeText(130,107,62,24,17),highText=makeText(288,107,62,24,17)
  // Static HR scale limits, mirroring the weather labels around the dial centre.
  makeText(130,349,62,24,17,'50')
  makeText(288,349,62,24,17,'180')
  const icon=img(186,114,'weather/icons/0/25.png')
  const temperatureProps={x:250,y:122,w:110,h:41,font_array:font('number/'),type:hmUI.data_type.WEATHER_CURRENT,negative_image:'number/minus.png',unit_en:'number/degree.png',unit_sc:'number/degree.png',unit_tc:'number/degree.png',h_space:2,align_h:hmUI.align.LEFT,show_level:N}
  const temperature=createWidget(hmUI.widget.TEXT_IMG,temperatureProps)
  const hr=createWidget(hmUI.widget.TEXT_IMG,{x:228,y:321,w:72,h:41,font_array:font('number/'),text:'--',negative_image:'number/minus.png',h_space:2,align_h:hmUI.align.CENTER_H,show_level:N})
  const heartDot=img(139,350,'heart-dot.png')
  function updateHeart(){
    if(!active())return
    const value=Number(heart.last),valid=isFinite(value)&&value>0&&value<=300,n=valid?String(Math.round(value)):'--'
    // Fixed-width HR box keeps three digits centered without clipping.
    set(hr,hmUI.prop.MORE,{x:228,y:321,w:72,h:41,font_array:font('number/'),text:n,negative_image:'number/minus.png',h_space:2,align_h:hmUI.align.CENTER_H})
    set(heartDot,hmUI.prop.VISIBLE,valid)
    if(valid){const p=polar(158,210-clamp((value-50)/130)*60);set(heartDot,hmUI.prop.MORE,{x:Math.round(p.x-8.5),y:Math.round(p.y-8.5),src:'heart-dot.png'})}
  }
  const meter=img(150,414,'battery/0/0.png')
  function updateBattery(value){
    const valid=typeof value==='number'&&isFinite(value)&&value>=0&&value<=100
    const bars=valid?Math.ceil(value/20):0
    set(meter,hmUI.prop.MORE,{x:150,y:414,w:180,h:30,src:'battery/'+mainColour+'/'+bars+'.png'})
  }
  let weatherData=null
  function updateWeather(){
    let data=null;try{data=weather.getForecastWeather()}catch(_){}
    weatherData=data
    const today=data&&data.forecastData&&data.forecastData.data&&data.forecastData.data[0]
    const low=temperatureValue(today&&today.low),high=temperatureValue(today&&today.high),valid=low!==null&&high!==null&&high>low
    set(lowText,hmUI.prop.TEXT,low===null?'--':low+'°');set(highText,hmUI.prop.TEXT,high===null?'--':high+'°')
    set(zero,hmUI.prop.VISIBLE,valid);set(weatherMarker,hmUI.prop.VISIBLE,valid)
    const rawIndex=today&&Number.isInteger(today.index)&&today.index>=0&&today.index<=28?today.index:25
    const index=weatherIconIndex(rawIndex,data&&data.tideData&&data.tideData.data,time.hour*60+time.minute)
    const current=readNativeTemperature(temperature)
    // Native temperature still works if firmware has no JS text getter.
    // Retain approved two-digit geometry in that case; never guess a marker value.
    const reading=current===null?'21':String(Math.round(current))
    const width=reading.split('').reduce((sum,c)=>sum+(c==='-'?DESIGN.minusWidth:DESIGN.numberWidths[Number(c)]),0)+reading.length*2+DESIGN.degreeWidth
    const start=8+Math.round((480-(48+4+width))/2)
    set(icon,hmUI.prop.MORE,{x:start-4,y:114,w:55,h:55,src:'weather/icons/'+mainColour+'/'+index+'.png'})
    set(temperature,hmUI.prop.MORE,Object.assign({},temperatureProps,{x:start+52}))
  }
  // --- Configurable edge complications + Balance Timer countdown ------------------
  let timerZones=[]
  const tides=()=>weatherData&&weatherData.tideData&&weatherData.tideData.data
  function fieldParts(slot){
    const k=selectedFields[slot]
    if(k===0)return [[(WEEK[time.week-1]||'---')+' ','blue'],[pad(time.day)+' ','blue'],[MONTH[time.month-1]||'---','blue']]
    if(k===1){
      if(worldTimerOn){
        const seconds=timerRemaining(readSharedTimer(false))
        const value=(seconds>=3600?Math.floor(seconds/3600)+':':'')+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60)
        return [['TMR ','blue'],[value,'blue']]
      }
      const c=readWorldClock(world,time.utc);return [['EST ','blue'],[c?pad(c.hour)+':'+pad(c.minute):'--:--','blue']]
    }
    if(k===2){const v=distance.current;return [['DIST ','blue'],[(typeof v==='number'&&isFinite(v)&&v>=0?(v/1000).toFixed(1):'--')+' KM','blue']]}
    if(k===3){const v=battery.current;return [['BATT ','blue'],[typeof v==='number'&&isFinite(v)&&v>=0&&v<=100?Math.round(v)+'%':'--%','blue']]}
    if(k===4){const v=step.current;return [['STEPS ','blue'],[typeof v==='number'&&isFinite(v)&&v>=0?String(Math.floor(v)):'--','blue']]}
    if(k===5){const sun=nextSun(tides(),time.hour*60+time.minute),sp=sun.indexOf(' ')+1;return [[sun.slice(0,sp),'blue'],[sun.slice(sp),'blue']]}
    if(k===6){let v=null;try{v=calorie?calorie.current:null}catch(_){}return [['CAL ','blue'],[typeof v==='number'&&isFinite(v)&&v>=0?String(Math.round(v)):'--','blue']]}
    if(k===7){const v=Number(heart.last),ok=isFinite(v)&&v>0;return [['HR ','blue'],[ok?String(Math.round(v)):'--','blue']]}
    if(k===8){const v=readNativeTemperature(temperature);return [['TEMP ','blue'],[(v===null?'--':v)+'C','blue']]}
    if(k===9||k===10){const day=tides()&&tides()[0],sun=sunText(k===9?'sunrise':'sunset',day&&day[k===9?'sunrise':'sunset']),sp=sun.indexOf(' ')+1;return [[sun.slice(0,sp),'blue'],[sun.slice(sp),'blue']]}
    return []
  }
  function paintSlot(slot){ rim(slot,fieldParts(slot)) }
  function paintKind(kind){ selectedFields.forEach((k,i)=>{ if(k===kind) paintSlot(i) }) }
  function updateTimerZones(){
    if(!timerZones.length)return
    timerZones.forEach((zone,i)=>zone.setProperty(hmUI.prop.VISIBLE,active()&&selectedFields[i]===1))
  }
  function updateWorldOrTimer(fromFile=false){
    if(!active()){stopCountdownPoll();return}
    const state=readSharedTimer(fromFile),seconds=timerRemaining(state)
    countdownTemplate=seconds>0&&state.durationSeconds>=36000?'00:00:00':seconds>0&&state.durationSeconds>=3600?'0:00:00':'00:00'
    worldTimerOn=seconds>0
    paintKind(1)
    if(worldTimerOn){ if(countdownPoll===null)countdownPoll=timer.createTimer(1000,1000,()=>updateWorldOrTimer(),{}) }
    else stopCountdownPoll()
  }
  function updateNormal(){
    if(!active())return
    clock(false)
    updateHeart();updateWeather();updateBattery(battery.current)
    ;[0,2,3,4,5,6,7,8,9,10,11].forEach(paintKind)
    updateWorldOrTimer(true)
    updateTimerZones()
  }
  function stop(){stopCountdownPoll();normalListeners.splice(0).forEach(e=>e[0].removeEventListener(e[1],e[2]));listening=false;if(worldReady){try{world.uninit()}catch(_){}worldReady=false}}
  function start(){
    if(!active()){stop();return}if(listening)return;listening=true
    try{world.init();worldReady=true}catch(_){}
    const specs=[[battery,'CHANGE',()=>{updateBattery(battery.current);paintKind(3)}],[step,'CHANGE',()=>paintKind(4)],[distance,'CHANGE',()=>paintKind(2)],[heart,'LAST',()=>{updateHeart();paintKind(7)}]]
    if(calorie)specs.push([calorie,'CHANGE',()=>paintKind(6)])
    for(const [s,event,cb]of specs){
      const e=s.event&&s.event[event]!==undefined?s.event[event]:hmSensor.event[event]
      if(e!==undefined){s.addEventListener(e,cb);normalListeners.push([s,e,cb])}
    }
  }
  // Native settings are read on build/normal resume, never on the AOD minute path.
  createWidget(hmUI.widget.WATCHFACE_EDIT_MASK,{x:0,y:0,w:480,h:480,src:'edit/background.png',show_level:hmUI.show_level.ONLY_EDIT})
  const FIELD_NAMES=['Date','World time','Distance','Battery','Steps','Next sun event','Calories','Heart rate','Temperature','Sunrise','Sunset','Empty']
  const FIELD_LABELS=['Top','Top right','Bottom right','Bottom','Bottom left','Top left']
  const rows=[]
  for(let i=0;i<6;i++)rows.push({editId:201+i,base:100100+i*100,defaultType:100100+i*100+i,count:FIELD_COUNT,prefix:FIELD_LABELS[i],titles:FIELD_NAMES,list:true})
  rows.push({editId:307,base:100700,defaultType:100700,count:COLOURS.length,prefix:'Main',titles:COLOURS.map(c=>c[0])})
  rows.push({editId:308,base:100720,defaultType:100720,count:ACCENT_NAMES.length,prefix:'Accent',titles:ACCENT_NAMES})
  rows.push({editId:501,base:100900,defaultType:100900,count:2,prefix:'AOD',titles:['Time','Full']})
  const editGroups=rows.map((row,r)=>{
    const y=EDIT.startY+r*EDIT.step,w=EDIT.widths[r],x=Math.round((480-w)/2)
    const initial=row.defaultType-row.base
    const order=[initial].concat(row.titles.map((_,n)=>n).filter(n=>n!==initial))
    const editProps={edit_id:row.editId,x,y,w,h:EDIT.h,select_image:'edit/select-'+r+'.png',un_select_image:'edit/unselect-'+r+'.png',default_type:row.defaultType,
      optional_types:order.map(n=>{const title=row.list?row.titles[n]:row.prefix+': '+row.titles[n];return{type:row.base+n,preview:'edit/row-'+r+'-'+n+'.png',title,title_en:title,title_sc:title,title_tc:title}}),
      count:row.count,tips_BG:'edit/tip.png',tips_x:0,tips_y:38-y,tips_width:w,tips_margin:4}
    if(row.list)editProps.select_list={title_font_size:36,title_align_h:hmUI.align.CENTER_H,list_item_vspace:12,list_tips_text_font_size:34,list_tips_text_align_h:hmUI.align.LEFT}
    return createWidget(hmUI.widget.WATCHFACE_EDIT_GROUP,editProps)
  })
  function readChoice(widget,base,count,fallback){try{const v=widget.getProperty(hmUI.prop.CURRENT_TYPE)-base;return v>=0&&v<count&&v===Math.floor(v)?v:fallback}catch(_){return fallback}}
  function readSetting(){
    selectedFields=editGroups.slice(0,6).map((g,i)=>readChoice(g,100100+i*100,FIELD_COUNT,i))
    mainColour=readChoice(editGroups[6],100700,COLOURS.length,0)
    accentColour=readChoice(editGroups[7],100720,ACCENT_NAMES.length,0)
    aodStyle=readChoice(editGroups[8],100900,2,0)
    settingsRead=true
  }
  let themeKey=''
  function applyTheme(){
    const key=[mainColour,accentColour].join(':')
    if(themeKey===key)return
    themeKey=key
    set(glow,hmUI.prop.MORE,{x:0,y:0,src:'layers/glow-'+mainColour+'.png'})
    set(front,hmUI.prop.MORE,{x:0,y:0,src:'layers/front-'+mainColour+'.png'})
    lastSlotText.clear()
  }
  function saveSnapshot(){
    if(aodStyle!==1||!snapshotFields.every(Boolean))return
    const payload=JSON.stringify({version:1,fields:snapshotFields})
    if(payload===lastSavedSnapshot||payload.length>=512)return
    let fd=-1
    try{
      const buffer=new ArrayBuffer(512),bytes=new Uint8Array(buffer);for(let i=0;i<payload.length;i++)bytes[i]=payload.charCodeAt(i)
      fd=hmFS.open('balance21-aod.bin',hmFS.O_WRONLY|hmFS.O_CREAT|hmFS.O_TRUNC)
      if(fd>=0&&hmFS.write(fd,buffer,0,512)>=0)lastSavedSnapshot=payload
    }catch(_){}finally{if(fd>=0)try{hmFS.close(fd)}catch(_){}}
  }
  function loadSnapshot(){
    let fd=-1
    try{
      fd=hmFS.open('balance21-aod.bin',hmFS.O_RDONLY);if(fd<0)return
      const buffer=new ArrayBuffer(512);if(hmFS.read(fd,buffer,0,512)<0)return
      const bytes=new Uint8Array(buffer);let payload='';for(let i=0;i<bytes.length&&bytes[i];i++)payload+=String.fromCharCode(bytes[i])
      const value=JSON.parse(payload)
      if(value.version===1&&Array.isArray(value.fields)&&value.fields.length===6&&value.fields.every(v=>typeof v==='string'&&v.length>0&&v.length<=18&&v.split('').every(c=>DESIGN.chars.indexOf(c)>=0))){value.fields.forEach((v,i)=>snapshotFields[i]=v);lastSavedSnapshot=payload}
    }catch(_){}finally{if(fd>=0)try{hmFS.close(fd)}catch(_){}}
  }
  function renderFull(){
    if(aodStyle===0){for(let i=0;i<6;i++)lastSlotText.delete('aod'+i);if(aodTicks)set(aodTicks,hmUI.prop.VISIBLE,false);hideRim(aodFields);return}
    if(!aodTicks)aodTicks=img(0,0,'aod-ticks.png',A);else set(aodTicks,hmUI.prop.VISIBLE,true)
    if(!snapshotFields.every(v=>v&&v.length))loadSnapshot()
    const fallback=['DATE --','EST --:--','DIST -- KM','BATT --%','STEPS --','SUN --:--']
    snapshotFields.forEach((value,i)=>{if(value&&value.length)rim(i,[[value,'aod']],true);else rim(i,[[fallback[i],'aod']],true)})
  }
  const refresh=(force=false)=>{if(paused)return;const screen=hmSetting.getScreenType();if(!settingsRead||(force&&active()))readSetting();if(screen===hmSetting.screen_type.AOD){stop();clock(true);if(force||!fullRendered){renderFull();fullRendered=true}}else if(active()){applyTheme();fullRendered=false;start();updateNormal()}else stop()}
  const minute=time.event&&time.event.MINUTEEND!==undefined?time.event.MINUTEEND:hmSensor.event.MINUTEEND
  if(minute!==undefined)time.addEventListener(minute,refresh)
  this.cleanup=()=>{stop();if(minute!==undefined)time.removeEventListener(minute,refresh)}
  refresh(true)
  createWidget(hmUI.widget.IMG_CLICK,{x:105,y:78,w:270,h:110,src:'weather-tap.png',type:hmUI.data_type.WEATHER_CURRENT,show_level:N})
  // Transparent rim zones: tapping a World time (or TMR) slot opens Balance Timer.
  timerZones=TIMER_ZONE_BOXES.map(box=>{
    const zone=createWidget(hmUI.widget.IMG,{x:box[0],y:box[1],w:box[2],h:box[3],src:'timer-tap.png',show_level:N})
    zone.addEventListener(hmUI.event.CLICK_UP,()=>{if(active())hmApp.startApp({appid:TIMER_APP_ID,url:'page/index',name:'Balance Timer'})})
    return zone
  })
  updateTimerZones()
  const healthTap=createWidget(hmUI.widget.IMG,{x:170,y:298,w:140,h:76,src:'health-tap.png',show_level:N})
  healthTap.addEventListener(hmUI.event.CLICK_UP,()=>{if(active())hmApp.startApp({appid:1139582,url:'page/index',name:'Health Overview'})})
  createWidget(hmUI.widget.WIDGET_DELEGATE,{resume_call:()=>{stopCountdownPoll();paused=false;refresh(true)},pause_call:()=>{if(worldTimerOn){worldTimerOn=false;paintKind(1)}if(active())saveSnapshot();paused=true;stop()}})
 },
 onDestroy(){if(this.cleanup)this.cleanup()}
})
