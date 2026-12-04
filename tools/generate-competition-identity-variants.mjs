// #955 — deterministic pilot preparation, NOT a runtime publication gate.
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root=new URL("../docs/divisions/rework/",import.meta.url);
const pins={
  "int-1": "b194782c6ae023a22be5f8a80f72171f9554b22e",
  "int-2": "da1fd17d04a09b6b8a955e45d2a5b695ad34056b",
  "IT-1": "9e036a3450a8621457e28f639c23e4b45a0311e4",
  "IT-2": "665281ea686b3a9d39e76ab1b9a4b64bf952f059"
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
const registry=JSON.parse(readFileSync(new URL("identity.json",root),"utf8"));
const check=process.argv[2]==="--check";
if(process.argv.length>(check?3:2))throw Error("Usage: node tools/generate-competition-identity-variants.mjs [--check]");
for(const [id,pin] of Object.entries(pins)){
 const p=registry.competitions.find(v=>v.id===id);
 if(!p||!p.masterAvailable||!/^#[0-9A-F]{6}$/.test(p.primaryLight)||!/^#[0-9A-F]{6}$/.test(p.primaryDark))throw Error("pilot registry");
 const bytes=readFileSync(new URL(id+"/master.svg",root));
 const hash=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 if(hash!==pin)throw Error("unreviewed master bytes: "+id);
 const v=variants(normalize(bytes.toString("utf8"),id,p.primaryLight),p.primaryLight,p.primaryDark);
 for(const [name,svg] of Object.entries(v)){
  const file=new URL(id+"/"+name+".svg",root);
  if(check){if(readFileSync(file,"utf8")!==svg)throw Error("variant drift "+id+"/"+name);}
  else writeFileSync(file,svg);
 }
}
console.log("4 pinned masters / 16 deterministic pilot variants "+(check?"verified":"generated"));
