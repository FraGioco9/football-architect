// Conservative normalization: keep geometry, viewBox, hierarchy and effective colors.
export function xmlEscape(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
export function attr(tag,key){return tag.match(new RegExp('\\s'+key+'\\s*=\\s*(["\\\'])(.*?)\\1','s'))?.[2]}
function setAttr(tag,key,value){return tag.replace(new RegExp('\\s'+key+'\\s*=\\s*(["\\\'])(.*?)\\1','s'),'').replace(/(\s*\/?>)$/,' '+key+'="'+xmlEscape(value)+'"$1')}
const rootRE=/<svg\b[^>]*>/s,titleRE=/<title\b[^>]*>[\s\S]*?<\/title>/,descRE=/<desc\b[^>]*>[\s\S]*?<\/desc>/,metaRE=/<metadata\b[^>]*>[\s\S]*?<\/metadata>/g;
const paintRE=/(\b(?:fill|stroke)\s*(?:=\s*["']|:\s*))(#[\da-f]{6}|#[\da-f]{3})(?=[\s"';}])/gi;
const upperHex=h=>h.length===4?('#'+h.slice(1).split('').map(x=>x+x).join('')).toUpperCase():h.toUpperCase();
export function paintColors(s){return [...new Set([...s.matchAll(paintRE)].map(m=>upperHex(m[2])))].sort()}
const groupsRE=/<\/?[\w:.-]+(?:\s[^<>]*?)?\/?>/g;
const ignored=new Set(['defs','clipPath','mask','pattern','symbol','marker','metadata']);
function groupRecords(s){const stack=[],out=[];for(const m of s.matchAll(groupsRE)){const tag=m[0],name=tag.match(/^<\/?([\w:.-]+)/)?.[1];if(tag.startsWith('</')){stack.pop();continue}if(name==='g'&&!stack.some(x=>ignored.has(x)))out.push({index:m.index,depth:stack.filter(x=>x==='g').length,layer:/\b(?:inkscape|ns1):groupmode="layer"/.test(tag)});if(!tag.endsWith('/>'))stack.push(name)}return out}
const specialLabels={
'ENG-6':{'01-shield':'Shield and borders','02-lower-stripes':'Lower gold stripes','03-viaduct':'Three-arch viaduct','04-architecture':'Central architecture','05-roses':'Heraldic roses','05-01-rose':'Left rose','05-02-rose':'Right rose','06-name-separators':'Name separators','06-01-separator':'Left separator','06-02-separator':'Right separator','07-lettering':'Outlined lettering','02-01-left':'Left stripe','02-02-center':'Central stripe','02-03-right':'Right stripe'},
'IT-4':{'path3-inverted':'Solid white inner field','layer-shield-frame':'Shield border','layer-vesuvius':'Mount Vesuvius','layer-name':'SS PARTENOPEA name band','layer-stripes':'Vertical stripes','layer-left-siren':'Left siren','layer-right-siren':'Right siren','layer-inner-shield':'Central escutcheon','layer-monogram':'SP monogram'},
'IT-1':{'01-SCUDO-ESTERNO':'Outer shield','04-DUOMO':'Milan Cathedral','03-BORDO-ORO-INFERIORE':'Lower gold border','Clip-Path: Clip-Path: 06-FONDO-ROSSO-INFERIORE':'Lower red field','Clip-Path: Clip-Path: Clip-Path: Clip-Path: 02-FASCIA-NOME':'Name band','05-LETTERING-AC-MENEGHINA':'AC MENEGHINA lettering','07-LETTERING-MILANO':'MILANO lettering','09-ALLORI-VETTORIALI':'Laurel branches','08-EMBLEMA-MILANO':'Milan emblem'},
'IT-2':{'01-scudo-esterno':'Outer shield','02-lettering-dal-PNG':'Outlined lettering','03-linea-curva-avorio':'Ivory curved line','04-corona-muraria-da-PNG':'Mural crown','05-lupa-capitolina-e-gemelli':'Capitoline wolf and twins','06-arcate-romane-da-PNG':'Roman arches','07-rami-alloro':'Laurel branches','08-strisce-avorio-inferiori':'Lower ivory stripes'},
'PT-5':{'shield-outline':'Outer shield','lower-shield':'Lower shield field','dragon-upper-field':'Dragon and upper field','quinas':'Portuguese quinas','upper-scrollwork':'Upper scrollwork','name-ribbon':'Name ribbon and lettering','bridge-structure':'Bridge deck and arches','bridge-arches':'Bridge arch details','bridge-lattice':'Bridge lattice','lower-ornaments':'Lower ornaments','lower-cross':'Lower heraldic cross'}
};
function idLabel(id){return (id||'Vector detail').replace(/^(?:Clip-Path:\s*)+/i,'').replace(/^(?:layer-|group-)?(?:L?\d+[-_.])+/i,'').replace(/^layer-/i,'').replace(/[-_]+/g,' ').replace(/\b\w/,x=>x.toUpperCase())}
function stripNumber(s){return s.replace(/^\s*\d+(?:\.\d+)*\s*[-—–·|]\s*/,'').trim()}
const countryNames={ENG:'England',FR:'France',DE:'Germany',IT:'Italy',ES:'Spain',NL:'Netherlands',PT:'Portugal',BR:'Brazil'};
export function normalizeCrest(source,club,motif){
 const key=club.countryId+'-'+club.clubId,root=source.match(rootRE)?.[0];if(!root||!attr(root,'viewBox'))throw Error(key+' missing root/viewBox');
 const paints=paintColors(source),official=[club.primaryColor,club.secondaryColor],extra=paints.filter(x=>!official.includes(x));
 if(official.some(x=>!paints.includes(x)))throw Error(key+' official paint missing '+paints.join(','));
 for(const old of [attr(root,'id'),attr(source.match(titleRE)?.[0].split('>')[0]||'','id'),attr(source.match(descRE)?.[0].split('>')[0]||'','id')].filter(Boolean)){
  if(source.includes('url(#'+old+')')||source.includes('href="#'+old+'"')||source.includes("href='#"+old+"'")||[...source.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/g)].some(m=>m[0].includes('#'+old+'{')||m[0].includes('#'+old+' ')))throw Error(key+' referenced metadata ID '+old);
 }
 let r=root;for(const [k,v] of Object.entries({version:'1.1',width:'1024',height:'1024',id:key.toLowerCase()+'-crest',role:'img','aria-labelledby':'crest-title crest-description',preserveAspectRatio:attr(root,'preserveAspectRatio')||'xMidYMid meet'}))r=setAttr(r,k,v);
 if(!attr(r,'xmlns:inkscape'))r=setAttr(r,'xmlns:inkscape','http://www.inkscape.org/namespaces/inkscape');
 const location=club.city==='Monaco'?'Monaco':countryNames[club.countryId];
 const description=key+' — '+club.fullName+', '+club.city+(club.city===location?'':', '+location)+'. '+motif+'. Official colors: '+official.join(' and ')+(extra.length?'; additional published paint '+extra.join(', '):'')+'. Football Conductor. Transparent 1024 × 1024 canvas; editable English-named vector layers.';
 let s=source.replace(titleRE,'').replace(descRE,'').replace(metaRE,'').replace(rootRE,r+'\n  <title id="crest-title">'+xmlEscape(club.primaryName)+'</title>\n  <desc id="crest-description">'+xmlEscape(description)+'</desc>');
 s=s.replace(paintRE,(_,prefix,h)=>prefix+upperHex(h));
 const records=groupRecords(s),hasLayers=records.some(g=>g.layer),top=records.filter(g=>g.depth===0);
 const chooseDepth=top.length===1&&records.some(g=>g.depth===1)?1:0;
 const selected=new Set(records.filter(g=>hasLayers?g.layer:g.depth===chooseDepth).map(g=>g.index));
 let count=0;
 s=s.replace(groupsRE,(tag,offset)=>{
  if(!tag.startsWith('<g ')&&!tag.startsWith('<g>'))return tag;
  const id=attr(tag,'id'),old=attr(tag,'inkscape:label')||attr(tag,'ns1:label'),translate=['ENG-6','IT-4','PT-5'].includes(key),isLayer=selected.has(offset);
  if(!isLayer&&!old)return tag;
  const translated=specialLabels[key]?.[id]||idLabel(id),label=translate?translated:old?stripNumber(old):translated;
  if(isLayer){count++;tag=tag.replace(/\s+ns1:(?:groupmode|label)="[^"]*"/g,'');tag=setAttr(tag,'inkscape:groupmode','layer');return setAttr(tag,'inkscape:label',String(count).padStart(2,'0')+' - '+label)}
  if(translate&&old){tag=tag.replace(/\s+ns1:label="[^"]*"/g,'');return setAttr(tag,'inkscape:label',translated)}
  return tag;
 });
 if(['ENG-6','IT-4','PT-5'].includes(key))s=s.replace(/<(?!g\b)[\w:.-]+\b[^>]*\b(?:inkscape|ns1):label="[^"]*"[^>]*>/g,tag=>{const id=attr(tag,'id');if(!id)return tag;return setAttr(tag.replace(/\s+ns1:label="[^"]*"/g,''),'inkscape:label',idLabel(id))});
 if(!count)throw Error(key+' no editable layer');
 const ids=[...s.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);if(ids.length!==new Set(ids).size)throw Error(key+' duplicate IDs');
 if(JSON.stringify(paintColors(s))!==JSON.stringify(paints))throw Error(key+' paint mutation');
 if(visualSignature(source)!==visualSignature(s))throw Error(key+' nonmetadata mutation');
 return {content:s,extra,layers:count,changed:s!==source};
}
export function visualSignature(s){
 return s.replace(titleRE,'').replace(descRE,'').replace(metaRE,'').replace(rootRE,tag=>{
  const preserve=attr(tag,'preserveAspectRatio')||'xMidYMid meet';
  return tag.replace(/\s+(?:version|width|height|id|role|aria-labelledby|preserveAspectRatio|xmlns:inkscape)\s*=\s*(["'])(.*?)\1/gs,'').replace(/>$/,' preserveAspectRatio="'+preserve+'">')
 }).replace(/\s+(?:inkscape|ns1):(?:label|groupmode)\s*=\s*(["'])(.*?)\1/gs,'').replace(paintRE,(_,p,h)=>p+upperHex(h)).replace(/>\s+</g,'><').trim();
}
