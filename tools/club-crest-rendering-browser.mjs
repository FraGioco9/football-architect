// Real Chromium XML, alpha bounds and exact raster parity for metadata-only changes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {clubCrestAssets} from './club-crest-assets.mjs';
import {visualSignature} from './club-crest-metadata.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
export async function verifyCrestRendering(browser){
 const event=process.env.GITHUB_EVENT_PATH?JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')):null;
 const base=event?.pull_request?.base?.sha;
 const baseTree=base?new Set(execFileSync('git',['ls-tree','-r','--name-only',base,'--','assets/clubs'],{encoding:'utf8'}).trim().split('\n')):new Set();
 const context=await browser.newContext({serviceWorkers:'block'});
 let rendered=0,parity=0,unchanged=0,designChanges=0;
 try{
  await context.route('**/*',route=>route.abort());
  const page=await context.newPage();
  for(const [id,path] of Object.entries(clubCrestAssets().catalog)){
   const current=read(path);
   const previous=baseTree.has(path)?execFileSync('git',['show',base+':'+path],{encoding:'utf8',maxBuffer:8*1024*1024}):null;
   const compare=previous!==null&&visualSignature(previous)===visualSignature(current);
   const original=compare&&previous!==current?previous:null;
   const result=await page.evaluate(async({current,original})=>{
    async function image(svg){
     const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
     if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg'||doc.documentElement.namespaceURI!=='http://www.w3.org/2000/svg')throw Error('Invalid SVG XML');
     const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
     const img=new Image();
     try{img.src=url;await img.decode();return img;}finally{URL.revokeObjectURL(url)}
    }
    function pixels(img,size){
     const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
     const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,size,size);
     return ctx.getImageData(0,0,size,size).data;
    }
    const a=await image(current),b=original?await image(original):null;
    const sizes=b?[16,24,32,48,64,1024]:[1024],mismatches=[];
    let bounds=null;
    for(const size of sizes){
     const data=pixels(a,size);
     if(b){const old=pixels(b,size);let n=0;for(let i=0;i<data.length;i+=4)if(data[i]!==old[i]||data[i+1]!==old[i+1]||data[i+2]!==old[i+2]||data[i+3]!==old[i+3])n++;if(n)mismatches.push({size,pixels:n});}
     if(size===1024){let l=size,t=size,r=-1,d=-1;for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(data[(y*size+x)*4+3]){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);d=Math.max(d,y)}bounds={l,t,r,d,height:d-t+1};}
    }
    return {width:a.naturalWidth,height:a.naturalHeight,bounds,mismatches};
   },{current,original});
   assert.equal(result.width,1024,id+' intrinsic width');assert.equal(result.height,1024,id+' intrinsic height');
   const b=result.bounds;assert.ok(b&&b.l>0&&b.t>0&&b.r<1023&&b.d<1023,id+' transparent perimeter '+JSON.stringify(b));
   assert.ok(b.height>=Math.ceil(1024*.88)&&b.height<=Math.floor(1024*.92),id+' height outside 88–92% '+JSON.stringify(b));
   assert.deepEqual(result.mismatches,[],id+' metadata-only pixel parity');
   rendered++;
   if(compare){parity++;if(previous===current)unchanged++;}
   else if(previous!==null)designChanges++;
  }
 }finally{await context.close()}
 console.log('PASS club crest render: '+rendered+'; baseline parity '+parity+' ('+unchanged+' byte-identical); intentional/nonmetadata changes '+designChanges);
}
