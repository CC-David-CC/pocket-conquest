import {el,setText} from './cabinet.mjs';
import {FACTIONS,PORTS,SPRITES,linksFor,targets,SEAS,REGIONS} from './archipelago.mjs';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
// A channel uses one of these pairs of anchor points in both orientations.
// The chart transposes in portrait so no route disappears on a narrow phone.
const offsets=[
  [-.06,-.03],[.01,.07],[.06,-.06],[-.02,.09],[.01,-.03],[.03,.05],
  [.06,.09],[-.08,-.07],[.01,.07],[.04,-.04],[-.06,.06],[.02,-.04],
  [-.04,.03],[.04,.06],[-.03,-.04],[-.06,.07],[.06,-.03],[-.02,.07],
  [.05,-.05],[-.06,.02],[.05,.03],[.03,-.04],[-.02,.01],[.04,-.06]
];
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const xy=(e)=>({x:e.clientX,y:e.clientY});
const css=(n,prop,value)=>{if(n.style.getPropertyValue(prop)!==value)n.style.setProperty(prop,value)};
export function faction(n,owner){
  const f=FACTIONS[owner];
  css(n,'--base',f.base);css(n,'--bright',f.bright);css(n,'--dark',f.dark);
  css(n,'--flag',owner*50+'%');
  return n;
}
export function portrait(owner){
  const n=faction(el('span','pc-portrait'),owner);
  n.setAttribute('aria-hidden','true');
  return n;
}

export function chart(parent,choose,signal){
  const surface=el('div','pc-surface'),canvas=el('canvas','pc-routes'),c=canvas.getContext('2d');
  canvas.setAttribute('aria-hidden','true');
  surface.append(canvas);
  const tiles=PORTS.map((name,i)=>{
    const tile=el('button','pc-isle'),land=el('i','pc-land'),flag=el('span','pc-marker');
    const mark=el('span','pc-mark'),count=el('b'),label=el('span','pc-name',name);
    flag.append(mark,count);
    land.style.backgroundPosition=(SPRITES[i]%4*100/3)+'% '+(Math.floor(SPRITES[i]/4)*50)+'%';
    tile.append(land,flag,label);
    tile.type='button';
    tile.dataset.id=i;
    tile.onclick=e=>{
      if(e.detail&&performance.now()<ignoreUntil)return;
      choose(i);
    };
    tile.onfocus=()=>{cursor=i;ensureVisible(i)};
    tile.onkeydown=e=>{
      if(e.ctrlKey||e.altKey||e.metaKey)return;
      if(move(e.key)){e.preventDefault();e.stopPropagation()}
    };
    surface.append(tile);
    return {tile,mark,count};
  });
  parent.append(surface);
  let width=0,height=0,tw=0,th=0,portrait=false,scale=1,panX=0,panY=0,cursor=0;
  let ignoreUntil=0,frame=0,display,points=[],lastRatio=0;
  const touches=new Map();
  const opts={signal};
  const bounds=()=>({w:width*scale,h:height*scale});
  const scroll=()=>{
    const {w,h}=bounds();
    panX=clamp(panX,width-w,0);panY=clamp(panY,height-h,0);
    surface.style.transform=`translate(${panX}px,${panY}px) scale(${scale})`;
    parent.classList.toggle('pc-enlarged',scale>1.01);
  };
  function ensureVisible(id){
    if(scale===1||!points[id])return;
    const [x,y]=points[id];
    panX=clamp(panX,scale*(tw*.45-x),width-scale*(x+tw*.45));
    panY=clamp(panY,scale*(th*.48-y),height-scale*(y+th*.48));
    scroll();
  }
  function zoom(next,point={x:width/2,y:height/2}){
    const before=scale;
    scale=clamp(next,1,2.65);
    panX=point.x-(point.x-panX)*scale/before;
    panY=point.y-(point.y-panY)*scale/before;
    scroll();
  }
  function move(key){
    const dirs={a:[-1,0],d:[1,0],w:[0,-1],s:[0,1],arrowright:[1,0],arrowleft:[-1,0],arrowup:[0,-1],arrowdown:[0,1]};
    const v=dirs[key.toLowerCase()];
    if(!v)return false;
    const [dx,dy]=portrait?[v[1],v[0]]:v;
    cursor=clamp(cursor%6+dx,0,5)+6*clamp(Math.floor(cursor/6)+dy,0,3);
    tiles[cursor].tile.focus({preventScroll:true});
    return true;
  }
  let dragged=false;
  parent.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    if(!touches.size)dragged=false;
    touches.set(e.pointerId,xy(e));
    if(scale>1||touches.size>1)e.target.setPointerCapture?.(e.pointerId);
  },opts);
  parent.addEventListener('pointermove',e=>{
    const old=touches.get(e.pointerId);
    if(!old||!e.buttons)return;
    const current=xy(e);
    if(touches.size>=2){
      const other=Array.from(touches.entries()).find(([k])=>k!==e.pointerId)[1];
      const m=midpoint(old,other),r=parent.getBoundingClientRect();
      zoom(scale*gap(current,other)/Math.max(1,gap(old,other)),{x:m.x-r.x,y:m.y-r.y});
      panX+=(current.x-old.x)*.5;panY+=(current.y-old.y)*.5;
      dragged=true;
    }else if(scale>1&&(dragged||gap(current,old)>4)){
      panX+=current.x-old.x;panY+=current.y-old.y;dragged=true;
    }else return;
    touches.set(e.pointerId,current);scroll();
  },opts);
  for(const name of ['pointerup','pointercancel','lostpointercapture','pointerleave']){
    parent.addEventListener(name,e=>{
      if(touches.delete(e.pointerId)&&dragged)ignoreUntil=performance.now()+180;
    },opts);
  }
  function paint(){
    frame=0;
    if(!display||!width||!height)return;
    const {s,selected,destinations,pulse,contrast}=display;
    const ratio=Math.min(devicePixelRatio||1,4,8192/Math.max(width,height),Math.sqrt(20e6/(width*height)));
    if(ratio!==lastRatio||canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){
      canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
      c.setTransform(ratio,0,0,ratio,0,0);lastRatio=ratio;
    }
    c.clearRect(0,0,width,height);
    const size=Math.min(tw,th);
    const edge=(a,b,tint,wide,pattern=[])=>{
      c.beginPath();c.moveTo(...points[a]);c.lineTo(...points[b]);
      c.strokeStyle=tint;c.lineWidth=wide;c.setLineDash(pattern);c.stroke();
    };
    c.lineCap='round';
    const gold=targets(s);
    for(const [i,links] of linksFor(s).entries())for(const j of links){
      if(i>j)continue;
      const wide=Math.max(1.5,size*.016);
      const bright=selected===i||selected===j;
      const active=bright&&(destinations.has(i)||destinations.has(j));
      edge(i,j,'#001626b0',wide*2.4);
      edge(i,j,active?'#fff88a':bright?'#ffe197':contrast?'#fff':'#b5efea',active?wide*2.2:wide,[wide*2.1,wide*2.7]);
    }
    for(const [i,[x,y]] of points.entries()){
      const find=i===selected||destinations.has(i),goal=gold.includes(i);
      if(!find&&!goal&&i!==pulse)continue;
      c.beginPath();
      c.ellipse(x,y+size*.05,size*.417,size*.334,0,0,Math.PI*2);
      c.strokeStyle=find?'#feffcf':i===pulse?'#ff8c4a':'#ffcb51';
      c.setLineDash(goal&&!find?[size*.105,size*.06]:[]);
      c.lineWidth=Math.max(2,size*(find?.048:.034));
      c.shadowColor=goal?'#ff9700':'#fff177';c.shadowBlur=size*.095;c.stroke();c.shadowBlur=0;
    }
  }
  function draw(){
    if(!frame)frame=requestAnimationFrame(paint);
  }
  function resize(){
    const w=parent.clientWidth,h=parent.clientHeight;
    if(!w||!h)return;
    if(w===width&&h===height){draw();return}
    width=w;height=h;portrait=w/h<.92;tw=w/(portrait?4:6);th=h/(portrait?6:4);
    const size=Math.min(tw,th);
    surface.classList.toggle('pc-pin',size<65);
    surface.classList.toggle('pc-narrow',size<90 ||tw<93);
    surface.style.setProperty('--isle',size+'px');
    points=offsets.map(([a,b],i)=>{
      const u=i%6+.5+a,v=Math.floor(i/6)+.5+b;
      const x=tw*(portrait?v:u),y=th*(portrait?u:v);
      const {tile}=tiles[i];
      tile.style.left=x+'px';tile.style.top=y+'px';
      tile.style.width=Math.max(44,tw*.85)+'px';
      tile.style.height=Math.max(44,th*.84)+'px';
      return [x,y];
    });
    zoom(1);draw();
  }
  const obs=new ResizeObserver(resize);
  obs.observe(parent);
  function update(s,selected,destinations,pulse,contrast){
    display={s,selected,destinations,pulse,contrast};
    const goals=targets(s);
    const player=s.currentPlayer;
    for(const t of s.territories){
      const i=t.id,f=FACTIONS[t.owner],{tile,count,mark}=tiles[i],legal=destinations.has(i);
      faction(tile,t.owner);
      const label=`${PORTS[i]} · ${SEAS[REGIONS.indexOf(t.region)]} · ${f.name} · ${t.armies} ${t.armies===1?'ship':'ships'}${goals.includes(i)?' · Objective':''}${legal?s.phase==='attack'?' · Attack':' · Transfer':''}`;
      if(tile.title!==label){tile.title=label;tile.setAttribute('aria-label',label)}
      setText(count,t.armies);setText(mark,f.mark);
      tile.classList.toggle('pc-selected',selected===i);
      tile.classList.toggle('pc-target',legal);
      tile.classList.toggle('pc-goal',goals.includes(i));
      tile.classList.toggle('pc-pulse',pulse===i);
      tile.classList.toggle('pc-dim',selected!=null&&s.phase!=='reinforce'&&i!==selected&&!legal&&t.owner!==player);
      tile.setAttribute('aria-pressed',String(selected===i));
    }
    resize();
  }
  return {update,move,zoom,reset:()=>zoom(1),focus:i=>tiles[i].tile.focus({preventScroll:true}),
    get zoomed(){return scale>1.01},
    dispose(){obs.disconnect();cancelAnimationFrame(frame);touches.clear()}};
}
