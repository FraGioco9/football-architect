// Pinned historical evidence replay, read-only and never merge authority.
import {pathToFileURL} from 'node:url';
import {planExact} from './ci-impact-planner.mjs';
import {exactCandidateInventory} from './ci-public-inventory.mjs';
export const historyCases=Object.freeze({
 'player-838':Object.freeze({base:'1079a324bda3d84386fbaf69099a29bce780d7b9',head:'842bd4a6e472806040a527767bd271e27a923c4d',area:'player-detail',files:4,siteFiles:210}),
 'crest-834':Object.freeze({base:'5bf1fa64a1e95b5a2b0e8d8f840c82fa2ebaa6ac',head:'1079a324bda3d84386fbaf69099a29bce780d7b9',area:'crest-projection',files:7,siteFiles:210}),
 'crest-pt4':Object.freeze({base:'1079a324bda3d84386fbaf69099a29bce780d7b9',head:'cde7562a7e5f725350fb87f799697259f1a24d5f',area:'crest-projection',files:7,siteFiles:210})
});
export function replayHistory(name,{plan=planExact,inventory=exactCandidateInventory}={}){
 if(!Object.hasOwn(historyCases,name))throw Error('Unknown historical evidence case');
 const expected=historyCases[name];
 const impact=plan({base:expected.base,head:expected.head,requireCheckout:false});
 if(impact.base!==expected.base||impact.head!==expected.head||impact.mode!=='scoped'||
    impact.areas?.length!==1||impact.areas[0]!==expected.area||impact.changes?.length!==expected.files)
  throw Error('Historical dependency boundary unavailable: '+name);
 const report=inventory(impact);
 if(report.authority!=='shadow-only'||report.status!=='candidate'||report.area!==expected.area||
    !Array.isArray(report.required)||report.required.length!==expected.siteFiles||
    !Array.isArray(report.candidate)||!Array.isArray(report.pendingReview)||
    !Array.isArray(report.reviewedClosedInputs))
  throw Error('Historical Site inventory unavailable: '+name);
 const partition=[...report.candidate,...report.pendingReview].map(x=>x.test);
 if(partition.length!==report.required.length||new Set(partition).size!==partition.length||
    report.required.some(p=>!partition.includes(p))||
    report.reviewedClosedInputs.some(x=>!report.pendingReview.some(y=>y.test===x.test)))
  throw Error('Incomplete historical Site partition: '+name);
 return {case:name,authority:'shadow-only',base:expected.base,head:expected.head,
  changes:impact.changes,selected:impact.selected,excluded:impact.excluded,inventory:report};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const name=process.argv[2];
 console.log(JSON.stringify(replayHistory(name),null,2));
}
