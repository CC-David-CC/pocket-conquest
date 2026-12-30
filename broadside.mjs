import {el,button,setText} from './cabinet.mjs';
import {FACTIONS,PORTS} from './archipelago.mjs';
import {faction} from './chart.mjs';
import {forecast,pct} from './gunnery.mjs';

export function effects(audio){
  const v=audio.voice.bind(audio);
  return {
    place(id,large){
      const pan=(id%6-2.5)*.2;
      v(380,90,.115,.21,'triangle',0,pan);
      v(1900,500,.12,.09,'noise',.03,pan);
      if(large)v(590,120,.15,.2,'triangle',.09,pan);
    },
    order(){
      v(280,194,.3,.13,'sine');v(2190,1250,.22,.095,'noise');
      v(1320,1315,.45,.055,'sine',.08);
    },
    guns(n=1,quiet=false){
      for(let i=0;i<n;i++){
        const delay=i*.089,pan=i%2===0?-.38:.45,g=quiet?.46:1;
        v(1510,83,.64,.58*g,'noise',delay,pan);
        v(138-i*8,36,.47,.28*g,'sine',delay+.012,pan);
        v(3600,330,.11,.32*g,'noise',delay,pan);
      }
      v(1540,360,.79,quiet?.1:.21,'noise',n*.088+.08,.5);
    },
    take(){
      v(835,828,.98,.1,'sine',.2);v(1640,1630,.65,.044,'sine',.2);
      v(1230,1210,1,.08,'triangle',.37);
    }
  };
}
const points=[[2,2],[1,1],[3,3],[1,3],[3,1],[1,2],[3,2]];
const faces=[[],[0],[1,2],[1,0,2],[1,2,3,4],[1,2,3,4,0],[1,2,3,4,5,6]];
function die(n,won){
  const d=el('span','pc-die '+(won===true?'pc-won':won===false?'pc-lost':''));
  d.setAttribute('role','img');
  d.setAttribute('aria-label',String(n)+(won===true?' wins':won===false?' loses':' unused'));
  for(const i of faces[n]){
    const pip=el('i');
    pip.style.gridArea=points[i].join(' / ');
    d.append(pip);
  }
  return d;
}
const shipName=n=>n+(n===1?' ship':' ships');
function side(t,reverse){
  const wrap=faction(el('div','pc-battler'+(reverse?' pc-foe':'')),t.owner);
  const title=el('b','',PORTS[t.id]),size=el('span'),ship=el('i','pc-vessel'),rolls=el('div','pc-rolls');
  wrap.append(title,ship,size,rolls);
  return {wrap,update(n,dice,against){
    setText(size,FACTIONS[t.owner].mark+' '+shipName(n));
    if(dice){
      rolls.replaceChildren(...dice.map((d,i)=>die(d,against[i]===undefined?null:reverse?d>=against[i]:d>against[i])));
    }
  }};
}
// A single click resolves precisely one dice exchange. Sustained fire runs
// through that same code, leaving an opportunity to withdraw after each roll.
export function broadside({dialog,game,from,to,fx,audio,after,changed,allowed}){
  const area=el('div','pc-engage'),water=el('div','pc-sea'),t=game.territories;
  const left=side(t[from],false),right=side(t[to],true);
  const sparks=el('div','pc-smoke');
  for(let i=0;i<7;i++){
    const dot=el('i');dot.style.setProperty('--i',i);sparks.append(dot);
  }
  water.append(left.wrap,right.wrap,sparks);
  const result=el('div','pc-dispatch','Highest dice meet first. Ties favor the defender.');
  result.setAttribute('role','status');
  const odds=el('div','pc-odds'),meter=el('div','pc-chance'),bar=el('div'),summary=el('strong');
  meter.append(bar);
  const split=el('div','pc-split'),options=el('div','cd-row pc-plan');
  const order=button('',()=>fire(true),'pc-barrage');
  const mode=button('',()=>{advance=advance==='all'?'guard':'all';paint()});
  const diceBox=el('div','pc-count');
  const dice=[1,2,3].map(n=>{
    const b=button(String(n),()=>{strength=n;paint()});
    b.title='Roll '+n+(n===1?' die':' dice');
    b.setAttribute('aria-label',b.title);
    return b;
  });
  diceBox.append(el('b','','Dice'),...dice);
  options.append(diceBox,mode,order);
  odds.append(summary,meter,split);
  const action=el('div','cd-row pc-trigger');
  const leave=button('Withdraw',close);
  const volley=button('Fire once',()=>fire(false),'cd-primary cd-quiet');
  const assault=button('Press attack',()=>{
    if(timer){stop();paint()}
    else {rapid=true;fire(false)}
  },'cd-quiet');
  action.append(leave,volley,assault);area.append(water,result,odds,options,action);
  let advance='all',strength=Math.min(3,t[from].armies-1),timer=0,rapid=false,done=false,closed=false;
  let lost=0,sunk=0;
  function stop(){clearTimeout(timer);timer=0;rapid=false}
  function close(){
    if(closed)return;
    stop();closed=true;
    dialog.hide();after();
  }
  function paint(r){
    const s=game.state,a=s.territories[from],b=s.territories[to];
    left.update(a.armies,r?.attackerRolls,r?.defenderRolls);
    right.update(b.armies,r?.defenderRolls,r?.attackerRolls);
    if(r?.captured){
      faction(right.wrap,a.owner);
      setText(right.wrap.querySelector('span'),FACTIONS[a.owner].mark+' '+shipName(b.armies));
    }
    if(done){
      stop();
      odds.hidden=true;options.hidden=true;
      volley.hidden=true;assault.hidden=true;
      setText(leave,game.phase==='over'?'See results':'Back to chart');
      leave.classList.add('cd-primary');
      leave.focus({preventScroll:true});
      return;
    }
    const max=Math.min(3,a.armies-1);
    strength=Math.min(strength,max);
    const f=forecast(a.armies,b.armies,strength);
    setText(summary,`Capture now ${pct(f.now)}  ·  Sustained attack ${pct(f.capture)}`);
    bar.style.width=(100*(f.capture??f.now))+'%';
    split.replaceChildren(...f.volley.rows.map(v=>el('span','',`−${v.attacker} / −${v.defender}   ${pct(v.chance)}`)));
    split.title='Your losses / enemy losses on the next volley';
    split.setAttribute('aria-label',split.title);
    dice.forEach((d,i)=>{
      d.disabled=rapid||i>=max;
      d.setAttribute('aria-pressed',i+1===strength?'true':'false');
      d.classList.toggle('cd-primary',i+1===strength);
    });
    setText(mode,advance==='all'?'Advance all':'Advance dice');
    mode.title=advance==='all'?'Move every ship except one into a captured port':'Move one ship for each attack die into a captured port';
    mode.disabled=rapid;
    order.hidden=s.voyage?.order!=='ready'||b.armies===1;
    order.disabled=rapid||b.armies===1;
    setText(order,'Barrage −'+Math.min(b.armies-1,2));
    order.title='Use your order to sink up to two ships before rolling. One enemy will remain.';
    setText(assault,rapid?'Stop':'Press attack');
    assault.title='Keep firing at maximum strength after the first volley. Stop at any time.';
    volley.disabled=rapid;
  }
  function fire(barrage){
    if(closed||done||!allowed()){stop();return}
    let r;
    if(barrage){
      const loss=game.barrage(from,to);
      sunk+=loss;
      setText(result,`Barrage sank ${shipName(loss)}. Your order is spent.`);
      fx.guns(2);
    }else{
      r=game.attack(from,to,strength,advance);
      lost+=r.attackerLosses;sunk+=r.defenderLosses;
      done=r.captured||r.after.fromArmies<=1;
      const news=r.captured?PORTS[to]+' taken!':done?'Attack repelled.':`This volley  −${r.attackerLosses} / −${r.defenderLosses}`;
      setText(result,news+`   ·   Lost ${lost}   ·   Sunk ${sunk}`);
      fx.guns(strength);
      if(r.captured)fx.take();
      if(rapid)strength=3;
    }
    if(!audio.options.reduced){
      water.classList.remove('pc-firing');
      void water.offsetWidth;
      water.classList.add('pc-firing');
    }
    changed();
    paint(r);
    if(rapid)timer=setTimeout(()=>fire(false),audio.options.reduced?480:720);
  }
  dialog.show('Battle of '+PORTS[to],area,close,'pc-battle');
  paint();
  return {suspend(){stop();if(!closed&&!done)paint()},dispose(){stop();closed=true}};
}
