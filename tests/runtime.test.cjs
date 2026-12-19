const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const runtime = fs.readFileSync(path.join(root, 'watchface/index.js'), 'utf8');

test('manifest keeps the registered face identity', () => {
  assert.equal(manifest.app.appType, 'watchface');
  assert.equal(manifest.app.appId, 1141726);
  assert.equal(manifest.app.version.name, require('../package.json').version);
  assert.deepEqual(manifest.targets['active-max'].platforms.map(p => p.deviceSource).sort(),
    [9568512, 9568513, 9568515, 9572608, 9572609, 9572611]);
});

test('runtime keeps the paired timer protocol', () => {
  assert.match(runtime, /balance21-timer/);
  assert.match(runtime, /readSharedTimer/);
  assert.match(runtime, /timer-tap\.png/);
  assert.match(runtime, /TIMER_APP_ID/);
  assert.match(runtime, /countdownTemplate/);
  assert.match(runtime, /updateWorldOrTimer/);
});

test('the timer tap target asset is packaged', () => {
  assert.ok(fs.existsSync(path.join(root, 'assets/active-max/timer-tap.png')));
});

const vm=require('node:vm')
test('white Balance 3 digits on both sides, only AOD editor, live battery and companion timer',()=>{
  let now=100000, tick, face, launched, battery=78, state=''
  const widgets=[], sensors={}
  const ids=new Proxy({}, {get:(_,key)=>key})
  class Sensor {
    getHours(){return 10} getMinutes(){return 9} getTime(){return now}
    getDay(){return 5} getDate(){return 27} getMonth(){return 11}
    getCurrent(){return battery} getLast(){return this.bpm ?? 78}
    getInfo(){return {hour:4,minute:9}}
    getForecastWeather(){return {forecastData:{data:[{index:0,low:19,high:26}]}}}
    onChange(fn){this.change=fn} onLastChange(fn){this.last=fn}
    onPerMinute(fn){this.minute=fn} offChange(){} offLastChange(){}
  }
  const modules={
    '@zos/ui':{widget:ids,show_level:ids,prop:ids,align:ids,event:ids,data_type:ids,
      createWidget(type,props){
        const w={type,...props,setProperty(key,v){if(key==='MORE')Object.assign(this,v);else this[key]=v},
          getProperty(k){return k==='TEXT'?'21':this.default_type},addEventListener(_,fn){this.tap=fn}}
        widgets.push(w)
        return w
      }},
    '@zos/app':{getScene:()=>1,SCENE_WATCHFACE:1,SCENE_AOD:2},
    '@zos/router':{launchApp:p=>launched=p.appId},'@zos/fs':{},
    '@zos/sensor':new Proxy({},{get:(_,n)=>class extends Sensor{constructor(){super();sensors[n]=this}}}),
    '@zos/share-storage':{TypedStorage:class{},FileSystem:class{readFileSync(){return state}}}
  }
  vm.runInNewContext(runtime,{__$$R$$__:n=>modules[n],WatchFace:w=>face=w,Date:class extends Date{static now(){return now}},
    setInterval(fn){tick=fn;return 1},clearInterval(){tick=null}})
  face.build()
  assert.equal(widgets.filter(w=>w.type==='WATCHFACE_EDIT_GROUP').length,1)
  assert.deepEqual(widgets.filter(w=>w.src?.startsWith('time/balance3/hour/')).map(w=>w.src.split('/').pop()),['colon.png','1.png','0.png','0.png','9.png'])
  const hr=widgets.find(w=>w.y===321)
  const weatherIcon=widgets.find(w=>w.src?.startsWith('weather/'))
  const temp=widgets.find(w=>w.y===122)
  assert.equal(weatherIcon.w,55)
  assert.equal(weatherIcon.h,55)
  assert.equal(weatherIcon.y,114)
  assert.equal(weatherIcon.x,200)
  assert.equal(temp.x,weatherIcon.x+56)
  assert.equal(hr.x,228)
  sensors.HeartRate.bpm=123
  sensors.HeartRate.last()
  assert.equal(hr.text,'123')
  assert.equal(hr.y,321)
  assert.equal(hr.x,228)
  const meter=widgets.find(w=>w.src?.startsWith('battery/'))
  assert.equal(meter.src,'battery/4.png')
  for(const [v,bars] of [[0,0],[1,1],[20,1],[21,2],[60,3],[80,4],[100,5],[NaN,0]]){
    battery=v;sensors.Battery.change();assert.equal(meter.src,'battery/'+bars+'.png')
  }
  widgets.find(w=>w.src==='timer-tap.png').tap()
  assert.equal(launched,1139772)
  const delegate=widgets.find(w=>w.resume_call)
  delegate.pause_call()
  state=JSON.stringify({version:1,state:'running',durationSeconds:65,endMs:now+65000,token:'test'})
  delegate.resume_call()
  const chars=require('../metrics.json').chars
  const read=()=>widgets.filter(w=>w.src?.startsWith('rim/white/')&&w.x>300&&w.y<224&&w.VISIBLE!==false&&w.angle>=30&&w.angle<90).map(w=>chars[parseInt(path.basename(w.src))]).join('')
  assert.equal(read(),'TMR 01:05')
  now+=1000;tick();assert.equal(read(),'TMR 01:04')
  now+=64000;tick();assert.equal(read(),'EST 04:09')
  assert.equal(tick,null)
  for(const w of widgets)if(w.src)assert.ok(fs.existsSync('assets/active-max/'+w.src),w.src)
})
