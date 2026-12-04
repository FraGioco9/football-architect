// #955 — deterministic canonical competition SVG generation (source provenance + runtime files).
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root=new URL("../docs/divisions/sources/",import.meta.url);
const pins={
  "BR-2": "545769d2f9a348cb31ad2417396dea715ba90d05",
  "BR-1": "1f615150fdb06ef0dae1c24fded0bcea93f77619",
  "PT-2": "049aa431ec3b641ebaf25c070cb603e8d6d7c403",
  "NL-2": "161cfa132d1e22166a77a26d92a5642c2a8a0985",
  "NL-1": "d4166241270613ee05467122bf84ab722516dc63",
  "PT-1": "2fcb9ce2d5a948de6a63b431c73edd002b7521f4",
  "DE-2": "f66d147c62e0131aeea4923d356f77e21fc17060",
  "DE-1": "a30f0752be17e04fd74ee231250e29ceb92a3dfd",
  "ENG-2": "f5d4a8b7dbda018296db7e59754d2d8255e9cae4",
  "ENG-1": "395d00ac26ee56af1ef4ea585a2c71f6f7382335",
  "int-1": "b194782c6ae023a22be5f8a80f72171f9554b22e",
  "int-2": "da1fd17d04a09b6b8a955e45d2a5b695ad34056b",
  "IT-1": "9e036a3450a8621457e28f639c23e4b45a0311e4",
  "IT-2": "665281ea686b3a9d39e76ab1b9a4b64bf952f059",
  "ES-1": "bec7ae97066f777a6e76fc359d313a2ab8b5df71",
  "ES-2": "8dde8f99e7c4d2c9276c67fae75b71e3b6f108d4",
  "FR-1": "b344909f9859287286fb7e65589fd73b811329b6",
  "FR-2": "70737f2972c86a5f8518608928ba23bf0ababdaf"
};
function normalize(raw,id,primary){
 let source=raw.trim().replace(/^<\?xml[^?]*\?>\s*/,"");
 if(id==="IT-1"){
  let count=0;
  source=source.replace(/<defs>[\s\S]*?<\/defs>\s*/,"").replace(/(<g[^>]*?) clip-path="url\(#clipSymbol\)"(>\s*<path d=")([^"]+)(")/g,(_,g,start,d,end)=>{
   const parts=d.match(/[Mm][^Mm]*/g);
   const expected=[24,9][count],skip=[16,5][count++];
   if(!parts||parts.length!==expected||!parts[skip].startsWith("M"))throw Error("IT-1 contour layout changed");
   return g+start+parts.slice(skip).join("").trim()+end;
  });
  if(count!==2)throw Error("IT-1 clip group count changed");
 }
 if(!source.startsWith("<svg ")||!source.endsWith("</svg>")||/[&]|<!|<\?/.test(source))throw Error("unsafe source XML");
 const stack=[],out=[];let offset=0,rootSeen=false,symbols=0,words=0,paths=0;
 const allowed={svg:new Set(["xmlns","viewBox","width","height"]),g:new Set(["id","class","fill","transform"]),path:new Set(["id","class","fill","d","transform","fill-rule"])};
 const transform=/^(?:(?:translate|scale|matrix|rotate)\([-+\d. ,]+\)\s*)+$/;
 for(const match of source.matchAll(/<([^<>]+)>/g)){
  if(source.slice(offset,match.index).trim())throw Error("text in master");
  const token=match[1];
  if(token.startsWith("/")){
   const tag=token.slice(1);
   if(stack.pop()?.tag!==tag)throw Error("bad nesting");
   out.push("</"+tag+">");
  }else{
   const tag=token.match(/^([a-z]+)(?=\s|\/|$)/)?.[1];
   if(!allowed[tag]||(!stack.length&&rootSeen)||(stack.length&&tag==="svg")||stack.at(-1)?.tag==="path")throw Error("unsafe tag");
   const self=token.endsWith("/");
   let rest=token.slice(tag.length).replace(/\/$/,""),attrs={};
   while(rest.trim()){
    const m=rest.match(/^\s+([\w-]+)="([^"<>]*)"/);
    if(!m||!allowed[tag].has(m[1])||Object.hasOwn(attrs,m[1]))throw Error("unsafe attribute "+rest.slice(0,40));
    attrs[m[1]]=m[2];rest=rest.slice(m[0].length);
   }
   if(attrs.transform&&!transform.test(attrs.transform))throw Error("unsafe transform");
   if(attrs.fill&&![primary,"#243039"].includes(attrs.fill))throw Error("unexpected color");
   if(attrs.class&&!/^(Primary|Secondary)$/.test(attrs.class))throw Error("unexpected class");
   if(tag==="svg"){
    if(self||attrs.xmlns!=="http://www.w3.org/2000/svg"||attrs.viewBox!=="0 0 1024 1480"||(attrs.width&&attrs.width!=="1024")||(attrs.height&&attrs.height!=="1480"))throw Error("master canvas");
    rootSeen=true;out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1480" width="1024" height="1480">');
   }else{
    const top=stack.length===1;
    if(top){if(tag!=="g"||self||!["Symbol","Wordmark"].includes(attrs.id))throw Error("top-level groups"); if(attrs.id==="Symbol"){if(words||symbols++)throw Error("symbol order");}else{if(symbols!==1||words++)throw Error("wordmark order");}}
    const fill=attrs.fill??stack.at(-1)?.fill;
    let keep=[];
    if(top)keep.push('id="'+attrs.id+'"');
    if(attrs.transform)keep.push('transform="'+attrs.transform+'"');
    if(tag==="path"){
     paths++;
     if(!attrs.d||!/^[MmZzLlHhVvCcSsQqTtAaEe\d\s.,+\-]+$/.test(attrs.d)||!fill)throw Error("invalid path");
     if(attrs["fill-rule"]&&attrs["fill-rule"]!=="evenodd"&&attrs["fill-rule"]!=="nonzero")throw Error("fill rule");
     keep.push('fill="'+fill+'"','d="'+attrs.d+'"');
     if(attrs["fill-rule"])keep.push('fill-rule="'+attrs["fill-rule"]+'"');
    }
    out.push("<"+tag+(keep.length?" "+keep.join(" "):"")+(self?"/>":">"));
   }
   if(!self)stack.push({tag,fill:attrs.fill??stack.at(-1)?.fill});
  }
  offset=match.index+match[0].length;
 }
 if(stack.length||source.slice(offset).trim()||symbols!==1||words!==1||!paths)throw Error("incomplete master");
 return out.join("\n")+"\n";
}
function variants(master,primary,dark){
 const word=master.indexOf('<g id="Wordmark"');
 if(word<0)throw Error("missing wordmark");
 const compact=master.slice(0,word).trimEnd().replace('viewBox="0 0 1024 1480"','viewBox="0 0 1024 1024"').replace('height="1480"','height="1024"')+"\n</svg>\n";
 const recolor=s=>s.replaceAll('fill="'+primary+'"','fill="'+dark+'"').replaceAll('fill="#243039"','fill="#F5F1E8"');
 return {"primary-light":master,"primary-dark":recolor(master),"compact-light":compact,"compact-dark":recolor(compact)};
}
function annotate(svg,p,sha,role,variant,theme){
 const height=variant==="primary"?1480:1024;
 if(!svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 ${height}" width="1024" height="${height}">\n`)||!svg.endsWith("</svg>\n"))throw Error("unexpected canonical geometry");
 const xml=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
 const title=p.name+" — "+(variant==="primary"?"Primary":"Compact")+" "+(theme==="light"?"Light":"Dark");
 const desc=role==="master"?"Football Conductor competition logo master. Symbol and outlined wordmark.":variant==="primary"?"Football Conductor competition logo variant. Symbol and outlined wordmark.":"Football Conductor competition logo variant. Symbol only.";
 const data={
 schemaVersion:1,project:"Football Conductor",competitionId:p.id,competitionName:p.name,assetType:"competition-logo",assetRole:role,variant,theme,viewBox:[0,0,1024,height],
 palette:{light:{primary:p.primaryLight,secondary:"#243039"},dark:{primary:p.primaryDark,secondary:"#F5F1E8"}},
 typography:{family:"Cinzel",primaryWeight:900,secondaryWeight:["DE-1","DE-2","NL-1","NL-2"].includes(p.id)?null:800,outlined:true,provenanceStatus:"not-verified",fontVersion:null,fontSource:null,fontLicense:null,fontSha256:null},
 provenance:{sourceType:"user-supplied-svg",sourceSha256:sha,artworkAuthor:null,artworkLicense:null}};
 const json=JSON.stringify(data,null,2)
  .replace(/"viewBox": \[\s*0,\s*0,\s*1024,\s*(1480|1024)\s*\]/,(_,h)=>`"viewBox": [0, 0, 1024, ${h}]`)
  .replace(/"(light|dark)": \{\s*"primary": "(#[0-9A-F]{6})",\s*"secondary": "(#[0-9A-F]{6})"\s*\}/g,(_,t,c,s)=>`"${t}": {"primary": "${c}", "secondary": "${s}"}`);
 const meta=xml(json).split("\n").map((line,i)=>i===0?line:"  "+line).join("\n");
 const lines=svg.trimEnd().split("\n");let depth=1;
 const graph=lines.slice(1,-1).map(line=>{
  if(line.startsWith("</"))depth--;
  if(depth<1)throw Error("graph nesting");
  const result="  ".repeat(depth)+line;
  if(line.startsWith("<g")&&!line.endsWith("/>"))depth++;
  return result;
 }).join("\n");
 if(depth!==1)throw Error("graph nesting");
 return '<?xml version="1.0" encoding="UTF-8"?>\n'+lines[0]+'\n  <title>'+xml(title)+'</title>\n  <desc>'+xml(desc)+'</desc>\n  <metadata>'+meta+'</metadata>\n'+graph+'\n</svg>\n';
}
function approvedVariants(raw,p) {
 const outputs={master:raw};
 for(const variant of ["primary","compact"])for(const theme of ["light","dark"]){
  const height=variant==="primary"?1480:1024;
  let svg=raw.replace(' — Primary Light</title>',` — ${variant==="primary"?"Primary":"Compact"} ${theme==="light"?"Light":"Dark"}</title>`)
   .replace("logo master. Symbol and outlined wordmark.",variant==="primary"?"logo variant. Symbol and outlined wordmark.":"logo variant. Symbol only.")
   .replace('"assetRole": "master"','"assetRole": "variant"')
   .replace('"variant": "primary"',`"variant": "${variant}"`)
   .replace('"theme": "light"',`"theme": "${theme}"`)
   .replace('viewBox="0 0 1024 1480" width="1024" height="1480"',`viewBox="0 0 1024 ${height}" width="1024" height="${height}"`)
   .replace(/("viewBox": \[\s*0,\s*0,\s*1024,\s*)1480(\s*\])/,(_,a,b)=>a+height+b);
  if(variant==="compact"&&p.id==="NL-2"){
   const start=svg.indexOf('  <g id="Wordmark" transform="matrix(0.119252818065 0 0 -0.119252818065 60.4224154581 1286.33475041)">');
   if(start<0||!svg.endsWith("</g>\n</svg>\n"))throw Error("NL-2 wordmark geometry drift");
   svg=svg.slice(0,start)+"</svg>\n";
  }else if(variant==="compact"&&p.id==="NL-1"){
   const start=svg.indexOf('  <g id="Wordmark" transform="matrix(0.128219805380653 0 0 -0.128219805380653 59.5123068116771 1277.40708747463)">');
   if(start<0||!svg.endsWith("</g>\n</svg>\n"))throw Error("NL-1 wordmark geometry drift");
   svg=svg.slice(0,start)+"</svg>\n";
  }else if(variant==="compact"&&p.id==="DE-2"){
   const start=svg.indexOf('  <g id="Wordmark" transform="translate(69.0361106733 1288.06596839) scale(0.125902766832 -0.125902766832)">');
   if(start<0||!svg.endsWith("</g>\n</svg>\n"))throw Error("DE-2 wordmark geometry drift");
   svg=svg.slice(0,start)+"</svg>\n";
  }else if(variant==="compact")svg=svg.replace(/  <g id="Wordmark"(?: fill="#444D59")?>[\s\S]*<\/g>\n(?=<\/svg>\n$)/,"");
  if(theme==="dark")svg=svg.replaceAll('fill="'+p.primaryLight+'"','fill="'+p.primaryDark+'"').replaceAll('fill="#243039"','fill="#F5F1E8"');
  outputs[variant+"-"+theme]=svg;
 }
 return outputs;
}
const registry=JSON.parse(readFileSync(new URL("../data/competition-identities.json",import.meta.url),"utf8"));
function outputFile(id,name){
 return name==="master"?new URL(id+"/master.svg",root):new URL("../assets/competitions/"+id+"/"+name.replace("-light","")+".svg",import.meta.url);
}
const check=process.argv[2]==="--check";
if(process.argv.length>(check?3:2))throw Error("Usage: node tools/generate-competition-identity-variants.mjs [--check]");
for(const [id,pin] of Object.entries(pins)){
 const p=registry.competitions.find(v=>v.id===id);
 if(!p||!p.masterAvailable||!/^#[0-9A-F]{6}$/.test(p.primaryLight)||!/^#[0-9A-F]{6}$/.test(p.primaryDark))throw Error("pilot registry");
 const bytes=readFileSync(new URL(id+"/source.svg",root));
 const hash=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 if(hash!==pin)throw Error("unreviewed master bytes: "+id);
 const sha=createHash("sha256").update(bytes).digest("hex");
 const raw=bytes.toString("utf8");
 if(id==="BR-2"||id==="BR-1"||id==="PT-2"||id==="NL-2"||id==="NL-1"||id==="PT-1"||id==="DE-2"||id==="DE-1"||id==="ENG-2"||id==="ENG-1"||id==="ES-1"||id==="ES-2"||id==="FR-1"||id==="FR-2"){
  // Previously verified artwork provenance recorded in the approved master.
  // The original input and reconstruction report are available in Git history,
  // not in the canonical source directory. Verify the pinned master bytes and
  // recorded metadata; do not claim a fresh hash of the removed input.
  const originalSha=id==="BR-2"?"1add6c73118c07e6e4f2640e7a8ce8c214fe93855ab85e797618d8d7ffcbc5bd":id==="BR-1"?"44fdcfafc7d36c9c2a39e39044ce8cc25a2754e08c7913c065c3ae8c7608effd":id==="PT-2"?"6f670235f68d3019f08fc39550993c36ce85d6b966d4a4329dcaa4db83cd8f1e":id==="NL-2"?"cff5caca7e91accabdf7065f956bb0448364b3ce109e8b8789b0ae7d0e3aec07":id==="NL-1"?"a7db64d41109fb8e47d78dfc7b3c20b60f636059fe7bdf74c5d1606a4f3b36a1":id==="PT-1"?"498724e41489ad3b0a7a584a5e91cce3e8802d1a633496951e016554de1ca373":id==="DE-2"?"cc774aa8c354f4c3c5927e4199abfa44eecfda48636f4d2fd58439481194703d":id==="DE-1"?"8e157510dafcfdfbb6ffc8c60c8e5bbeea1185c1b8e00f9d20177c95106357b3":id==="ENG-2"?"b0b2de9cb9d1f47f13f99396d9bea780c26a2add376b0a9c99b54892766d107f":id==="ENG-1"?"ac9a2c68ca47307095a0bd84984cd08a4cf66c8a783f967d5f7eedb20ba9ef81":id==="FR-2"?"5ad1735bc6ce0a4465832676d5574add9d83ab36ec9e7648c65572f9ec4903df":id==="FR-1"?"34d7eb19edb84768c5baa5b113c0a02accd1a5e21dcd44601a7b14567c9780ea":id==="ES-1"?"5d826a800b7c0b5d18fe80beea97ea359e5176daee50e6a2ec2db9a81750246a":"0c3fb693ca9538695303312c7028335b6c7f6a71e65a77ce392636b2e5cf87b2";
  const approvedFontSha="3192c4e40421bf2824f40f5b0eba1047eacfa7b08d6e8ba6941b803e701a29bf";
  if(sha!==(id==="BR-2"?"af22a3c5dc74d9edcbfd36233c7733371f7addee394b5d73a760b027db6de3a2":id==="BR-1"?"268f1f578713737bf72951756c93830cc59bce86edf0f311688897583c3390f9":id==="PT-2"?"5f2c2cc58e575adee74ca713ce39cc5d9d9eb2d40936177e464e4982badb7e68":id==="NL-2"?"fee6b53ca095af19157c0d549310fed21591a295fff7944e346a3ce85cf24240":id==="NL-1"?"6fd8db5e990cd64aab57558ca80f8577784fe151d8a62d87d74db78bd4868ff4":id==="PT-1"?"fe96a7cc85f497ffb3b5bc28fd64f7228a3fdd058fdfdc2ee8fda382591a1994":id==="DE-2"?"c64a9ef33751cb27bbee83cdaa543f3553191f8bf90e6622adfc39deffa517c4":id==="DE-1"?"315a3e01022943269e416db226547d83292d5937cde8c4a5f3a9d058808d5e5e":id==="ENG-2"?"c5609618c903e90be246160f58ce87e15ba2a5dc134e44886bc99b33b2190dc7":id==="ENG-1"?"515d0c6185ba047e192c83f1ba9212e71e904bb2870dbfe8c58e0dc2d2c7a614":id==="FR-2"?"5a36d1f24917c8eac62dfebfcfdc83bfed816cecb45986d0d7d2ad4b986c03b1":id==="FR-1"?"292fbea615209a0f5a834bff1087464ceb9c579bb08342d47589508dbf18653e":id==="ES-1"?"26f2641eb128c83da17484cfe7576cbd3c08e9b64186e4404f8482c74ef3b753":"ee683f85365b95b5197eb17040d940afbb2477d3c184e053c7b52c343b2daac8"))throw Error("approved master SHA-256 drift");
  const header=raw.match(/^<\?xml version="1\.0" encoding="UTF-8"\?>\n(<svg [^<>]+>\n)  <title>[^<>]+<\/title>\n  <desc>[^<>]+<\/desc>\n  <metadata>([\s\S]*?)<\/metadata>\n/);
  if(!header)throw Error("approved master metadata missing");
  const meta=JSON.parse(header[2]);
  if(meta.competitionId!==id||meta.competitionName!==p.name||meta.palette.light.primary!==p.primaryLight||meta.palette.dark.primary!==p.primaryDark||meta.typography.provenanceStatus!=="verified"||meta.provenance.sourceSha256!==originalSha||meta.typography.fontSha256!==approvedFontSha)throw Error("approved master metadata drift");
  normalize(header[1]+raw.slice(header[0].length),id,p.primaryLight);
  for(const [name,svg] of Object.entries(approvedVariants(raw,p))){
   const file=outputFile(id,name);
   if(check){if(readFileSync(file,"utf8")!==svg)throw Error("variant drift "+id+"/"+name);}
   else writeFileSync(file,svg);
  }
  continue;
 }
 const geometry=normalize(raw,id,p.primaryLight);
 const v=variants(geometry,p.primaryLight,p.primaryDark);
 const outputs={master:annotate(geometry,p,sha,"master","primary","light")};
 for(const [name,svg] of Object.entries(v)){
  const [variant,theme]=name.split("-");
  outputs[name]=annotate(svg,p,sha,"variant",variant,theme);
 }
 for(const [name,svg] of Object.entries(outputs)){
  const file=outputFile(id,name);
  if(check){if(readFileSync(file,"utf8")!==svg)throw Error("variant drift "+id+"/"+name);}
  else writeFileSync(file,svg);
 }
}
console.log(`${Object.keys(pins).length} pinned sources / ${Object.keys(pins).length} canonical masters / ${Object.keys(pins).length*4} canonical runtime variants `+(check?"verified":"generated"));
