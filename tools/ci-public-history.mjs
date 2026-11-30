// Pinned historical evidence replay, read-only and never merge authority.
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {domains,planExact} from './ci-impact-planner.mjs';
import {exactCandidateInventory} from './ci-public-inventory.mjs';
const playerPaths=Object.freeze(['assets/player-detail.js','players/_shared/index.html','tests/player-detail.test.mjs','tools/render-player-detail.mjs']);
const previewPath='backend/src/preview.ts';
const previewNeedle='/players/_shared/index.html';
const vetoReason='backend-consumer-boundary-unverified';
export const historyCases=Object.freeze({
 'player-838':Object.freeze({base:'1079a324bda3d84386fbaf69099a29bce780d7b9',head:'842bd4a6e472806040a527767bd271e27a923c4d',area:'player-detail',files:4,siteFiles:210,mode:'full',paths:playerPaths}),
 'crest-834':Object.freeze({base:'5bf1fa64a1e95b5a2b0e8d8f840c82fa2ebaa6ac',head:'1079a324bda3d84386fbaf69099a29bce780d7b9',area:'crest-projection',files:7,siteFiles:210,mode:'scoped'}),
 'crest-pt4':Object.freeze({base:'1079a324bda3d84386fbaf69099a29bce780d7b9',head:'cde7562a7e5f725350fb87f799697259f1a24d5f',area:'crest-projection',files:7,siteFiles:210,mode:'scoped'})
});
function previewConsumer(ref){
 const result=spawnSync('git',['grep','-I','-q','-F','-e',previewNeedle,ref,'--',previewPath],{encoding:'utf8'});
 return !result.error&&result.status===0;
}
export function replayHistory(name,{plan=planExact,inventory=exactCandidateInventory,hasPreviewConsumer=previewConsumer}={}){
 if(!Object.hasOwn(historyCases,name))throw Error('Unknown historical evidence case');
 const expected=historyCases[name],blocked=expected.mode==='full';
 const impact=plan({base:expected.base,head:expected.head,requireCheckout:false});
 const failure=()=>Error('Historical dependency boundary unavailable: '+name+' ('+(impact?.selected?.[0]?.reason??'unknown')+')');
 if(impact.base!==expected.base||impact.head!==expected.head||impact.mode!==expected.mode||
    impact.changes?.length!==expected.files)throw failure();
 let veto=null;
 if(blocked){
  // The real Player shell is served by the protected preview Worker.
  // An expected FULL outcome is valid negative proof, not a skip receipt.
  // Require the exact delta, every domain, and bilateral real Git evidence.
  if(JSON.stringify(impact.changes.map(c=>c.path).sort())!==JSON.stringify([...expected.paths].sort())||
     impact.areas?.length!==0||impact.excluded?.length!==0||
     impact.selected?.length!==domains.length||
     domains.some(d=>!impact.selected.some(x=>x.domain===d&&x.reason===vetoReason))||
     ![expected.base,expected.head].every(ref=>hasPreviewConsumer(ref)===true))throw failure();
  veto={reason:vetoReason,consumer:previewPath,reference:previewNeedle,verifiedAt:[expected.base,expected.head]};
 }else if(impact.areas?.length!==1||impact.areas[0]!==expected.area)throw failure();
 const report=inventory(impact);
 const closed=blocked?[]:report.reviewedClosedInputs;
 if(report.authority!=='shadow-only'||report.status!==(blocked?'full':'candidate')||
    report.area!==(blocked?null:expected.area)||
    !Array.isArray(report.required)||report.required.length!==expected.siteFiles||
    !Array.isArray(report.candidate)||!Array.isArray(report.pendingReview)||
    !Array.isArray(closed)||
    (blocked&&(report.reason!=='no-reviewed-public-candidate'||report.pendingReview.length!==0||
      (report.reviewedClosedInputs?.length??0)!==0)))
  throw Error('Historical Site inventory unavailable: '+name+' ('+report.reason+')');
 const partition=[...report.candidate,...report.pendingReview].map(x=>x.test);
 if(partition.length!==report.required.length||new Set(partition).size!==partition.length||
    report.required.some(p=>!partition.includes(p))||
    closed.some(x=>!report.pendingReview.some(y=>y.test===x.test)))
  throw Error('Incomplete historical Site partition: '+name);
 return {case:name,authority:'shadow-only',base:expected.base,head:expected.head,
  expectedArea:expected.area,mode:impact.mode,veto,changes:impact.changes,selected:impact.selected,excluded:impact.excluded,
  inventory:{...report,reviewedClosedInputs:closed}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const name=process.argv[2];
 console.log(JSON.stringify(replayHistory(name),null,2));
}
