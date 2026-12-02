// #900 / #914: owner-approved, single-PR scope (supersedes merged #890). This is not a dependency
// proof or a waiver of integrated regression coverage. Only the exact
// reviewed locomotion diff may defer the incidental autonomous goal.
const {execFileSync}=require('node:child_process');
const approvedNumber=914;
const approvedRef='feat/893-shared-carry-movement-intent';
const approvedChanges=Object.freeze([
 [
  "match-engine/src/action-labs.mjs",
  "M",
  "a87f56f2268ad9bd4aae97d4608ae6f5ef5ce523",
  "9dc876e2a9992b22a1b789cc90dabe05e72be345"
 ],
 [
  "match-engine/src/core.mjs",
  "M",
  "da674b82e2f011789ac4588156f734acf6b681d3",
  "26017f210da25abd47818bf5774b2cb5feff402c"
 ],
 [
  "match-engine/src/isolated-dribble-touches.mjs",
  "M",
  "4847980233f766ededda4da854eb78fc0fbad216",
  "3f78d72b8c7c2a50707aa229b0505eaf1bcdf931"
 ],
 [
  "match-engine/src/lab.mjs",
  "M",
  "6e6b4e5821e16a66a9676f9e1f54c8cb10200074",
  "db7e62e56f31b711d6ff945bf1ac961a649d3747"
 ],
 [
  "match-engine/src/native-carry-contact-events.mjs",
  "M",
  "4bf6c7cafff4dc0e253ba8160e83ab1a578cebbd",
  "0dd35f71be9fe38a9567f2c2dad24132c69cf554"
 ],
 [
  "match-engine/src/native-open-carry-cycle.mjs",
  "M",
  "798a3849300a704eb4cadc28de24b523dedcaac3",
  "62e339fc83814032aa30911a4346a7db2c452d58"
 ],
 [
  "match-engine/src/native-sole-brake-policy.mjs",
  "A",
  "0000000000000000000000000000000000000000",
  "2e3a84e0678de36cbf4698d47fb1362e24be8446"
 ],
 [
  "match-engine/src/player-ball-uniform-autonomous-action.mjs",
  "M",
  "7e37e211b3fdfc8ef7447a77fc064d9a29fe94c1",
  "7e78d1849aa40411a9962a174e083bf57906f8bd"
 ],
 [
  "match-engine/src/player-foot-contact.mjs",
  "M",
  "24f9fc858366746b6e505dd8c82e279366d78884",
  "d0538ca5678bcba26e967e7d8b3f8aeebea2c013"
 ],
 [
  "match-engine/src/player-movement.mjs",
  "M",
  "4aebbe883d658589cfc5262687b26594375187a4",
  "ec3e511efe50fb4e51ff9b9036db7b019ccd13be"
 ],
 [
  "match-engine/src/private-physical-action-executor.mjs",
  "M",
  "7337e71245d9e34640b08413767e080c2ac96993",
  "e8839248fe92bb506392563cd45bbffe42f9f8a7"
 ],
 [
  "match-engine/src/rapier-foot-contact-bridge.mjs",
  "M",
  "dda158628a7fda9847edc4d6606d018e15bf7806",
  "6aaf2ed9e5ee08b8a9eb1c6fa22b32e0985fd904"
 ],
 [
  "match-engine/src/small-sided-lab-scenarios.mjs",
  "M",
  "814671359e9b8f14915f1c9e637724500dc8a673",
  "c626966ff9b7b17a5e5aa524ea0707988acccbbf"
 ],
 [
  "match-engine/src/solo-carry-phases.mjs",
  "M",
  "b55d9b978added5eb56e5f52b9ff85bc58107283",
  "4837b1530d2a9e42a22b59b54a7ab501a40a97ac"
 ],
 [
  "match-engine/tests/action-labs-browser.test.mjs",
  "M",
  "ac61ee751c882d56540608a233b8553f840b8963",
  "05d60f550544ee65c2874a32dd336c42ff0ac536"
 ],
 [
  "match-engine/tests/action-labs.test.mjs",
  "M",
  "e86c122bf0bc26a76e00c8fb335da0fcabde18a0",
  "5080ea908e7c7d28a5713e05d01652c21300a394"
 ],
 [
  "match-engine/tests/lab-route.test.mjs",
  "M",
  "ee44fba754bba6b42c613719a91d68cb6d7de21d",
  "ef9d862fa676c4e7e6c14da8e0c1fa76c8ec6db4"
 ],
 [
  "match-engine/tests/native-open-carry-cycle.test.mjs",
  "M",
  "a6ae1b55c2d2d8c1518e9ba1b4d8891f67ae24de",
  "0d83c2bc96a28d52b881802311a8c5000549dd99"
 ],
 [
  "match-engine/tests/player-foot-contact-foundation.test.mjs",
  "M",
  "5c2fdfcd106045ddd8bf06a04eebaa75eb9b4568",
  "5e8327b6c47330692cdd65a5334120ac01ccdbe8"
 ],
 [
  "match-engine/tests/private-physical-action-executor.test.mjs",
  "M",
  "f806d82fa12ce8b698832f33e968870249397f74",
  "10e7e4c9e83054362278a10efc1af1bf359c7ba7"
 ],
 [
  "match-engine/tests/small-sided-lab.test.mjs",
  "M",
  "07dbd66ba951d8286a1c9c853c9ef8e8c3f67ac6",
  "e8c1ad812d8fe3e6bc98c9f1811ee200516ffca5"
 ],
 [
  "tools/dev-standings-preview.mjs",
  "M",
  "f6e1880627471b0b59041c6f90e466c9abad6743",
  "4c16e78cc7051eed5901fadace3e8a399fc5dcd0"
 ]
]);
const validSha=s=>/^[a-f0-9]{40}$/.test(s??'');
function decideLocomotion({prNumber,headRef,changes,base,head,ancestor}={}){
 if(prNumber!==approvedNumber||headRef!==approvedRef||!validSha(base)||!validSha(head)||base===head||ancestor!==true||!Array.isArray(changes)||changes.length!==approvedChanges.length)return 'full';
 const canonical=rows=>JSON.stringify([...rows].sort((a,b)=>a[0].localeCompare(b[0])));
 return canonical(changes)===canonical(approvedChanges)?'locomotion':'full';
}
function parseRawDiff(raw){
 const fields=raw.split('\0');if(fields.pop()!==''||fields.length%2)throw Error('Malformed raw diff');
 const changes=[];
 for(let i=0;i<fields.length;i+=2){
  const m=/^:(000000|100644) 100644 ([a-f0-9]{40}) ([a-f0-9]{40}) ([AM])$/.exec(fields[i]);
  if(!m||m[4]==='A'&&m[1]!=='000000'||m[4]==='M'&&m[1]!=='100644')throw Error('Unreviewed mode/status');
  changes.push([fields[i+1],m[4],m[2],m[3]]);
 }
 return changes;
}
function trustedEngineScope({prNumber,headRef,base,head,cwd=process.cwd()}={}){
 if(!validSha(base)||!validSha(head)||prNumber!==approvedNumber||headRef!==approvedRef)return 'full';
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:8*1024*1024,stdio:['ignore','pipe','ignore']});
 try{
  if(git('rev-parse','HEAD').trim()!==head)return 'full';
  git('merge-base','--is-ancestor',base,head);
  const changes=parseRawDiff(git('diff','--raw','-z','--no-abbrev','--no-renames',base,head));
  return decideLocomotion({prNumber,headRef,base,head,ancestor:true,changes});
 }catch{return 'full';}
}
if(require.main===module)console.log(trustedEngineScope({prNumber:Number(process.env.PR_NUMBER),headRef:process.env.PR_HEAD_REF,base:process.env.PR_BASE_SHA,head:process.env.PR_HEAD_SHA}));
module.exports={approvedNumber,approvedRef,approvedChanges,decideLocomotion,parseRawDiff,trustedEngineScope};
