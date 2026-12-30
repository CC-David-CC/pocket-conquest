import {el,button,soundPanel,setText} from './cabinet.mjs';
import {FACTIONS,PORTS,TACTICS,LAYOUTS,RULES,SEAS,REGIONS,MISSIONS,goalOf,progress,objectiveTip,missionOf,fleet,starsFor} from './archipelago.mjs';
import {portrait,faction} from './chart.mjs';

export const row=(...nodes)=>{const n=el('div','cd-row');n.append(...nodes);return n};
export const stack=(...nodes)=>{const n=el('div','cd-stack');n.append(...nodes);return n};
const primary=(text,action)=>button(text,action,'cd-primary');
const total=(n,noun)=>n+' '+noun+(n===1?'':'s');
const p=text=>el('p','',text);
const note=text=>el('p','cd-note',text);
const head=text=>el('h3','',text);
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const grade=s=>s.players.find(x=>x.kind==='ai')?.difficulty||2;
const humanCount=s=>s.players.filter(x=>x.kind==='human').length;
const randSeed=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
const badge=(captain,who,summary)=>{
  const card=faction(row(portrait(captain),stack(head(who),p(summary))),captain);
  card.classList.add('pc-callout');
  return card;
};
function select(label,choices,index,onchange){
  const wrap=el('label','pc-select',label),select=el('select');
  for(const [i,choice] of choices.entries()){
    const o=el('option','',choice);o.value=String(i);select.append(o);
  }
  select.selectedIndex=index;
  select.onchange=()=>onchange(select.selectedIndex);
  wrap.append(select);
  return wrap;
}
export function logText([,id,kind,from,to,value]){
  const name=FACTIONS[id].mark+' '+PORTS[from];
  switch(kind){
    case 'take':return name+' took '+PORTS[to];
    case 'fire':return name+' → '+PORTS[to]+`  (−${Math.floor(value/10)} / −${value%10})`;
    case 'barrage':return name+' shelled '+PORTS[to]+'  −'+value;
    case 'move':return name+' → '+PORTS[to]+'  +'+value;
    case 'supply':return name+' reserves  +'+value;
    default:return name+' reinforced  +'+value;
  }
}
export function standings(s){
  const table=el('table','pc-standings');
  const tr=el('tr');
  for(const h of ['Fleet','Ports','Ships','Next'])tr.append(el('th','',h));
  table.append(tr);
  for(const {id} of s.players){
    const f=FACTIONS[id],stats=fleet(s,id);
    const r=faction(el('tr'),id);
    r.append(el('th','',f.mark+' '+f.name),el('td','',stats.ports),el('td','',stats.ships),el('td','','+'+stats.income));
    table.append(r);
  }
  return table;
}
export function ledger(s,n=48){
  const list=el('ol','pc-ledger');
  const entries=s.voyage?.ledger.slice(-n).reverse()||[];
  for(const entry of entries){
    const li=faction(el('li'),entry[1]);
    li.append(el('span','',entry[0]),el('b','',logText(entry)));list.append(li);
  }
  if(!entries.length)list.append(el('li','','The log will fill as orders are carried out.'));
  return list;
}

export function screens({dialog,audio,store,launch,current,begin,reenter,home,available,openFiles,hasFiles,canContinue}){
  const close=dialog.hide;
  function settings(back=close){
    const body=stack(soundPanel(audio),note('Quick resume · '+store.location),
      button('Art & music',()=>credits(()=>settings(back))));
    dialog.show('Options',body,back);
  }
  function credits(back){
    dialog.show('The shipyard',stack(
      head('Pocket Conquest'),p('The Lantern Straits · A strategy game for one to three captains.'),
      head('Score'),p('The Straits, Flotilla and Salute were created for this game with OpenAI Sound. The cannon fire, rigging and bells are synthesized as you play.'),
      head('Paint & type'),p('The islands, captains and fleets were illustrated with OpenAI image generation. Cinzel is by Natanael Gama.'),
      button('Back',back)),back);
  }
  function guide(back=close){
    const box=stack(
      badge(0,'Mara Vey','You command the blue fleet in the campaign. Follow the gold rings to find your objective.'),
      head('1   Reinforce'),p('Tap a friendly island to add a ship. Use Place all to send your whole reinforcement to the selected island. Get at least three ships per turn, one per three ports and two more for every region you completely hold.'),
      head('2   Attack'),p('Pick an island with two or more ships, then a lit rival connected by a dotted route. You can attack as many times as you like. Leave one ship behind.'),
      p('Roll up to three dice against up to two. Compare the highest pair, then the second pair. The lower roll loses a ship and ties favor the defender. The odds show your losses first, followed by theirs.'),
      p('Press attack keeps firing until you take the island, run out of ships or stop. After the first shot it uses maximum dice. Advance all sends every spare ship into a captured port. Advance dice sends one per attack die.'),
      head('One order per turn'),p('Request two reserve ships at a friendly island, or use Barrage in battle to sink up to two enemy ships. A barrage always leaves one defender. Unused orders expire.'),
      head('3   Fortify'),p('Once per turn, transfer ships between two islands linked by a friendly route. Then end your turn.'),
      head('Chart & keys'),p('Pinch to zoom and drag to pan. Use the arrows or WASD to move, Space or Enter to select, Ctrl+Z to undo, + and − to zoom, 0 to reset, M for sound and Esc to pause or go back.'),
      head('Saves'),p('Quick resume keeps the latest voyage in '+store.location.toLowerCase()+'.'+(hasFiles()?' Game files lets you save a named copy or open another game. Guest files are temporary.':'')),
      primary('Understood',back));
    dialog.show('How to play',box,back);
  }
  function records(){
    const v=store.read('medals')||{};
    return MISSIONS.map((_,i)=>[1,2,3].map(d=>[1,2,3].includes(v[i+'-'+d])?v[i+'-'+d]:0));
  }
  function campaign(){
    const medals=records();
    const tally=medals.reduce((n,a)=>n+Math.max(...a),0);
    const list=stack(el('div','cd-sub',`Lantern Straits   •   ${tally} / 18 stars`));
    for(const [i,m] of MISSIONS.entries()){
      const b=button('',()=>brief(i,campaign),'pc-mission');
      const token=el('i','pc-destination');
      const sprite=[1,2,5,1,11,10][i];
      token.style.backgroundPosition=(sprite%4*100/3)+'% '+(Math.floor(sprite/4)*50)+'%';
      b.append(token,el('span','',`${i+1}. ${m.title}`),el('span','pc-stars',stars(Math.max(...medals[i]))));
      list.append(b);
    }
    dialog.show('Campaign chart',list);
  }
  let rank=store.read('rank',2);
  if(![1,2,3].includes(rank))rank=2;
  function brief(i,back=close){
    const m=MISSIONS[i],score=records()[i],status=note('');
    const render=()=>{
      setText(status,TACTICS[rank-1]+'   ·   Best '+stars(score[rank-1]));
    };
    const body=stack(
      badge(0,`Voyage ${i+1} of ${MISSIONS.length}`,m.prologue),
      head(m.goal),note(objectiveTip(m)),
      select('Opposition',TACTICS,rank-1,n=>{rank=n+1;store.write('rank',rank);render()}),
      status,row(button('Campaign chart',campaign),primary('Set sail',()=>launch({mission:i,difficulty:rank,seed:randSeed()})))
    );
    render();
    dialog.show(m.title,body,back);
  }
  function play(){
    const i=records().findIndex(r=>Math.max(...r)===0);
    if(i<0)campaign();else brief(i);
  }
  function custom(local){
    let players=local?2:3,humans=local?2:1,layout=0,difficulty=rank,rule=0;
    const preview=el('div','pc-portraits');
    const options=local?['Two captains','Two + computer','Three captains']:['Two fleets','Three fleets'];
    const strength=select('Opposition',TACTICS,difficulty-1,i=>difficulty=i+1);
    const refresh=()=>{
      strength.hidden=humans===players;
      preview.replaceChildren();
      for(let i=0;i<players;i++){
        const n=faction(stack(portrait(i),el('b','',FACTIONS[i].name),note(i<humans?'Player '+(i+1):'Computer')),i);
        preview.append(n);
      }
    };
    const mode=select('Fleets',options,local?0:1,i=>{
      players=i===0?2:3;humans=!local?1:i===2?3:2;refresh();
    });
    const seed=el('input');seed.maxLength=40;seed.placeholder='Random';seed.type='text';
    const label=el('label','pc-select','Chart code');label.append(seed);
    const body=stack(preview,mode,strength,select('Routes',LAYOUTS,0,i=>layout=i),
      select('Victory',Object.values(RULES),0,i=>rule=i),label,
      note('Repeat a chart code with the same choices to replay the same rolls.'),
      primary('Set sail',()=>launch({seed:seed.value.trim()||randSeed(),rule:Object.keys(RULES)[rule],players,humans,layout,difficulty})));
    refresh();
    dialog.show(local?'Pass & play':'Skirmish',body);
  }
  function intel(back=close){
    const s=current(),m=missionOf(s),id=m?0:s.currentPlayer;
    const owners=REGIONS.map(region=>s.territories.filter(t=>t.region===region));
    const body=stack(head(goalOf(s)),p(progress(s,id)),standings(s));
    if(m)body.append(note(m.hint),note(objectiveTip(m)));
    body.append(head('Region income'));
    for(const [i,group] of owners.entries()){
      const counts=s.players.map(q=>group.filter(t=>t.owner===q.id).length);
      const report=row(el('strong','',SEAS[i]));
      counts.forEach((n,i)=>report.append(faction(el('b','pc-counts',FACTIONS[i].mark+' '+n+(n===6?' (+2)':'')),i)));
      body.append(report);
    }
    body.append(head('Recent orders'),ledger(s),note(`${LAYOUTS[s.voyage?.layout??0]}   ·   Code ${s.seed.slice(0,160)}`),button('Back',back));
    dialog.show("Captain’s log",body,back);
  }
  function pause(){
    if(dialog.visible||!available())return;
    const s=current(),m=missionOf(s);
    const body=stack(head(m?.title||goalOf(s)),note(`Round ${s.voyage?.round??s.turn}  ·  Quick resume in ${store.location.toLowerCase()}`),
      primary('Resume',resume),row(button('Captain’s log',()=>intel(pauseFrom)),button('How to play',()=>guide(pauseFrom))),
      row(button('Options',()=>settings(pauseFrom)),...(hasFiles()?[button('Game files',()=>{close();openFiles()})]:[])),
      row(button('Restart',()=>restart(s)),button('Title screen',()=>{close();home()})));
    dialog.show('Paused',body,resume);
  }
  function pauseFrom(){close();pause()}
  function resume(){close();audio.unlock();begin()}
  function restart(s){
    const v=s.voyage;
    launch({legacy:!v,seed:s.seed,players:s.players.length,mission:v?.mission??-1,
      difficulty:grade(s),humans:humanCount(s),layout:v?.layout??0,rule:missionOf(s)?'dominion':v?.rule});
  }
  function pass(){
    const s=current(),id=s.currentPlayer,f=FACTIONS[id];
    const ready=()=>{close();begin()};
    dialog.show('Pass the helm',stack(badge(id,'Player '+(id+1),f.name+' · '+f.captain),p(`Round ${s.voyage.round}. Pass the device to the next captain.`),primary('Take command',ready)),ready);
  }
  function finish(){
    const s=current(),id=s.winner,success=s.players[id]?.kind==='human',m=missionOf(s),v=s.voyage;
    const title=humanCount(s)>1?FACTIONS[id].name+' wins':success?'Victory!':'Voyage lost';
    const body=stack(badge(id,FACTIONS[id].captain,FACTIONS[id].name+' · '+fleet(s,id).ports+' islands'));
    if(m&&success){
      const medal=starsFor(s),old=records()[v.mission][grade(s)-1];
      const data=store.read('medals');
      store.write('medals',{...(data&&typeof data==='object'?data:{}),[v.mission+'-'+grade(s)]:Math.max(medal,old)});
      body.append(el('div','pc-stars pc-final',stars(medal)),p(m.epilogue),note(objectiveTip(m)));
    }else if(m){
      body.append(head(s.result==='tide-out'?'The tide has turned.':s.result==='beacon-lost'?'A lighthouse has fallen.':'The final port has fallen.'),p(m.hint));
    }
    if(v)body.append(note(`${total(v.round-(s.result==='tide-out'||m?.watch&&v.round>4?1:0),'round')} · ${total(v.battles,'volley')} · North Star lost ${total(v.lost,'ship')}`));
    body.append(standings(s));
    const next=m&&success&&v.mission<MISSIONS.length-1;
    if(next)body.append(primary('Next voyage',()=>brief(v.mission+1,finish)));
    else if(m&&success)body.append(primary('Campaign chart',campaign));
    body.append(row(button('Play again',()=>restart(s)),button('Review chart',close),button('Title screen',()=>{close();home()})));
    dialog.show(title,body,close,'pc-results');
  }
  function title(parent){
    const title=el('h1','pc-title');title.append(el('span','','Pocket'),el('span','','Conquest'));
    const copy=el('div','pc-brand');copy.append(title,el('div','pc-subtitle','The Lantern Straits'));
    const menu=el('div','cd-home-menu');
    if(canContinue())menu.append(primary('Continue',reenter));
    menu.append(button(canContinue()?'Campaign':'Play campaign',play,canContinue()?'':'cd-primary'),
      button('Skirmish',()=>custom(false)),button('Pass & play',()=>custom(true)),
      button('Campaign chart',campaign));
    if(!canContinue())menu.append(button('How to play',()=>guide()));
    parent.replaceChildren(copy,menu);
  }
  return {title,brief,play,guide,settings,campaign,custom,intel,pause,pass,finish};
}
