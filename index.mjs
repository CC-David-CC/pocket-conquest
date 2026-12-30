import {connectGameFiles} from '@webos/learning-game-core/workspace';
import {mount as mountTable} from './table.mjs';
import {PocketConquestSession as Game} from './model.mjs';
import {goalOf,progress,missionOf,PORTS,FACTIONS,SEAS,REGIONS,lastRound,path} from './archipelago.mjs';
import {el,button,tool,pane,journal,Mixer,bindWindow,syncSound,setText} from './cabinet.mjs';
import {chart,portrait,faction} from './chart.mjs';
import {screens,standings,ledger,logText,row,stack} from './screens.mjs';
import {broadside,effects} from './broadside.mjs';

const PHASE={reinforce:'Reinforce',attack:'Attack',fortify:'Fortify',over:'Results'};
const human=s=>s.players[s.currentPlayer].kind==='human';
const multi=s=>s.players.filter(p=>p.kind==='human').length>1;
const count=n=>n+(n===1?' ship':' ships');
const byId=(s,i)=>s.territories[i];

export function mount(host={},options={}){
  // The text board remains playable on DOM-only hosts without a 2D renderer.
  if(!globalThis.document?.createElement('canvas')?.getContext?.('2d'))return mountTable(host,options);
  const controller=new AbortController(),{signal}=controller;
  const store=journal(host,'pocket-conquest'),audio=new Mixer(store),fx=effects(audio);
  const root=el('div','window-content pocket-conquest-app');
  const shell=el('div','ks-cd pc-shell'),cover=el('main','cd-home'),play=el('main','pc-play');
  const tools=el('header','pc-tools'),fileBar=el('div','pc-filebar');
  const sound=tool('sound','Mute',()=>audio.toggle());
  const how=tool('help','How to play',()=>ui.guide());
  const settings=tool('settings','Options',()=>ui.settings());
  const menu=tool('menu','Game menu',()=>ui.pause());
  const info=tool('files','Captain’s log',()=>ui.intel());
  const zoom=button('+',()=>{map.zoom(map.zoomed?1:1.65);updateZoom()},'cd-icon pc-zoom');
  const updateZoom=()=>{
    setText(zoom,map.zoomed?'−':'+');
    zoom.title=map.zoomed?'Reset chart':'Zoom in';
    zoom.setAttribute('aria-label',zoom.title);
  };
  tools.append(fileBar,zoom,info,how,sound,settings,menu);
  const top=el('header','pc-bar'),badge=el('div','pc-captain'),label=el('h2'),phase=el('b','pc-phase');
  const ticker=el('div','pc-current');
  ticker.append(label,phase);top.append(badge,ticker);
  const grid=el('div','pc-layout'),sea=el('section','pc-map');
  sea.setAttribute('aria-label','Islands of the Lantern Straits');
  const side=el('aside','pc-desk'),mission=el('button','pc-objective');
  mission.type='button';mission.onclick=()=>ui.intel();
  const objective=el('b'),status=el('span');mission.append(objective,status);
  const intel=el('div','pc-intel');
  const directive=el('div','pc-directive');
  const headline=el('b'),hint=el('span');
  directive.append(headline,hint);
  directive.setAttribute('aria-live','polite');directive.setAttribute('aria-atomic','true');
  const commands=el('div','conquest-controls');
  const next=button('',advance,'cd-primary pc-next');
  const undo=tool('back','Undo last order',reverse);
  const alternate=button('',secondary,'pc-alt');
  const reserve=button('Reserves +2',supply,'pc-order');
  reserve.title='Use your order to add two ships here, or save the order for a barrage in battle';
  commands.append(undo,alternate,reserve,next);
  const footer=el('div','pc-deck');footer.append(directive,commands);
  side.append(mission,intel);grid.append(sea,side);
  play.append(top,grid,footer);
  const message=el('div','cd-toast');message.hidden=true;message.setAttribute('role','status');
  shell.append(cover,play,tools,message);root.append(shell);
  // The parent of header must be the app shell for the Files transfer lock.
  const dialog=pane(shell);
  let game=new Game('conquest-'+Date.now(),options.players||3,options.difficulty||2);
  let pending=null;
  try{
    const raw=store.read('quick');
    if(raw){
      const session=Game.fromSave(raw);
      if(session.phase!=='over')pending=session;
    }
  }catch{/* A rejected recovery never obscures the menu or a named file. */}
  let active=false,opened=false,ended=false,disposed=false,selected=null,mode='single';
  let timer=0,noticeTimer=0,saveTimer=0,fast=false,combat=null,pulse=null;
  let moving=false,history=[],summary='',files,details,mutation;
  const map=chart(sea,choose,signal);
  const scaleObserver=new MutationObserver(updateZoom);
  scaleObserver.observe(sea,{attributes:true,attributeFilter:['class']});
  const ui=screens({dialog,audio,store,launch,current:()=>game.state,begin,reenter,home,available:()=>active,
    openFiles:()=>{if(details)details.open=true},hasFiles:()=>!!details,
    canContinue:()=>opened?game.phase!=='over':!!pending});
  function sync(){
    syncSound(shell,audio,sound);
    if(active)render();
  }
  audio.onchange=sync;
  function notice(text){
    clearTimeout(noticeTimer);setText(message,text);message.hidden=false;
    noticeTimer=setTimeout(()=>{message.hidden=true},2350);
  }
  function save(now=false){
    clearTimeout(saveTimer);
    if(!opened||disposed||!store.current())return;
    const flush=()=>{
      if(!disposed&&opened&&store.current())store.write('quick',game.phase==='over'?null:game.encodeSave());
    };
    if(now)flush();else saveTimer=setTimeout(flush,120);
  }
  function allowed(){
    return active&&!disposed&&store.current()&&!shell.inert&&!details?.open&&!document.hidden;
  }
  function stop(){
    clearTimeout(timer);timer=0;
    combat?.suspend();
    fast=false;
  }
  function suspend(){
    if(disposed)return;
    stop();save(true);
    if(details?.open)details.open=false;
    if(active&&!dialog.visible&&game.phase!=='over'&&!shell.inert)ui.pause();
  }
  function tune(name){void audio.play(name)}
  const unbind=bindWindow(shell,signal,audio,suspend);
  function showBoard(on){
    active=on;cover.hidden=on;play.hidden=!on;
    menu.hidden=info.hidden=zoom.hidden=!on;
    how.hidden=settings.hidden=on;
    shell.classList.toggle('pc-at-sea',on);
  }
  function reset(){
    combat?.dispose();combat=null;stop();moving=false;
    history=[];selected=pulse=null;mode='single';summary='';
    ended=false;map.reset();dialog.hide();message.hidden=true;
  }
  function home(){
    if(disposed)return;
    save(true);reset();showBoard(false);ui.title(cover);tune('straits');
    cover.querySelector('button')?.focus({preventScroll:true});
  }
  function begin(){
    if(disposed||!opened)return;
    showBoard(true);render();tune(game.phase==='over'&&game.players[game.winner]?.kind==='human'?'salute':'flotilla');
    if(game.phase==='over'){complete();return}
    if(!human(game.state))schedule();
  }
  function restore(snapshot){
    const nextGame=Game.fromSave(snapshot);
    if(disposed)return;
    reset();game=nextGame;opened=true;pending=null;
    if(details)details.open=false;
    begin();
    if(multi(game.state)&&human(game.state)&&game.phase!=='over')ui.pass();
  }
  async function launch(opts){
    if(disposed||moving||!store.current())return;
    const session=opts.legacy?new Game(opts.seed,opts.players,opts.difficulty):Game.sail(opts);
    const text=session.encodeSave();
    moving=true;stop();
    try{
      if(files.newDocument){
        const ok=await files.newDocument(text);
        if(!ok)return;
      }else restore(text);
      if(!disposed){fx.order();save(true)}
    }finally{moving=false}
  }
  function reenter(){
    if(!opened&&pending){restore(pending.encodeSave());return}
    if(opened){begin();if(multi(game.state)&&human(game.state))ui.pass()}
  }
  function complete(){
    stop();save(true);
    if(ended||disposed)return;
    ended=true;
    tune(game.players[game.winner]?.kind==='human'?'salute':'straits');
    ui.finish();
  }
  function render(){
    if(!active||disposed)return;
    const s=game.state,v=s.voyage,m=missionOf(s);
    const id=s.currentPlayer,captain=FACTIONS[id],over=s.phase==='over',watch=!human(s)&&!over;
    const reinforce=s.phase==='reinforce',strike=s.phase==='attack';
    const legal=selected===null||watch||over?[]:strike?game.legalAttacks():reinforce?[]:game.legalFortifies();
    const aims=new Set(legal.filter(e=>e.from===selected).map(e=>e.to));
    map.update(s,selected,aims,pulse,audio.options.contrast);
    if(badge.dataset.id!==String(id)){
      badge.dataset.id=String(id);badge.replaceChildren(portrait(id));faction(top,id);
    }
    setText(label,captain.name);
    const n=v?.round??s.turn;
    const limit=lastRound(m);
    setText(phase,`${v?'Round':'Turn'} ${limit?Math.min(n,limit)+'/'+limit:n}   ·   ${watch?'Rival turn':PHASE[s.phase]}`);
    setText(objective,goalOf(s));
    setText(status,progress(s,m?0:id));
    mission.title=(m?.hint||'Inspect the fleet and recent orders')+' '+progress(s,m?0:id);
    intel.replaceChildren(standings(s),el('div','cd-sub','Recent orders'),ledger(s,5));
    if(m&&v.ledger.length<3)intel.append(el('p','pc-advice',m.hint));
    const here=byId(s,selected),ready=v?.order==='ready';
    undo.disabled=!history.length;
    undo.hidden=watch||over;
    next.disabled=false;
    alternate.hidden=true;
    reserve.hidden=!(ready&&(strike||reinforce)&&!watch);
    reserve.disabled=!here||here.owner!==id;
    setText(reserve,'Reserves +2');
    if(over){
      setText(headline,FACTIONS[s.winner].name+' wins');
      setText(hint,'Inspect the final chart or return to the results.');
      setText(next,'Results');
    }else if(watch){
      setText(headline,captain.captain+' is moving');
      setText(hint,summary||'Watch the chart or skip ahead to your turn.');
      setText(next,fast?'Playing…':'Fast forward');
      next.disabled=fast;
    }else if(reinforce){
      const left=s.reinforcements;
      setText(headline,left?count(left)+' to place':'Fleet deployed');
      const action=mode==='all'?'Tap a friendly island to place all ships.':
        v?.mission===0&&!here&&v.round===1?'Tap a blue star near a gold ring to add a ship.':'Tap a '+captain.mark+' island to add a ship.';
      setText(hint,(left?(here?PORTS[selected]+' · '+count(here.armies)+'  ·  ':'')+action:
        ready?'Your order can add ships or fire a barrage in battle.':'Select Attack to choose a route.'));
      setText(next,left?'Place all':'Attack');
      if(mode==='all'&&left)setText(next,'Place one');
    }else if(strike){
      const attacks=game.legalAttacks();
      setText(headline,here?PORTS[selected]+' · '+count(here.armies):'Choose a fleet');
      setText(hint,here?aims.size?'Tap a lit rival to preview the odds.':here.armies===1?'One guard must stay. Choose another fleet.':'No rivals in range. Choose a border port.':
        attacks.length?'Choose a border port with at least two ships.':'No attacks available. Fortify or end your turn.');
      setText(next,'Fortify');
      alternate.hidden=false;setText(alternate,'End turn');
    }else{
      setText(headline,v?.moved?'Fleet moved':here?PORTS[selected]+' · '+count(here.armies):'Regroup');
      setText(hint,v?.moved?'End your turn when ready.':here?'Choose a linked friendly port.':'Transfer ships along a friendly route, or pass.');
      setText(next,'End turn');
    }
    if(ready&&!reserve.hidden)reserve.setAttribute('aria-label','Reserves +2');
  }
  function checkpoint(){
    history.push({save:game.encodeSave(),selected});
    if(history.length>24)history.shift();
  }
  function reverse(){
    if(!history.length||dialog.visible||!allowed())return;
    const entry=history.pop();
    game=Game.fromSave(entry.save);selected=entry.selected;mode='single';pulse=null;
    fx.order();render();save();
  }
  function placed(id,n){
    checkpoint();game.placeReinforcement(id,n);selected=id;mode='single';
    fx.place(id,n>1);save();render();
  }
  function supply(){
    if(selected===null||!allowed()||game.state.voyage?.order!=='ready')return;
    checkpoint();game.supply(selected);fx.place(selected,true);render();save();
  }
  function choose(i){
    if(!allowed()||dialog.visible)return;
    const s=game.state,t=byId(s,i),mine=t.owner===s.currentPlayer;
    const desc=()=>notice(PORTS[i]+' · '+SEAS[REGIONS.indexOf(t.region)]+' · '+FACTIONS[t.owner].name+' · '+count(t.armies));
    if(!human(s)||s.phase==='over'){desc();return}
    if(s.phase==='reinforce'){
      if(!mine){desc();return}
      if(s.reinforcements){placed(i,mode==='all'?s.reinforcements:1);return}
      selected=i;
    }else if(s.phase==='attack'){
      if(mine)selected=selected===i?null:i;
      else if(selected===null){notice('Choose one of your fleets first.');return}
      else if(game.legalAttacks().some(m=>m.from===selected&&m.to===i)){
        const from=selected;
        combat=broadside({dialog,game,from,to:i,fx,audio,allowed,
          changed(){history=[];save(true);render()},
          after(){
            combat=null;
            selected=byId(game.state,i).owner===s.currentPlayer?i:byId(game.state,from).armies>1?from:null;
            render();if(game.phase==='over')complete();
          }});
        return;
      }else{notice('Follow a dotted route to a neighboring rival.');return}
    }else{
      if(!mine||s.voyage?.moved){desc();return}
      if(selected===i)selected=null;
      else if(selected!==null){
        const move=game.legalFortifies().find(m=>m.from===selected&&m.to===i);
        if(!move){notice('These islands need a friendly route.');return}
        transfer(move);return;
      }else if(t.armies>1)selected=i;
      else {notice('One guard must stay in port.');return}
    }
    audio.click();render();
  }
  function transfer({from,to,max}){
    const s=game.state;
    const slider=el('input');slider.type='range';slider.min=1;slider.max=max;slider.value=max;
    slider.setAttribute('aria-label','Ships to transfer');
    const quantity=el('h3','',count(max));
    slider.oninput=()=>setText(quantity,count(+slider.value));
    const route=path(s,from,to,s.currentPlayer).map(i=>PORTS[i]).join(' → ');
    const body=stack(el('p','',route),quantity,slider,el('p','cd-note','Leave at least one guard at the origin.'),
      row(button('Cancel',dialog.hide),button('Transfer',()=>{
        checkpoint();game.fortify(from,to,+slider.value);fx.place(to,true);selected=null;
        dialog.hide();render();save();
      },'cd-primary')));
    dialog.show('Fortify '+PORTS[to],body);
  }
  function secondary(){
    if(!allowed()||dialog.visible)return;
    if(game.phase==='attack')endTurn();
  }
  function advance(){
    if(!allowed()||dialog.visible)return;
    if(game.phase==='over'){ui.finish();return}
    if(!human(game.state)){
      stop();fast=true;render();schedule();return;
    }
    if(game.phase==='reinforce'){
      if(game.reinforcements){
        if(selected===null){mode=mode==='single'?'all':'single';render()}
        else placed(selected,game.reinforcements);
        return;
      }
      checkpoint();game.finishReinforcement();
      if(!game.legalAttacks().some(a=>a.from===selected))selected=null;
    }else if(game.phase==='attack'){
      checkpoint();game.finishAttack();selected=null;
    }else{endTurn();return}
    fx.order();render();save();
  }
  function endTurn(){
    history=[];selected=pulse=null;summary='';mode='single';fast=false;
    game.endTurn();fx.order();render();save(true);
    if(game.phase==='over')complete();
    else if(human(game.state))ui.pass();else schedule();
  }
  function schedule(ms=380){
    clearTimeout(timer);timer=0;
    if(!allowed()||dialog.visible||moving||game.phase==='over'||human(game.state))return;
    timer=setTimeout(step,fast?12:ms);
  }
  function step(){
    timer=0;
    if(!allowed()||dialog.visible||moving||game.phase==='over'||human(game.state))return;
    let ms=350;
    const start=game.currentPlayer;
    for(let i=0;i<(fast?30:1);i++){
      const action=game.aiStep();
      const report=game.state.voyage?.ledger.at(-1);
      if(report)summary=logText(report);
      if(!fast){
        pulse=action.to??action.territory??null;
        if(action.action==='attack'){
          fx.guns(1,true);
          if(action.result.captured)fx.take();
          ms=action.result.captured?800:540;
        }else if(pulse!==null)fx.place(pulse,false);
        else ms=120;
      }
      if(game.phase==='over'||game.currentPlayer!==start)break;
    }
    if(game.currentPlayer!==start)pulse=null;
    render();save();
    if(game.phase==='over'){complete();return}
    if(human(game.state)){
      fast=false;summary='';fx.order();save(true);
      if(multi(game.state))ui.pass();
      else notice('Your turn · '+count(game.reinforcements)+' arrived');
    }else schedule(ms);
  }
  shell.addEventListener('keydown',e=>{
    if(e.defaultPrevented||dialog.visible||details?.open||e.target.matches('input,select,textarea'))return;
    const key=e.key.toLowerCase();
    if(e.altKey||e.metaKey||e.ctrlKey&&key!=='z')return;
    if(key==='m')audio.toggle();
    else if(!active)return;
    else if(key==='escape'||key==='p')ui.pause();
    else if(key==='z'&&e.ctrlKey)reverse();
    else if(key==='+'||key==='=')map.zoom(1.7);
    else if(key==='-'||key==='0')map.reset();
    else if(!map.move(key))return;
    e.preventDefault();e.stopPropagation();
  },{signal});
  shell.addEventListener('pointerdown',e=>{if(details?.open&&!details.contains(e.target))details.open=false},{signal,capture:true});
  // When a reference panel closes, restart a waiting AI only after the host,
  // any document picker, and the dialog are all interactive again.
  function wake(){
    if(disposed||!active||combat)return;
    if(!allowed()||dialog.visible){clearTimeout(timer);timer=0;return}
    if(!timer)schedule();
  }
  files=connectGameFiles(host,{header:tools,id:'pocket-conquest',title:'Pocket Conquest',
    serialize:()=>game.encodeSave(),restore});
  details=tools.querySelector('details');
  if(details){
    fileBar.append(details);
    details.querySelector('summary').title='Game files';
    details.addEventListener('toggle',wake,{signal});
    details.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        details.open=false;details.querySelector('summary').focus();e.stopPropagation();
      }
    },{signal});
  }else fileBar.hidden=true;
  mutation=new MutationObserver(wake);
  mutation.observe(shell,{attributes:true,attributeFilter:['inert']});
  mutation.observe(dialog.shade,{attributes:true,attributeFilter:['hidden']});
  updateZoom();sync();home();
  const ready=Promise.resolve(files.ready).then(()=>{if(!disposed&&active){render();wake()}});
  function dispose(){
    if(disposed)return;
    save(true);disposed=true;
    clearTimeout(saveTimer);clearTimeout(noticeTimer);stop();combat?.dispose();
    controller.abort();mutation.disconnect();scaleObserver.disconnect();map.dispose();unbind();
    files.dispose?.();root.replaceChildren();
  }
  host.signal?.addEventListener('abort',dispose,{once:true,signal});
  return {element:root,get session(){return game},ready,requestClose:files.requestClose,dispose};
}
