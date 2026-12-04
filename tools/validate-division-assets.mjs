// DIV-ASSET-07: deterministic SVG paths; no separate logo registry.
import {readFileSync,lstatSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {competitionLogoUrl,themedCompetitionIds} from "../assets/public-image-urls.mjs";
const ROOT=fileURLToPath(new URL("../",import.meta.url));
const CANONICAL=JSON.parse(readFileSync(new URL("../data/divisions.json",import.meta.url),"utf8"));
// Pin remaining original files to exact blob identities from the pre-rework
// approved main tree. Replaced assets no longer require archived copies.
const ORIGINAL_PINS=Object.freeze({});
const NEW_PINS=Object.freeze({
  "BR-2": {
    "primary": "69f4eeea3e3a21fb15a088fb32e6e8f7638f0143",
    "primary-dark": "05cad58fe0e61c0ea47587954c46eed2c792f201",
    "compact": "9a19618dbd171d2f1e1b199e8c52ee8f749d9627",
    "compact-dark": "36847bf871ba3e3de70dffddd7a7a53e1ae0eb91"
  },
  "BR-1": {
    "primary": "c767da67192ea0835c4b922d310171204deb7083",
    "primary-dark": "910b5c41f31c6a5b1a9e09bd85187d791007c996",
    "compact": "0d41ec484b6f6ef61e6d579c5283f25457804140",
    "compact-dark": "4b74f369362b712e91567acf7be422a3264e4b4b"
  },
  "PT-2": {
    "primary": "480378f40def1f2788d6479019f91cd4e44b3686",
    "primary-dark": "be69d1c56a09c3d4423b95ca4190886df1c86386",
    "compact": "b586d0027d8a481b8ec787f50bf438b0a45b1e03",
    "compact-dark": "b121db264c2a572548acafd7d7bdc5c11251f2bd"
  },
  "NL-2": {
    "primary": "a810fb11aef526efccb5f1351b38f0e1a3ad59c0",
    "primary-dark": "c783d4e0f9342526bdf46eb7157241745f973ade",
    "compact": "c9db81f8e802b09e1bd021cac5db4c811ee24363",
    "compact-dark": "ae847730981d22c53421b639f2db7930e50cdd4f"
  },
  "NL-1": {
    "primary": "32f7d7f5fd41fc529599f7e5a0c8ba24b3302f0c",
    "primary-dark": "0adf5145c4470938bea7698f00ad7811dc2f8440",
    "compact": "547e17a2bc26efbb40334a592abccad834e39f2f",
    "compact-dark": "556de2f3a0175ea6f0dd82ccef8f6e1ec60bc5a1"
  },
  "PT-1": {
    "primary": "6a9029d6ef5e7fa655967b930b8c9f3a7d33b5d9",
    "primary-dark": "131356b06706f64faa6b8464a44dc1f4120192c2",
    "compact": "d54be709aaf8c23c5f3580cb54ad0ba1e76af7c3",
    "compact-dark": "37bddd737efde89e5514a8eeb31a04767b4531a1"
  },
  "DE-2": {
    "primary": "db380cfca9153b2fd277571bd86a3b655714330f",
    "primary-dark": "5999003c72ffd584dc6f38b8f3fc213d9a6c6cb3",
    "compact": "92a2fc01d7c92f676c2db13beb3d5af7277fef3b",
    "compact-dark": "9c7d749650ff6c91be5707c57e20ad2d7a3e29d9"
  },
  "DE-1": {
      "primary": "0e171a4d51fe993cd3d99d3ade33c72e645a214f",
      "primary-dark": "3f53107dfdc759f10361e3f3a46cd33d665dbb86",
      "compact": "8d42dccdb018b10555e8fdeefdb578948fa14c86",
      "compact-dark": "eba280438344bbe939c3d809fcb4d6d378e3a963"
  },
  "ENG-2": {
    "primary": "e3bf5721761b8be7c932838b70d8f0fc2696f640",
    "primary-dark": "ad33ccb46454e9f73741951ba179ad23d27f6403",
    "compact": "bc6bcf9bc746cb667d2b5e72d11c56e2b69a7049",
    "compact-dark": "a50996a9fd49ea7835f9ca1306c2bd1182344b68"
  },
  "ENG-1": {
    "primary": "9d5e6040e443115d9a51517be478e17271823f21",
    "primary-dark": "95bcb6a93c9e1ad54e9901c0633cfb14a9fcec09",
    "compact": "a62c89f197932035417c62ff0a4fea2656c9cb3e",
    "compact-dark": "8f488877eb6a0615233bb4dc40bca29840532e63"
  },
  "FR-2": {
    "primary": "3c1780ac11f838f780412ffde148055172babb01",
    "primary-dark": "d25abda7716b170ad5a27840904564b4306e5303",
    "compact": "815d0a95cc921e5964c2ff34392c2a728801b338",
    "compact-dark": "a1df42b0bd467e09ccd2235c09b9b5faeabefe69"
  },
  "FR-1": {
    "primary": "6b005acaa0fa09e55013bd92d48e75bf326b9549",
    "primary-dark": "a7e3cc59c265797336b55d483bb2db2ec9e0f867",
    "compact": "35e406770ce1e642e81c0b8a7b4d6447b461edd3",
    "compact-dark": "c1c32c1103f6798e70b6080afe22c77a54c5dc84"
  },
  "int-1": {
    "primary": "e13e0ffa23b0be8183160548acc5bc04fcf79050",
    "primary-dark": "e0f67cd26ecc3395d8637b226166189aef15c5af",
    "compact": "2d9b3a1e953dd42d6e5c9a1b10ae620c0a171900",
    "compact-dark": "b9a81eb676cd83cb7036cefd5e524aa0556deb22"
  },
  "int-2": {
    "primary": "c6e43b853fd32c119dd5a0c7cacd193f17533285",
    "primary-dark": "11e5347e8ba1079519a19805c235c247ec203d63",
    "compact": "5ba9a3e15ad4785904bc4ebfde0c59b395529178",
    "compact-dark": "aa7d0c2da996de6bbbd94afbbcf748613c2fdf0a"
  },
  "IT-1": {
    "primary": "af11d423995bec205ec9e58b7cef1848ace130d6",
    "primary-dark": "7cc72fb03e5f31eed5f464b4c451816ec7f37c1e",
    "compact": "3f499f653358ccd70252349c9616d86024876143",
    "compact-dark": "36a23b95681e173eae42e442a7118afa3899a0eb"
  },
  "IT-2": {
    "primary": "b64bef617817d5124fa9be46323e4dc45e855eb1",
    "primary-dark": "48065a0157fdd261c360668b154845f051cae505",
    "compact": "870ef79cd9748106d09943d3a83943b9840115b3",
    "compact-dark": "0580b961087493014445df54f463889b6f178e41"
  },
  "ES-1": {
    "primary": "ad78f392b8d875564878e85194240d939d5b8143",
    "primary-dark": "802fa7253e88518c29a5e74838df8c4b03fd9b4e",
    "compact": "e732a78756ea1b221e67d6c2dc003e0410ce22c7",
    "compact-dark": "3cce333da0ccff33d0578fd1d8b7cfac4fb4d1a3"
  },
  "ES-2": {
    "primary": "620d8e2067765d5b9d0db201378fbc538817b673",
    "primary-dark": "2b1502684b0dc01ae3c9912fd04e055231a006c9",
    "compact": "234465e4ebdd25d86a7b683fe6c2ed0d5bc5eb07",
    "compact-dark": "a382935f12fc05076c40026b345be8a6cd15adf3"
  }
});
const identities=JSON.parse(readFileSync(new URL("../data/competition-identities.json",import.meta.url),"utf8"));
const newIdentities=new Map(identities.competitions.filter(d=>themedCompetitionIds.includes(d.id)).map(d=>[d.id,d]));
const fail=message=>{throw Error("Division assets invalid: "+message);};
export const divisionAssetPath=(division,variant)=>{
 const url=competitionLogoUrl(division?.id,variant);
 if(!url)fail("division ID or variant");
 return url.slice(1);
};
// Deliberately narrow XML/CSS grammar for the approved path-only artwork.
// Everything outside this grammar is rejected, including entities and references.
export function validateDivisionSvg(raw,division,{modern=false}={}){
 const source=Buffer.isBuffer(raw)?raw.toString("utf8"):raw;
 const svg=source.replace(/^<\?xml version=['"]1\.0['"] encoding=['"][Uu][Tt][Ff]-8['"]\?>\s*/,"").trim();
 if(!svg.startsWith('<svg ')||!svg.endsWith('</svg>')||/[&]|<!|<\?/.test(svg))fail("XML structure");
 const stack=[],allowed={svg:new Set(["xmlns","version","viewBox","width","height"]),style:new Set(),g:new Set(["transform","data-lettering","class"]),path:new Set(["class","d","fill-rule","transform"])};
 const colors=new Set([division.primaryHex,division.secondaryHex,division.ivoryHex].map(c=>c.toLowerCase()));
 let offset=0,rootAttributes,styleCount=0,pathCount=0;
 for(const match of svg.matchAll(/<([^<>]+)>/g)){
  const between=svg.slice(offset,match.index);
  if(stack.at(-1)==="style"){
   const css=between.replace(/tspan\s*\{\s*white-space:pre\s*\}/g,"").replace(/\.s[01]\s*\{\s*fill:\s*(#[0-9a-fA-F]{6})\s*\}/g,(_,color)=>{
    if(!colors.has(color.toLowerCase()))fail("noncanonical color");return "";
   });
   if(css.trim())fail("unsafe CSS");
  }else if(between.trim())fail("text content");
  const token=match[1];
  if(token.startsWith("/")){
   if(stack.pop()!==token.slice(1))fail("XML nesting");
  }else{
   const tag=token.match(/^([a-z]+)(?=\s|\/|$)/)?.[1];
   if(!allowed[tag]||(!stack.length&&rootAttributes)|| (stack.length&&tag==="svg")||stack.at(-1)==="style")fail("element");
   let rest=token.slice(tag.length).replace(/\/$/,""),attrs={};
   while(rest.trim()){
    const a=rest.match(/^\s+([\w-]+)="([^"<>]*)"/);
    if(!a||!allowed[tag].has(a[1])||Object.hasOwn(attrs,a[1]))fail("attribute");
    attrs[a[1]]=a[2];rest=rest.slice(a[0].length);
   }
   if(tag==="svg"){
    rootAttributes=attrs;
    const box=attrs.viewBox?.split(/\s+/).map(Number);
    if(attrs.xmlns!=="http://www.w3.org/2000/svg"||!box||box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0)fail("viewBox");
    for(const dim of ["width","height"])if(attrs[dim]!==undefined&&!/^\d+(?:\.\d+)?$/.test(attrs[dim]))fail("dimensions");
   }
   if(tag==="style")styleCount++;
   if(tag==="path"){
    pathCount++;
    if((attrs.class!==undefined&&!/^s[01]$/.test(attrs.class))||!attrs.d||!/^[MmZzLlHhVvCcSsQqTtAaEe\d\s.,+\-]+$/.test(attrs.d))fail("path");
    if(attrs["fill-rule"]!==undefined&&attrs["fill-rule"]!=="evenodd"&&!(modern&&attrs["fill-rule"]==="nonzero"))fail("fill rule");
   }
   if(attrs.transform!==undefined&&!(modern?/^(?:(?:translate|scale|matrix|rotate)\([-+\d. ,]+\)\s*)+$/:/^(?:(?:translate|scale|matrix)\([-\d. ,]+\)\s*)+$/).test(attrs.transform))fail("transform");
   if(!token.endsWith("/"))stack.push(tag);
  }
  offset=match.index+match[0].length;
 }
 if(stack.length||svg.slice(offset).trim()||styleCount!==1||!pathCount)fail("incomplete XML");
 return svg;
}
// Validate the full annotated asset against its exact reviewed blob, then
// strip informational metadata and semantic IDs for isolated inline rendering.
export function validateModernSvg(raw,id,variant,theme){
 const p=newIdentities.get(id),key=variant+(theme==="dark"?"-dark":"");
 if(!p||!Object.hasOwn(NEW_PINS[id]||{},key)||!["light","dark"].includes(theme))fail("new variant identity");
 const bytes=Buffer.isBuffer(raw)?raw:Buffer.from(raw,"utf8");
 const hash=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 if(hash!==NEW_PINS[id][key])fail("new SVG integrity "+id+"/"+key);
 const source=bytes.toString("utf8"),h=variant==="primary"?1480:1024;
 const header=source.match(/^<\?xml version="1\.0" encoding="UTF-8"\?>\n(<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1024 (?:1480|1024)" width="1024" height="(?:1480|1024)">\n)  <title>[^<>]+<\/title>\n  <desc>[^<>]+<\/desc>\n  <metadata>([\s\S]*?)<\/metadata>\n/);
 if(!header||!header[1].includes('viewBox="0 0 1024 '+h+'" width="1024" height="'+h+'"'))fail("new SVG header");
 let m;try{m=JSON.parse(header[2]);}catch{fail("new SVG metadata");}
 if(m.schemaVersion!==1||m.project!=="Football Conductor"||m.assetType!=="competition-logo"||m.assetRole!=="variant"||m.competitionId!==id||m.competitionName!==p.name||m.variant!==variant||m.theme!==theme||JSON.stringify(m.viewBox)!==JSON.stringify([0,0,1024,h])||m.palette?.light?.primary!==p.primaryLight||m.palette?.dark?.primary!==p.primaryDark||m.palette?.light?.secondary!=="#243039"||m.palette?.dark?.secondary!=="#F5F1E8"||!/^#[0-9A-F]{6}$/.test(p.primaryLight)||!/^#[0-9A-F]{6}$/.test(p.primaryDark)||m.typography?.outlined!==true)fail("new SVG metadata mismatch");
 const primary=theme==="light"?p.primaryLight:p.primaryDark,secondary=theme==="light"?"#243039":"#F5F1E8";
 let graph=source.slice(header[0].length);
 if((graph.match(/<g id="Symbol"/g)||[]).length!==1||(graph.match(/<g id="Wordmark"/g)||[]).length!==(variant==="primary"?1:0))fail("new SVG groups");
 graph=graph.replace(/(<g) id="(?:Symbol|Wordmark)(?:Primary|Secondary)?"/g,"$1");
 // Strip only the exact pinned FR-1 semantic IDs from the inline projection.
 if(id==="BR-2")graph=graph.replace(/(<g) id="(?:Symbol|Wordmark)-(?:Primary|Secondary)"/g,"$1");
 if(id==="FR-1")graph=graph.replace(/(<path) id="Symbol-(?:Primary|Secondary)"/g,"$1").replace(/(<g) id="Wordmark-(?:Primary|Secondary)"/g,"$1");
 // Strip only ENG-1 IDs from its exact blob-pinned projection.
 if(id==="ENG-1")graph=graph.replace(/(<path) id="(?:Blade|BladeAccent|Crossguard|GripLower|GripUpper|Pommel)"/g,"$1").replace(/(<g) id="(?:SWORD|LEAGUE)"/g,"$1");
 // Strip only ENG-2 Symbol path IDs from the exact blob-pinned projection.
 if(id==="ENG-2")graph=graph.replace(/(<path) id="Symbol(?:Primary|Secondary)"/g,"$1");
 // Strip only PT-2 semantic classes from its exact blob-pinned projection.
 if(id==="PT-2")graph=graph.replace(/ class="(?:Primary|Secondary)"/g,"");
 // The legacy restricted parser is reused only to validate a style-based
 // projection. Return explicit fills: two SVG styles in one shadow root
 // would otherwise allow the Dark .s0/.s1 rules to recolor Light.
 const checked=graph.replaceAll('fill="'+primary+'"','class="s0"').replaceAll('fill="'+secondary+'"','class="s1"');
 validateDivisionSvg(header[1]+'<style>.s0 { fill: '+primary+' } .s1 { fill: '+secondary+' }</style>\n'+checked,{primaryHex:primary,secondaryHex:secondary,ivoryHex:secondary},{modern:true});
 return (header[1]+graph).trim();
}
export function validateDivisionAssets(root=ROOT){
 const divisions=new Map(),paths=new Set();
 const blobHash=raw=>createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex");
 function readOrdinary(path){
  const dirs=path.split("/");dirs.pop();let directory="";
  for(const part of dirs){directory+=(directory?"/":"")+part;if(lstatSync(join(root,directory)).isSymbolicLink())fail("directory symlink");}
  const full=join(root,path);if(lstatSync(full).isSymbolicLink()||!lstatSync(full).isFile())fail("not ordinary file");return readFileSync(full);
 }
 for(const division of CANONICAL){
  const variants={},modern=newIdentities.has(division.id);
  for(const variant of ["primary","compact"]){
   const path=divisionAssetPath(division,variant);
   const raw=readOrdinary(path);
   if(modern){
    variants[variant]=validateModernSvg(raw,division.id,variant,"light");
    const dark=competitionLogoUrl(division.id,variant,"dark").slice(1);
    variants[variant+"-dark"]=validateModernSvg(readOrdinary(dark),division.id,variant,"dark");paths.add(dark);
   }else{
    variants[variant]=validateDivisionSvg(raw,division);
    if(blobHash(raw)!==ORIGINAL_PINS[division.id]?.[variant])fail("original SVG integrity "+division.id+"/"+variant);
   }
   paths.add(path);
  }
  divisions.set(division.id,variants);
 }
 for(const id of themedCompetitionIds.filter(id=>!divisions.has(id))){
  const variants={};
  for(const variant of ["primary","compact"])for(const theme of ["light","dark"]){
   const path=competitionLogoUrl(id,variant,theme).slice(1);
   variants[variant+(theme==="dark"?"-dark":"")]=validateModernSvg(readOrdinary(path),id,variant,theme);paths.add(path);
  }
  divisions.set(id,variants);
 }
 const actual=[];
 const walk=dir=>{for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){
  const path=dir+"/"+entry.name;
  if(entry.isSymbolicLink())fail("symlink");
  if(entry.isDirectory())walk(path);else actual.push(path);
 }};
 walk("assets/competitions");
 if(actual.length!==paths.size||actual.some(p=>!paths.has(p)))fail("unexpected division asset");
 return {divisions,paths};
}
// Sources are byte-identical. Declarative shadow roots isolate their original .s0/.s1 CSS.
export function renderDivisionLogo(id,variant,artwork,{large=false,name=null}={}){
 if(!["primary","compact"].includes(variant))fail("variant");
 const escape=s=>String(s).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
 const svg=artwork.get(id)?.[variant],dark=artwork.get(id)?.[variant+"-dark"];
 const a11y=name?'role="img" aria-label="'+escape(name)+'"':'aria-hidden="true"';
 return '<div class="app-competition-logo-placeholder'+(large?' app-competition-logo-placeholder-large':'')+(svg?' app-competition-logo-approved':'')+'" data-division-variant="'+variant+'" '+a11y+'>'+
  (svg?'<template shadowrootmode="open"><style>:host{position:relative}svg{position:absolute;inset:0;display:block;width:100%;height:100%;overflow:visible}'+(dark?'.fc-logo-light{display:var(--fc-logo-light-display,none)}.fc-logo-dark{display:var(--fc-logo-dark-display,block)}':'')+'</style>'+(dark?'<span class="fc-logo-light">'+svg+'</span><span class="fc-logo-dark">'+dark+'</span>':svg)+'</template><span>'+escape(id)+'</span>':escape(id))+'</div>';
}
