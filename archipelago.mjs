import {exactKeys, integer, oneOf} from '@webos/learning-game-core/core';

export const FACTIONS=[
  {name:'North Star',captain:'Mara Vey',mark:'★',base:'#1268ba',bright:'#79ceff',dark:'#0b396f'},
  {name:'Red Sails',captain:'Luc Rook',mark:'◆',base:'#c53727',bright:'#ff9681',dark:'#691b14'},
  {name:'Jade League',captain:'Lin Yue',mark:'●',base:'#087e5a',bright:'#6feec2',dark:'#024539'},
];
export const TACTICS=['Cadet','Captain','Admiral'];
export const REGIONS=['north-west','north-east','south-west','south-east'];
export const SEAS=['Frost Sound','The Crown','Palm Coast','Ember Bay'];
export const LAYOUTS=['Open water','Crosswinds','Narrows'];
export const RULES={dominion:'Hold 16 islands',ports:'Hold all three capitals',total:'Control every island'};
export const CAPITALS=[1,11,20];
export const PORTS=[
  'Northwatch','Winterkeep','Fjord','Pearl','Hightide','Gale',
  'Whitecap','Skerry','West Light','Meridian','Solace','Aurelia',
  'Harbor','Orchard','Saffron','East Light','Topaz','Sundial',
  'Cove','Mistral','Port Azure','Cinder','Copper','Firefall',
];
export const SPRITES=[4,5,6,9,2,0,6,7,1,9,0,11,2,3,0,1,8,9,3,0,11,8,2,10];

export const MISSIONS=[
  {
    title:'First Light', rivals:1, layout:0, par:1, silver:3,
    prologue:'The harbor is dark. Luc Rook has seized the two lighthouses that guide our fishing boats home. Bring the lamps back before the fog rolls in.',
    goal:'Take West Light and East Light.',
    hint:'Start at Skerry. Send ships east to West Light, then attack East Light from Saffron. The gold rings mark your targets.',
    epilogue:'Two lanterns answer across the strait. Behind the first fishing boat comes a mail sloop flying a distress pennant.',
    ports:[8,15], board:['001111','001111','000111','000111'],
    fleet:[1,2,1,1,2,1, 2,6,1,1,1,2, 2,2,6,2,2,1, 1,1,2,1,2,2],
  },
  {
    title:'The Mail Run',rivals:1,layout:1,par:3,silver:5,
    prologue:'A storm has swept the mail ships into Sundial. Its people still signal to us, but the Red Sails control every channel between the two ports.',
    goal:'Link Harbor to Sundial with friendly routes.',
    hint:'Find a thin stretch in the blockade. On this chart a few diagonal channels carry ships between the rows.',
    epilogue:'The packet boat delivers a single order under the royal seal. A fleet is forming in the northern ice.',
    ports:[12,17],board:['001111','001111','001110','001110'],
    fleet:[2,3,2,1,2,1, 2,3,2,3,2,3, 4,5,3,2,2,5, 1,3,2,1,2,3],
  },
  {
    title:'Winter Treaty',rivals:2,layout:2,par:3,silver:6,
    prologue:'Six ports in Frost Sound have promised pilots to whoever can unite them. Lin Yue has arrived from the east with green sails and a better offer.',
    goal:'Hold all six islands of Frost Sound.',
    hint:'Take the northern forts first. The walls at Winterkeep guard the best crossing. Hold a whole region to earn two extra ships each round.',
    epilogue:'The last gun at Whitecap falls silent. The pilots bring a warning. Both fleets are turning toward the beacons.',
    ports:[0,1,2,6,7,8],board:['011222','001222','001122','000112'],
    fleet:[4,3,2,4,1,2, 3,4,4,2,2,2, 2,3,2,2,3,2, 1,2,3,3,3,2],
  },
  {
    title:'The Long Watch',rivals:2,layout:0,par:4,silver:4,
    prologue:'The last supply ships are passing the cliffs. Hold both lighthouses through four enemy rounds. Losing one, even for a moment, will strand the convoy.',
    goal:'Keep both Lights through four enemy rounds.',
    hint:'Use reinforcements and your reserve order at the beacons. Fortify once per turn to bring the garrisons behind you to the front.',
    epilogue:'We count every sail through the narrows. The captains speak of a conference at three walled ports.',
    ports:[8,15],watch:4,board:['001111','000111','000022','002222'],
    fleet:[1,3,3,3,2,1, 3,4,5,4,2,2, 2,3,4,6,3,2, 1,2,3,3,2,1],
  },
  {
    title:'The Three Seals',rivals:2,layout:1,par:4,silver:7,
    prologue:'No single fleet can sign for the islands. Bring the winter governors, the royal court and the merchants of Azure to the same table.',
    goal:'Take Winterkeep, Aurelia and Port Azure.',
    hint:'The imperial capital is several channels away. Send your fleet through the weakest line. A captured island can launch another attack.',
    epilogue:'Three seals sink into the wax. The trade captains will honor the treaty if we can raise enough votes.',
    ports:CAPITALS,board:['001111','001111','002222','002222'],
    fleet:[1,5,2,2,2,3, 3,5,3,3,1,4, 1,4,2,2,2,1, 2,4,4,3,3,3],
  },
  {
    title:'The Free Sea',rivals:2,layout:2,par:5,silver:9,
    prologue:'Aurelia has called the final assembly. Hold the capital and win the support of eighteen islands before the rival fleets tear the treaty apart.',
    goal:'Hold Aurelia and at least 18 islands.',
    hint:'Sail from one complete region to the next. Protect the straits between them so your next fleet arrives at full strength.',
    epilogue:'Aurelia opens its gates. The blue, crimson and jade flags rise together, and for the first time in a generation any boat may sail these waters.',
    ports:[11],board:['000111','001111','001222','002222'],
    fleet:[2,2,3,3,2,1, 1,5,2,1,2,4, 2,4,2,3,3,3, 2,3,4,2,1,1],
  },
];

// All standard chart links remain exactly as they were for existing files.
function chart(layout){
  const links=Array.from({length:24},()=>[]);
  const add=(a,b)=>{links[a].push(b);links[b].push(a)};
  const skip=new Set(layout===2?['1,7','2,3','4,10','6,12','8,14','10,16','13,19','15,21','16,17','19,20','21,22']:[]);
  for(let i=0;i<24;i++){
    if(i%6!==5&&!skip.has(i+','+(i+1)))add(i,i+1);
    if(i<18&&!skip.has(i+','+(i+6)))add(i,i+6);
  }
  if(layout===1)for(const edge of [[1,8],[3,10],[8,13],[10,15],[12,19],[14,21],[17,22]])add(...edge);
  if(layout===2)for(const edge of [[1,6],[3,8],[9,14],[10,17],[14,19],[16,21]])add(...edge);
  return links;
}
const CHARTS=[chart(0),chart(1),chart(2)];
export const linksFor=s=>CHARTS[s.voyage?.layout??0];
export function fleet(s,player){
  const ports=s.territories.filter(p=>p.owner===player);
  const regions=REGIONS.filter(region=>ports.filter(p=>p.region===region).length===6);
  const ships=ports.reduce((a,p)=>a+p.armies,0);
  const income=ports.length?Math.max(3,Math.floor(ports.length/3))+regions.length*2:0;
  return {ports:ports.length,ships,income,regions};
}
export function path(s,from,to,player){
  if(s.territories[from]?.owner!==player||s.territories[to]?.owner!==player)return [];
  const q=[[from]], visited=new Set([from]),links=linksFor(s);
  for(const trail of q){
    if(trail.at(-1)===to)return trail;
    for(const i of links[trail.at(-1)])if(!visited.has(i)&&s.territories[i].owner===player){
      visited.add(i);q.push([...trail,i]);
    }
  }
  return [];
}
export const missionOf=s=>MISSIONS[s.voyage?.mission]??null;
export const targets=s=>missionOf(s)?.ports??(s.voyage?.rule==='ports'?CAPITALS:[]);
export const goalOf=s=>missionOf(s)?.goal??(RULES[s.voyage?.rule]||'Control every island');
export function progress(s,id=0){
  const n=fleet(s,id).ports,m=missionOf(s),v=s.voyage;
  if(m?.watch)return Math.min(m.watch,v.round-1)+' / '+m.watch+' rounds';
  if(v?.mission===1)return path(s,12,17,id).length?'Linked':'Route incomplete';
  if(v?.mission===5)return n+' / 18   ·   '+(s.territories[11].owner===id?'Aurelia held':'Take Aurelia');
  const list=targets(s);
  if(list.length)return list.filter(i=>s.territories[i].owner===id).length+' / '+list.length+' held';
  return n+' / '+(v?.rule==='dominion'?16:24)+' held';
}

export function voyageState(state,{mission=-1,layout=0,humans=1,rule='dominion'}={}){
  if(!integer(mission,-1,MISSIONS.length-1)||!integer(layout,0,2)||!integer(humans,1,state.players.length)||
     typeof rule!=='string'||!Object.hasOwn(RULES,rule))throw Error('Invalid chart options.');
  const m=MISSIONS[mission];
  if(m&&(humans!==1||state.players.length!==m.rivals+1))throw Error('Wrong scenario fleets.');
  state.voyage={version:1,mission,layout:m?m.layout:layout,rule:m?'campaign':rule,round:1,
    order:'ready',moved:false,battles:0,lost:0,captures:0,ledger:[]};
  if(m){
    state.territories.forEach((p,i)=>{
      p.owner=+m.board[Math.floor(i/6)][i%6];
      p.armies=m.fleet[i];
    });
  }else{
    for(let i=1;i<humans;i++)state.players[i]={id:i,kind:'human',difficulty:null};
    // Give every admiral a capital and an approach to each contested strait.
    const trios=[['001111','001111','002222','002222'],['000111','000111','002211','222222'],['000011','000011','221111','222222']];
    if(state.players.length===3){
      state.territories.forEach((p,i)=>{
        p.owner=+trios[layout][Math.floor(i/6)][i%6];
        p.armies=CAPITALS.includes(i)?5:3;
      });
    }
  }
  return state;
}
export function lastRound(m){
  if(!m)return null;
  return m.watch??(m.silver+(m.rivals===1?4:8));
}
export function winnerFor(s){
  const v=s.voyage;
  if(!v)return null;
  const m=missionOf(s);
  const owned=(id,i)=>s.territories[i].owner===id;
  const only=new Set(s.territories.map(t=>t.owner));
  const leadOpponent=s.players.slice(1).map(p=>({id:p.id,n:fleet(s,p.id).ports})).sort((a,b)=>b.n-a.n)[0].id;
  if(m){
    if(!only.has(0))return {winner:leadOpponent,end:'human-eliminated'};
    const marked=m.ports.every(i=>owned(0,i));
    if(m.watch&&!marked)return {winner:m.ports.map(i=>s.territories[i].owner).find(x=>x!==0),end:'beacon-lost'};
    const complete=v.mission===1?path(s,12,17,0).length>0:m.watch?marked&&v.round>m.watch:
      v.mission===5?marked&&fleet(s,0).ports>=18:marked;
    if(complete||only.size===1)return {winner:0,end:'human-win'};
    if(v.round>lastRound(m))return {winner:leadOpponent,end:'tide-out'};
    return null;
  }
  if(!only.has(0)&&s.players.filter(p=>p.kind==='human').length===1)return {winner:leadOpponent,end:'human-eliminated'};
  for(const id of only){
    if(only.size===1||v.rule==='ports'&&CAPITALS.every(i=>owned(id,i))||
      v.rule==='dominion'&&fleet(s,id).ports>=16)return {winner:id,end:id===0?'human-win':'fleet-win'};
  }
  return null;
}
export function starsFor(s){
  if(s.phase!=='over'||s.winner!==0)return 0;
  const m=missionOf(s);
  if(!m)return 3;
  if(m.watch)return s.voyage.lost<=20?3:s.voyage.lost<=28?2:1;
  return s.voyage.round<=m.par?3:s.voyage.round<=m.silver?2:1;
}
export function objectiveTip(m){
  return m.watch?'Three stars for losing at most 20 ships. Two for losing at most 28.':
    `Three stars by round ${m.par}. Two stars by round ${m.silver}. Finish by round ${lastRound(m)}.`;
}

export function validateVoyage(s) {
  const v=s.voyage;
  if(!exactKeys(v,['version','mission','layout','rule','round','order','moved','battles','lost','captures','ledger'])||
    v.version!==1||!integer(v.mission,-1,MISSIONS.length-1)||!integer(v.layout,0,2)||
    !integer(v.round,1,s.turn)||!oneOf(v.order,['ready','supply','barrage'])||typeof v.moved!=='boolean'||
    ![v.battles,v.lost,v.captures].every(n=>integer(n,0,1e8))||v.captures>v.battles||
    !Array.isArray(v.ledger)||v.ledger.length>48)throw Error('Invalid voyage.');
  const m=missionOf(s);
  if(m? v.rule!=='campaign'||v.layout!==m.layout||s.players.length!==m.rivals+1||s.players.slice(1).some(p=>p.kind!=='ai'):
    typeof v.rule!=='string'||!Object.hasOwn(RULES,v.rule))throw Error('Invalid victory conditions.');
  if((v.moved&&!oneOf(s.phase,['fortify','over']))||(v.order==='barrage'&&s.phase==='reinforce'))throw Error('Invalid order.');
  for(const e of v.ledger){
    if(!Array.isArray(e)||e.length!==6||!integer(e[0],1,s.turn)||!integer(e[1],0,s.players.length-1)||
      !oneOf(e[2],['supply','barrage','reinforce','take','fire','move'])||
      !integer(e[3],0,23)||!integer(e[4],0,23)||!integer(e[5],0,1e5))throw Error('Invalid log.');
  }
}
export function record(s,kind,from,to=from,value=0){
  if(!s.voyage)return;
  s.voyage.ledger.push([s.turn,s.currentPlayer,kind,from,to,value]);
  if(s.voyage.ledger.length>48)s.voyage.ledger.shift();
}
