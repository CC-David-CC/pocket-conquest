import {diceRolls} from '@webos/learning-game-core/odds';
import {integer} from '@webos/learning-game-core/core';

const rolls=new Map();
const siege=new Map();

export function losses(attack,defend){
  let sunk=0;
  const pairs=Math.min(attack.length,defend.length);
  for(let i=0;i<pairs;i++)if(attack[i]>defend[i])sunk++;
  return {attacker:pairs-sunk,defender:sunk};
}
// The old "attacker wins" statistic includes a one-for-one exchange.
// Count every casualty distribution so a player can tell them apart.
export function distribution(attack,defend){
  if(!integer(attack,1,3)||!integer(defend,1,2))throw Error('Invalid dice.');
  const id=10*attack+defend;
  if(rolls.has(id))return rolls.get(id);
  const ordered=n=>diceRolls(n).map(a=>a.sort((x,y)=>y-x));
  const attackers=ordered(attack),defenders=ordered(defend);
  const outcomes=Array.from({length:Math.min(attack,defend)+1},(_,i)=>({
    attacker:i,defender:Math.min(attack,defend)-i,count:0
  }));
  for(const a of attackers)for(const d of defenders)outcomes[losses(a,d).attacker].count++;
  const total=attackers.length*defenders.length;
  const roll=Object.freeze({
    total,attackerWins:total-outcomes.at(-1).count,defenderWins:outcomes.at(-1).count,
    rows:Object.freeze(outcomes.map(o=>Object.freeze({...o,chance:o.count/total})))
  });
  rolls.set(id,roll);
  return roll;
}
// For a sustained assault keep one guard at the origin and always use the
// maximum number of dice after the first volley. Every branch loses a ship.
function take(a,d){
  if(!d)return 1;
  if(a<=1)return 0;
  const id=a*128+d;
  if(!siege.has(id))siege.set(id,after(a,d,Math.min(a-1,3)));
  return siege.get(id);
}
function after(a,d,dice){
  return distribution(dice,Math.min(2,d)).rows.reduce((p,row)=>
    p+row.chance*take(a-row.attacker,d-row.defender),0);
}
export function forecast(a,d,dice=Math.min(3,a-1)){
  if(!integer(a,2,100000)||!integer(d,1,100000)||!integer(dice,1,Math.min(3,a-1)))throw Error('Invalid fleets.');
  const volley=distribution(dice,Math.min(2,d));
  const now=volley.rows.filter(row=>row.defender>=d).reduce((sum,row)=>sum+row.chance,0);
  // An artificially huge file must not trigger an unbounded probability tree.
  const capture=a>120||d>120?null:after(a,d,dice);
  return {volley,now,capture};
}
export function pct(n){
  if(n===null)return '—';
  if(n>0&&n<.005)return '<1%';
  if(n<1&&n>.995)return '>99%';
  return Math.round(n*100)+'%';
}
