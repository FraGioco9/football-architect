// #900 / #890: owner-approved, single-PR scope. This is not a dependency
// proof or a waiver of integrated regression coverage. Only the exact
// reviewed locomotion diff may defer the incidental autonomous goal.
const {execFileSync}=require('node:child_process');
const approvedNumber=890;
const approvedRef='feat/886-shared-player-locomotion';
const approvedChanges=Object.freeze([
 [
  "match-engine/lab/index.html",
  "M",
  "738b9b76834fa82dbece924f7a9ccc4ccb9b031c",
  "116686721d4af9aad6dd07802bcc1f50b5e4a89f"
 ],
 [
  "match-engine/src/core.mjs",
  "M",
  "5d196705b5427e15dff927571e680a13442a0cc1",
  "da674b82e2f011789ac4588156f734acf6b681d3"
 ],
 [
  "match-engine/src/individual-kinematics.mjs",
  "M",
  "1e906a2fe00348f233a2b76039efec222fb9a61c",
  "82f63f16880e4bf9d36470e3d08889450ea6aedd"
 ],
 [
  "match-engine/src/isolated-dribble-touches.mjs",
  "M",
  "8f993018cdf3805e2e41debd624505d5b6834d56",
  "4847980233f766ededda4da854eb78fc0fbad216"
 ],
 [
  "match-engine/src/lab.mjs",
  "M",
  "86386b291369266476c69669deb74ae1c78ba2ec",
  "6e6b4e5821e16a66a9676f9e1f54c8cb10200074"
 ],
 [
  "match-engine/src/movement-lab-scenarios.mjs",
  "M",
  "5bd9e697c8acce553223064515d64867020fe79e",
  "00b16cc301a983c611ed8ea3eb2d1f2b210243d3"
 ],
 [
  "match-engine/src/movement-labs.mjs",
  "M",
  "3264cfcd70ec762bad5a506d5b59384eb6fc56ac",
  "5787a9863a654a6e3bef3a6eb3be53d7991872a0"
 ],
 [
  "match-engine/src/native-fixed-carry-impulse.mjs",
  "M",
  "6248f1d41224cf084ef51bec94aa9ca3bca2fc76",
  "f3001acf2f93ed86315841617d9dc672efd015ca"
 ],
 [
  "match-engine/src/native-open-carry-cycle.mjs",
  "M",
  "709082d6ab91c6185c5e31f6951facaae28bbfc9",
  "798a3849300a704eb4cadc28de24b523dedcaac3"
 ],
 [
  "match-engine/src/player-movement.mjs",
  "M",
  "4ec252651d3bf3a5b2cbcfc25e3ead07bf1e2947",
  "4aebbe883d658589cfc5262687b26594375187a4"
 ],
 [
  "match-engine/src/private-physical-action-executor.mjs",
  "M",
  "cc6736cbf9dd0ace1afe80e38d9e8e7b777b363c",
  "7337e71245d9e34640b08413767e080c2ac96993"
 ],
 [
  "match-engine/src/rapier-foot-contact-bridge.mjs",
  "M",
  "9fc2b356131442808932241c7e44e911243b641b",
  "dda158628a7fda9847edc4d6606d018e15bf7806"
 ],
 [
  "match-engine/src/running-capacity.mjs",
  "A",
  "0000000000000000000000000000000000000000",
  "de1d0813f9431fa5afbbc35753e8e0388b286eda"
 ],
 [
  "match-engine/src/solo-carry-attribute-calibration.mjs",
  "M",
  "d78fac00f5db24f994f4f66674cf3262677104ef",
  "8a79b349b5e9d119e108e4541da5b35220e78766"
 ],
 [
  "match-engine/src/solo-carry-phases.mjs",
  "M",
  "8d6136ec442b9b828924b31bab04e3528ca26e61",
  "b55d9b978added5eb56e5f52b9ff85bc58107283"
 ],
 [
  "match-engine/tests/action-labs-browser.test.mjs",
  "M",
  "b992c8a58196ad643b10537dc42f631b031e0878",
  "ac61ee751c882d56540608a233b8553f840b8963"
 ],
 [
  "match-engine/tests/action-labs.test.mjs",
  "M",
  "cbfd670dc2cea5d46565e55f2b173943040761ac",
  "e86c122bf0bc26a76e00c8fb335da0fcabde18a0"
 ],
 [
  "match-engine/tests/individual-kinematics.test.mjs",
  "M",
  "98733723cf6721f926b06634e1dac395e418a2d4",
  "79752079a166be8814173d58c4216e9ef43ca605"
 ],
 [
  "match-engine/tests/lab-route.test.mjs",
  "M",
  "b55244084451d33ab64fe949df2c04016d1fba21",
  "ee44fba754bba6b42c613719a91d68cb6d7de21d"
 ],
 [
  "match-engine/tests/movement-labs.test.mjs",
  "M",
  "172941dd8ce7251027f42bd424786c6cc94b2ea4",
  "26e01a96b68b744bbbce82478c358532f4bbe51c"
 ],
 [
  "match-engine/tests/native-open-carry-cycle.test.mjs",
  "M",
  "6bacd6dc357a273cb966526dd9e1b2bdf8136300",
  "a6ae1b55c2d2d8c1518e9ba1b4d8891f67ae24de"
 ],
 [
  "match-engine/tests/natural-movement-research-lab-m21.test.mjs",
  "M",
  "b2cb0220b15cc7483e0abdffaadc9a51f78a16fb",
  "3308b7245d9bc8c609d19de79ba74872d808da21"
 ],
 [
  "match-engine/tests/player-foot-contact-foundation.test.mjs",
  "M",
  "670ec769152519a2936d70896c146f8f86f06276",
  "5c2fdfcd106045ddd8bf06a04eebaa75eb9b4568"
 ],
 [
  "match-engine/tests/private-physical-action-executor.test.mjs",
  "M",
  "8e813e6532bdd1f12ad15848efe87d51e5000d6a",
  "f806d82fa12ce8b698832f33e968870249397f74"
 ],
 [
  "match-engine/tests/small-sided-lab.test.mjs",
  "M",
  "eaaf64d5404b2063762b18eb0da44f79cff6d169",
  "07dbd66ba951d8286a1c9c853c9ef8e8c3f67ac6"
 ],
 [
  "match-engine/tests/small-sided-native-body-guard.test.mjs",
  "M",
  "62f3a6462c82656452e1dac29a325dc7076acc34",
  "53793b4de0d658edc3eafa7ebf34fe53fd163de0"
 ],
 [
  "match-engine/tests/solo-carry-native-fixed-lab.test.mjs",
  "M",
  "8a88c6725353d7bf30bb0d752de9bd1660ab18e5",
  "4b82aee70964e3aca056a6dfdca4e7891d07c6ae"
 ],
 [
  "tools/dev-standings-preview.mjs",
  "M",
  "dc4239cb421b0a66f66110aa96e53b899ffa0b1e",
  "bada9b598c60198c6c878b6092d6f1a25d967bee"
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
