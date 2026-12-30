import test from 'node:test';
import assert from 'node:assert/strict';
import {PocketConquestSession as Game,battleOdds} from '../model.mjs';
import {distribution,forecast,pct} from '../gunnery.mjs';
import {MISSIONS,linksFor,path,lastRound,fleet,winnerFor,starsFor} from '../archipelago.mjs';

const restore=g=>Game.fromSave(g.encodeSave());
function begin(g){
  g.placeReinforcement(g.territories.find(x=>x.owner===g.currentPlayer).id,g.reinforcements);
  g.finishReinforcement();
}
test('the probability table conserves all outcomes and agrees with legacy odds',()=>{
  for(let a=1;a<=3;a++)for(let d=1;d<=2;d++){
    const b=distribution(a,d),prior=battleOdds(a,d);
    assert.equal(b.total,6**(a+d));
    assert.equal(b.rows.reduce((n,r)=>n+r.count,0),b.total);
    assert.equal(b.attackerWins,prior.attackerWins);
    assert.equal(b.defenderWins,prior.defenderWins);
  }
  assert.deepEqual(distribution(3,2).rows.map(r=>r.count),[2890,2611,2275]);
  assert.equal(forecast(2,1).capture,15/36);
  assert.equal(forecast(6,3).now,0);
  assert.ok(forecast(8,3).capture>forecast(6,3).capture);
  assert.equal(forecast(3000,500).capture,null);
  assert.equal(pct(.999),'>99%');
  assert.equal(pct(.001),'<1%');
  assert.throws(()=>forecast(1,3));
  assert.throws(()=>forecast(2,2,3));
});
test('all charts use symmetric navigable routes and start with no winner',()=>{
  for(const layout of [0,1,2])for(const players of [2,3]){
    const s=Game.sail({layout,players}).state,edges=linksFor(s);
    const seen=new Set([0]);
    for(const i of seen)for(const j of edges[i]){
      seen.add(j);assert.ok(edges[j].includes(i));assert.notEqual(i,j);
    }
    assert.equal(seen.size,24);assert.equal(winnerFor(s),null);
    for(const p of s.players)assert.equal(fleet(s,p.id).ports,24/players);
  }
});
for(const [i,m] of MISSIONS.entries())test(m.title+' has a distinct objective and a valid mid-turn save',()=>{
  const g=Game.sail({mission:i}),initial=g.state;
  assert.equal(initial.players.length,m.rivals+1);
  assert.equal(winnerFor(initial),null);
  assert.equal(initial.reinforcements,fleet(initial,0).income);
  begin(g);
  assert.deepEqual(restore(g).state,g.state);
  const victory=g.state;
  for(let id=0;id<24;id++)if(id!==5)victory.territories[id].owner=0;
  if(m.watch)victory.voyage.round=5;
  assert.equal(winnerFor(victory).winner,0);
  const loss=g.state;
  if(m.watch)loss.territories[m.ports[0]].owner=2;
  else loss.voyage.round=lastRound(m)+1;
  assert.notEqual(winnerFor(loss).winner,0);
  assert.equal(winnerFor(loss).end,m.watch?'beacon-lost':'tide-out');
});
test('a reserve and a barrage consume the same order and reset next turn',()=>{
  const g=Game.sail({mission:0});
  assert.throws(()=>g.supply(9));
  const n=g.territories[7].armies;g.supply(7);assert.equal(g.territories[7].armies,n+2);
  begin(g);assert.throws(()=>g.barrage(14,15));g.endTurn();
  assert.equal(g.state.voyage.order,'ready');
  const other=Game.sail({mission:0});
  begin(other);assert.equal(other.barrage(14,15),1);
  assert.equal(other.territories[15].armies,1);
  assert.throws(()=>other.supply(7));assert.throws(()=>other.barrage(14,15));
  assert.equal(restore(other).state.voyage.order,'barrage');
});
test('the first two lights can be taken and both win and medal survive a reload',()=>{
  const g=Game.sail({mission:0,seed:'sea'});
  g.placeReinforcement(7,g.reinforcements);g.supply(14);g.finishReinforcement();
  for(const [a,b] of [[7,8],[14,15]]){
    while(g.territories[b].owner===1){
      const d=Math.min(3,g.territories[a].armies-1);
      const r=g.attack(a,b,d,'all');
      if(r.captured)assert.equal(g.territories[a].armies,1);
      assert.deepEqual(restore(g).state,g.state);
    }
  }
  assert.equal(g.phase,'over');assert.equal(g.winner,0);assert.equal(starsFor(g.state),3);
  assert.equal(g.report.stars,3);
});
test('fortification requires a connected route and can be used once per voyage turn',()=>{
  const g=Game.sail({mission:1});
  assert.equal(path(g.state,12,17,0).length,0);
  assert.ok(path(g.state,12,13,0).length);
  begin(g);g.finishAttack();
  assert.throws(()=>g.fortify(12,17,1));
  g.fortify(12,13,1);
  assert.deepEqual(restore(g).legalFortifies(),[]);
  assert.throws(()=>g.fortify(12,13,1));
});
test('computer step-by-step and accelerated turns are deterministic across saves',()=>{
  for(let difficulty=1;difficulty<=3;difficulty++){
    const g=Game.sail({players:2,seed:'ship',difficulty});
    begin(g);g.endTurn();
    let copy=restore(g);
    const list=g.runAiTurn();
    for(const move of list){
      assert.deepEqual(copy.aiStep(),move);
      copy=restore(copy);
    }
    assert.deepEqual(copy.state,g.state);
    assert.ok(g.phase==='over'||g.currentPlayer===0);
  }
});
test('a local game continues after the first captain loses and names the correct winner',()=>{
  const g=Game.sail({players:3,humans:3,rule:'total'});
  for(let i=0;i<3;i++){
    assert.equal(g.currentPlayer,i);assert.throws(()=>g.aiStep());
    begin(g);g.endTurn();
  }
  assert.equal(restore(g).state.voyage.round,2);
  const s=g.state;
  s.currentPlayer=1;s.phase='attack';s.reinforcements=0;
  s.territories.forEach(t=>{if(t.owner===0)t.owner=1});
  assert.equal(new Game(s).winner,null);
  s.territories.forEach(t=>t.owner=2);
  assert.deepEqual(winnerFor(s),{winner:2,end:'fleet-win'});
});
test('reject corrupted orders, campaign parameters and invented winners',()=>{
  for(const opts of [{rule:['ports']},{rule:'constructor'},{layout:9},{humans:4},{mission:5,humans:2},{mission:6},{seed:{}}])assert.throws(()=>Game.sail(opts));
  for(const bad of [{version:0},{order:'extra'},{ledger:[[1,0,'fire',18,24,1]]},{mission:0},{round:2},{moved:true},{captures:5},{lost:-1},{layout:4}]){
    const save=JSON.parse(Game.sail().encodeSave());
    Object.assign(save.payload.voyage,bad);
    assert.throws(()=>Game.fromSave(JSON.stringify(save)));
  }
  const s=Game.sail().state;
  Object.assign(s,{phase:'over',result:'human-win',winner:0,reinforcements:0});
  assert.throws(()=>new Game(s));
});
test('a legacy save stays byte-identical and omits new orders',()=>{
  const g=new Game('before the straits');
  begin(g);
  const m=g.legalAttacks()[0];g.attack(m.from,m.to,m.max);
  assert.ok(!g.state.voyage);assert.throws(()=>g.supply(2));
  assert.equal(restore(g).encodeSave(),g.encodeSave());
});
