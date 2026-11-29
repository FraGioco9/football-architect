import test from 'node:test';
import assert from 'node:assert/strict';
import {domains,planImpact,parseRawDiff,planExact} from '../tools/ci-impact-planner.mjs';

const entry=(path,status='M',oldMode=status==='A'?'000000':'100644',newMode='100644')=>({path,status,oldMode,newMode});
const checked={backendBoundaryVerified:true};
const pick=p=>p.selected.map(x=>x.domain);
const excluded=p=>p.excluded.map(x=>x.domain);
function complete(p){
 assert.deepEqual([...pick(p),...excluded(p)].sort(),[...domains].sort());
 assert.equal(new Set([...pick(p),...excluded(p)]).size,domains.length);
 assert.ok([...p.selected,...p.excluded].every(x=>x.reason.length));
}
test('#838 player view changes include generator and protected preview consumers',()=>{
 const files=['assets/player-detail.js','players/_shared/index.html','tests/player-detail.test.mjs','tools/render-player-detail.mjs'].map(p=>entry(p));
 const p=planImpact(files,checked);
 complete(p);
 assert.equal(p.mode,'scoped');
 assert.deepEqual(p.areas,['player-detail']);
 for(const d of ['integrity','site','browser','visual','admin-browser'])assert.ok(pick(p).includes(d));
 for(const d of ['backend-runtime','migration','ongoing-world','engine'])assert.ok(excluded(p).includes(d));
 assert.equal(planImpact(files).mode,'full');
});
test('CSS keeps visual and browser consumers; shared backend sources fail closed',()=>{
 for(const path of ['assets/player-detail.css','assets/app.css','assets/account.css']){
  const p=planImpact([entry(path)],checked);
  complete(p);assert.ok(pick(p).includes('visual'));assert.ok(pick(p).includes('browser'));
 }
 for(const path of ['assets/competition-model.js','assets/match-public-context.mjs','assets/routes-registry.mjs','assets/not-reviewed.css','data/clubs.json']){
  assert.equal(planImpact([entry(path)],checked).mode,'full',path);
 }
});
test('crest projections only narrow after independent semantic verification',()=>{
 const entries=[entry('assets/clubs/IT/5/crest.svg','A'),entry('assets/match-public-context.mjs'),entry('clubs/_shared/identity.json'),entry('clubs/_shared/manifest.json'),entry('competitions/_shared/compact.json'),entry('competitions/_shared/manifest.json'),entry('matches/_shared/index.html')];
 assert.equal(planImpact(entries).mode,'full');
 const p=planImpact(entries,{crestVerified:true});
 complete(p);assert.equal(p.mode,'scoped');assert.ok(pick(p).includes('branding'));assert.ok(excluded(p).includes('ongoing-world'));
 assert.equal(planImpact([...entries,entry('data/clubs.json')],{crestVerified:true}).mode,'full');
});
test('read APIs, economy, migrations and match engine retain ongoing validation until proven isolated',()=>{
 for(const path of ['backend/src/public-player-contract-read.ts','backend/src/index.ts','backend/src/payroll-settlement-command.ts','backend/migrations/0046_player_lifecycle_season_two.sql','match-engine/src/core.mjs']){
  const p=planImpact([entry(path)],checked);complete(p);
  for(const d of ['backend-runtime','migration','ongoing-world'])assert.ok(pick(p).includes(d),path+' '+d);
 }
 const mixed=planImpact(['assets/player-detail.js','backend/src/public-player-contract-read.ts'].map(p=>entry(p)),checked);
 assert.equal(mixed.mode,'full');assert.equal(mixed.excluded.length,0);
});
test('unknown, mixed, malformed, deleted, symlink and CI changes never narrow',()=>{
 for(const entries of [[],[entry('../escape')],[entry('assets/player-detail.js','D','100644','000000')],
 [entry('assets/player-detail.js','M','100644','120000')],[entry('assets/player-detail.js','M','100644','100755')],
 [entry('assets/player-detail.js'),entry('assets/player-detail.js')],[entry('guide/index.html'),entry('assets/player-detail.js')],
 [entry('.github/workflows/admin-world-checks.yml')],[entry('tools/ci-impact-planner.mjs')],[entry('docs/ci/README.md')]]){
  const p=planImpact(entries,checked);complete(p);assert.equal(p.mode,'full');assert.deepEqual(p.excluded,[]);
 }
});
test('raw Git evidence retains modes and rejects truncated and rename-shaped input',()=>{
 const zero='0'.repeat(40),a='a'.repeat(40),b='b'.repeat(40);
 const raw=':100644 100644 '+a+' '+b+' M\0assets/player-detail.js\0:000000 100644 '+zero+' '+b+' A\0assets/clubs/IT/5/crest.svg\0';
 assert.deepEqual(parseRawDiff(raw),[entry('assets/clubs/IT/5/crest.svg','A'),entry('assets/player-detail.js')]);
 assert.throws(()=>parseRawDiff(raw.slice(0,-1)));
 assert.throws(()=>parseRawDiff(':100644 100644 '+a+' '+b+' R100\0old\0new\0'));
 const p=planExact({base:'bad',head:a});complete(p);assert.equal(p.mode,'full');
});
