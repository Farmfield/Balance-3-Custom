const fs=require('fs'),path=require('path');
const project=path.resolve(__dirname,'..');
function replaceOnce(source,anchor,replacement){if(source.split(anchor).length!==2)throw Error('Missing/ambiguous anchor: '+anchor.slice(0,90));return source.replace(anchor,replacement)}

let source=fs.readFileSync(path.join(project,'baseline-runtime.txt'),'utf8');
source=replaceOnce(source,"  img(0,0,'background.png')",`  let countdownPoll=null,countdownTemplate='00:00'
  function showWorldClock(){
    const c=readWorldClock(world,time.utc);label(1,'EST. ',c?pad(c.hour)+':'+pad(c.minute):'--:--')
  }
  function updateWorldOrTimer(fromFile=false){
    if(!active())return
    const state=readSharedTimer(fromFile),seconds=timerRemaining(state)
    if(seconds>0){
      countdownTemplate=state.durationSeconds>=36000?'00:00:00':state.durationSeconds>=3600?'0:00:00':'00:00'
      const value=(seconds>=3600?Math.floor(seconds/3600)+':':'')+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60)
      label(1,'TMR ',value)
      if(countdownPoll===null)countdownPoll=timer.createTimer(1000,1000,()=>updateWorldOrTimer(),{})
    }else{showWorldClock();stopCountdownPoll()}
  }
  function stopCountdownPoll(){
    if(countdownPoll!==null){const old=countdownPoll;countdownPoll=null;try{timer.stopTimer(old)}catch(_){}}
  }
  img(0,0,'background.png')`);
source=source.replace(/^const DESIGN = .*$/m,'const DESIGN = '+JSON.stringify(require('../metrics.json')))
const line="    const c=readWorldClock(world,time.utc);label(1,'EST. ',c?pad(c.hour)+':'+pad(c.minute):'--:--')";
const i=source.lastIndexOf(line);if(i<0)throw Error('Missing world field update');source=source.slice(0,i)+'    updateWorldOrTimer(true)'+source.slice(i+line.length);
source=replaceOnce(source,'  function stop(){normalListeners','  function stop(){stopCountdownPoll();normalListeners');
source=replaceOnce(source,'pause_call:()=>{if(active())saveSnapshot();paused=true;stop()}', 'pause_call:()=>{if(active()){showWorldClock();saveSnapshot()}paused=true;stop()}');
// Firmware can invalidate/pause an interval during a handoff without a paired
// delegate pause. Never let a cached handle prevent rearming on normal resume.
source=replaceOnce(source,'resume_call:()=>{paused=false;refresh(true)}','resume_call:()=>{stopCountdownPoll();paused=false;refresh(true)}');
source=replaceOnce(source,'  function rim(slot,parts,isAod=false){',`  const lastSlotText=new Map()
  function rim(slot,parts,isAod=false){
    const slotKey=(isAod?'aod':'normal')+slot,key=JSON.stringify(parts)+(slot===1&&!isAod?countdownTemplate:'')
    if(lastSlotText.get(slotKey)===key)return
    lastSlotText.set(slotKey,key)`);
source=replaceOnce(source,'if(aodStyle===0){if(aodTicks)',"if(aodStyle===0){for(let i=0;i<6;i++)lastSlotText.delete('aod'+i);if(aodTicks)");
source=replaceOnce(source,'    const total=list.reduce',`    const timed=slot===1&&!isAod&&parts[0][0]==='TMR '
    const advance=c=>timed&&/^[0-9]$/.test(c)?Math.max(...DESIGN.rimWidths.slice(1,11)):DESIGN.rimWidths[Math.max(0,DESIGN.chars.indexOf(c))]
    const reserved=timed?('TMR '+countdownTemplate).split('').map(c=>({c})):list
    const total=reserved.reduce`);
source=replaceOnce(source,'n+DESIGN.rimWidths[Math.max(0,DESIGN.chars.indexOf(c.c))],0)+2.35*(list.length-1)', 'n+advance(c.c),0)+2.78*(reserved.length-1)');
source=replaceOnce(source,'width=DESIGN.rimWidths[index]', 'width=advance(c.c)');
source=replaceOnce(source,"  const healthTap=",`  const timerTap=hmUI.createWidget(hmUI.widget.IMG,{x:370,y:65,w:110,h:155,src:'timer-tap.png',show_level:N})
  timerTap.addEventListener(hmUI.event.CLICK_UP,()=>{if(active())hmApp.startApp({appid:TIMER_APP_ID,url:'page/index'})})
  const healthTap=`);
source=source.replaceAll("EST. ","EST ")
source=fs.readFileSync(path.join(project,'modern-adapter.txt'),'utf8')+'\n'+source;
fs.writeFileSync(path.join(project,'watchface/index.js'),source);
console.log('Timer API 3 runtime generated: shared app deadline, curved countdown, no polling in AOD or idle.');

