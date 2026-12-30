import {linksFor,targets} from './archipelago.mjs';
import {forecast} from './gunnery.mjs';

const enemies=(s,i)=>linksFor(s)[i].map(n=>s.territories[n]).filter(q=>q.owner!==s.territories[i].owner);
const near=(s,i)=>enemies(s,i).length>0;
function priority(s,id,t){
  const own=s.territories.filter(p=>p.region===t.region&&p.owner===id).length;
  const theirs=s.territories.filter(p=>p.region===t.region&&p.owner===t.owner).length;
  const objective=targets(s).includes(t.id);
  const region=own===5?5:theirs===6?3:own*.4;
  return region+(objective?(s.voyage?.rule==='ports'||id===0?7:2):0);
}
// These choices see the same ships, legal moves and probability table that
// the player sees. No lookahead into the random number stream.
export function baseFor(s,id,tier){
  const own=s.territories.filter(t=>t.owner===id&&near(s,t.id));
  const candidates=own.map(t=>{
    const threats=enemies(s,t.id);
    const largest=Math.max(...threats.map(q=>q.armies));
    const pressing=largest-t.armies;
    const breakIn=Math.max(...threats.map(q=>priority(s,id,q)-q.armies*.63));
    const objective=targets(s).includes(t.id);
    const weak=own.filter(q=>q.region===t.region).length;
    const score=tier===1?pressing*.7+weak*.32:
      breakIn*1.15+Math.min(2.1,t.armies*.41)+Math.min(2,pressing*.3)+(objective&&pressing>0?4:0);
    return {t,score};
  });
  return candidates.sort((a,b)=>b.score-a.score||a.t.id-b.t.id)[0]?.t||s.territories.find(t=>t.owner===id);
}
export function firePlan(s,moves,tier){
  const player=s.currentPlayer;
  return moves.map(move=>{
    const source=s.territories[move.from],target=s.territories[move.to];
    const pressure=priority(s,player,target);
    const odds=forecast(source.armies,target.armies,move.max).capture??(source.armies>target.armies?.7:.1);
    const exposed=enemies(s,move.from).filter(q=>q.id!==move.to).length;
    const advantage=source.armies-target.armies;
    const score=tier===1?advantage:odds*8+pressure+Math.min(4,advantage*.42)-exposed*.48;
    return {...move,odds,score,pressure,advantage};
  }).sort((a,b)=>b.score-a.score||a.from-b.from||a.to-b.to);
}
export function pickMove(s,moves,tier){
  const plan=firePlan(s,moves,tier);
  const fired=s.attackLog.slice(-30).filter(a=>a.turn===s.turn).length;
  if(fired>=[0,4,9,17][tier])return null;
  return plan.find(m=>{
    if(tier===1)return m.advantage>=2;
    const reserve=targets(s).includes(m.from)&&s.territories[m.from].armies<=3;
    if(tier===2)return m.odds>.66&&!reserve;
    return m.odds>(m.pressure>=5?.65:.73)&&(!reserve||m.odds>.8);
  })??null;
}
export function regroup(s,options,tier){
  const moves=options.filter(move=>!near(s,move.from)&&near(s,move.to));
  const score=m=>{
    const t=s.territories[m.to];
    const biggest=Math.max(0,...enemies(s,m.to).map(q=>q.armies));
    const bonus=targets(s).includes(m.to)?2:0;
    return m.max*2+(tier===1?0:(biggest-t.armies)*.43+bonus);
  };
  return moves.sort((a,b)=>score(b)-score(a)||a.from-b.from||a.to-b.to)[0]??null;
}
