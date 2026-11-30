// Match identities and stadium ends are independent. The canonical
// first-half coordinate convention is home +X / away -X. A second
// period reverses the orientation, NOT the team or player identities.
export function validateAttackPolarity(polarity){
 if(polarity!==1&&polarity!==-1)throw new TypeError('Attack polarity must be +1 or -1');
 return polarity;
}
export function oppositeTeam(team){
 if(team!=='home'&&team!=='away')throw new TypeError('Canonical team required');
 return team==='home'?'away':'home';
}
export function attackDirection(team,polarity=1){
 validateAttackPolarity(polarity);
 if(team!=='home'&&team!=='away')throw new TypeError('Canonical team required');
 return (team==='home'?1:-1)*polarity;
}
export function teamAttackingEnd(end,polarity=1){
 validateAttackPolarity(polarity);
 if(end!==1&&end!==-1)throw new TypeError('Physical goal end must be +1 or -1');
 return end===attackDirection('home',polarity)?'home':'away';
}

// Bounded kickoff readiness: original players in their new own half,
// original keepers in the correct penalty areas. No formation teleport.
export function nativeHalfFormationReady(players){
 return Array.isArray(players)&&players.length===22&&new Set(players.map(p=>p.id)).size===22&&
 players.every(p=>['home','away'].includes(p.team)&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&
  (p.id==='away-10'||(p.x*attackDirection(p.team,-1)<=-1&&
   (p.role!=='goalkeeper'||Math.abs(p.x)>=36&&Math.abs(p.y)<=20.16))));
}

// Bounded forward bearing toward the opponent's goal centre.
export function goalwardCarryUnit(ball,team,polarity=1){
 const dir=attackDirection(team,polarity);
 if(![ball?.x,ball?.y].every(Number.isFinite))throw new TypeError('Live ball coordinates required');
 const angle=Math.max(-.70,Math.min(.70,Math.atan2(-ball.y,Math.max(1.5,52.5-dir*ball.x))));
 return Object.freeze({x:dir*Math.cos(angle),y:angle===0?0:Math.sin(angle)});
}

// In open space a straight rolling carry remains straight until it needs
// a goalward lane correction. Use the same live bearing for locomotion
// and the next authenticated ground touch; never rotate the ball itself.
export function nativeOpenCarryUnit(ball,team,polarity=1){
 const dir=attackDirection(team,polarity);
 const distance=52.5-dir*ball.x;
 return distance>=-.11&&distance<=12&&Math.abs(ball.y)>2.8?
  goalwardCarryUnit(ball,team,polarity):Object.freeze({x:dir,y:0});
}

// A virtual running waypoint can extend past the ordinary body-centre
// limit near an open goal mouth. The canonical mover STILL clips actual
// player XY to its existing pitch bound. This avoids early braking caused
// by treating the body-centre boundary as a stationary football target.
export function nativeCarryPursuitTarget({target,player,ball,unit,team,polarity=1}){
 const dir=attackDirection(team,polarity),goalDistance=52.5-dir*ball.x;
 const forward=(ball.x-player.x)*dir;
 const inMouth=goalDistance>=-.11&&goalDistance<=2&&Math.abs(ball.y)<=3.55&&Math.abs(player.y)<=3.22&&forward>=.08&&unit.x*dir>0;
 return Object.freeze({x:inMouth?dir*Math.min(53.5,Math.max(dir*target.x,dir*ball.x)):
  Math.max(-52.06,Math.min(52.06,target.x)),y:Math.max(-33.56,Math.min(33.56,target.y))});
}

// Shared ground-shot approach envelope. This is a range check, not a
// promise of a clear lane or authority to execute a shot.
export const NATIVE_GROUND_SHOT_MAX_RANGE_M=35;
export function inNativeGroundShotRange(ball,team,polarity=1){
 const goal=52.5*attackDirection(team,polarity);
 return Math.abs(goal-ball.x)<=NATIVE_GROUND_SHOT_MAX_RANGE_M&&Math.abs(ball.y)<=20;
}
