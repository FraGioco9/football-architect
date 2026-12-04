import {kitAllowedColors,renderKitSvg,KIT_SHIRT_PATTERNS,KIT_SHORTS_PATTERNS,KIT_SOCKS_PATTERNS,KIT_COLLARS,KIT_FONTS} from '../../assets/kit-renderer.mjs';
import {createEditorState,previewWarnings} from './state.mjs';
import {languages,translate} from './labels.mjs';
const $=id=>document.getElementById(id);
let lang='en',state,club,crestCatalog,openSection='shirt';
const t=k=>translate(lang,k);
const element=(tag,attrs={},text='')=>{const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);el.textContent=text;return el;};
function translatePage(){
 document.documentElement.lang=lang;document.querySelector('h1').textContent=t('title');
 for(const [id,key] of Object.entries({'notice':'notice','language-label':'language','theme':'theme','front-label':'front','back-label':'back','create-third':'create','remove-third':'remove','reset':'reset','discard':'discard','save':'save','empty':'absent'}))$(id).textContent=t(key);
 $('slots').setAttribute('aria-label',t('kits'));document.querySelector('.preview').setAttribute('aria-label',t('preview'));document.querySelector('.controls').setAttribute('aria-label',t('controls'));
 for(const b of $('slots').querySelectorAll('button'))b.textContent=t(b.dataset.slot);
}
function refresh(){
 const k=state.current(),slot=state.selected();
 for(const b of $('slots').querySelectorAll('button')){const active=b.dataset.slot===slot;b.setAttribute('aria-pressed',String(active));b.classList.toggle('is-active',active);}
 $('third-tools').hidden=slot!=='third';$('create-third').hidden=!!k;$('remove-third').hidden=!k;$('empty').hidden=!!k;
 for(const view of ['front','back'])$(view).innerHTML=k?renderKitSvg(k,{club,crestCatalog,view,instanceId:'editor',label:t(slot)+' — '+t(view),name:'PLAYER',number:10}):'';
 $('warnings').textContent=previewWarnings(state.snapshot(),slot).map(t).join(' ');
 $('actions').hidden=!state.dirty();$('status').textContent=t(state.dirty()?'dirty':'clean');
}
function buildFields(){
 const root=$('sections');root.replaceChildren();const kit=state.current();if(!kit)return;const palette=kitAllowedColors(club);
 const add=(parent,section,key,type,values)=>{
  const id='field-'+section+'-'+key,value=kit[section][key],row=element('div',{class:'field'});row.append(element('label',{for:id},t(key)));
  let input;
  if(type==='select'||type==='color'){input=element('select',{id,class:'language-trigger'});for(const v of values)input.append(element('option',{value:v},type==='color'?v:t(v)));input.value=String(value);}
  else if(type==='boolean'){input=element('input',{id,type:'checkbox'});input.checked=value;}
  else input=element('input',{id,type:'range',min:values[0],max:values[1],step:values[2],value});
  let swatch,output;
  if(type==='color'){swatch=element('span',{class:'swatch','aria-hidden':'true'});swatch.style.backgroundColor=value;const wrap=element('div',{class:'color-row'});wrap.append(swatch,input);row.append(wrap);}
  else if(type==='range'){output=element('output',{for:id},String(value));const wrap=element('div',{class:'range-row'});wrap.append(input,output);row.append(wrap);}else row.append(input);
  input.addEventListener(type==='range'?'input':'change',()=>{
   const v=type==='boolean'?input.checked:type==='range'?Number(input.value):input.value;state.change(section,key,v);
   if(swatch)swatch.style.backgroundColor=v;if(output)output.textContent=String(v);refresh();
   if(['pattern','hem','outline'].includes(key)){openSection=section;buildFields();$(id)?.focus();}
  });parent.append(row);
 };
 for(const section of ['shirt','shorts','socks','details']){
  const details=element('details');details.open=section===openSection;details.append(element('summary',{},t(section)));
  const fields=element('div',{class:'fields'});details.append(fields);
  details.addEventListener('toggle',()=>{if(!details.isConnected)return;if(details.open){openSection=section;for(const other of root.querySelectorAll('details'))if(other!==details)other.open=false;}else if(openSection===section)openSection='';});
  const select=(key,values)=>add(fields,section,key,'select',values),color=key=>add(fields,section,key,'color',palette),bool=key=>add(fields,section,key,'boolean'),range=(key,values=[15,85,5])=>add(fields,section,key,'range',values);
  if(section==='shirt'){select('pattern',KIT_SHIRT_PATTERNS);color('primary');if(kit.shirt.pattern!=='solid')color('secondary');if(['vertical','horizontal'].includes(kit.shirt.pattern))range('stripes',[3,11,2]);if(!['solid','halves','quarters'].includes(kit.shirt.pattern))range('width');color('sleeves');color('cuffs');select('collar',KIT_COLLARS);color('collarColor');bool('hem');if(kit.shirt.hem)color('hemColor');select('back',['solid','same']);}
  else if(section==='shorts'||section==='socks'){select('pattern',section==='shorts'?KIT_SHORTS_PATTERNS:KIT_SOCKS_PATTERNS);color('primary');if(kit[section].pattern!=='solid'){color('secondary');range('width');}if(section==='shorts'){bool('crest');bool('number');}}
  else{select('font',KIT_FONTS);color('color');bool('outline');if(kit.details.outline)color('outlineColor');}root.append(details);
 }
}
async function start(){
 const response=await fetch('/context.json',{cache:'no-store'});if(!response.ok)throw Error('Context unavailable');({club,crestCatalog}=await response.json());state=createEditorState(club);$('club').textContent=club.primaryName;
 $('language').addEventListener('change',()=>{if(languages.includes($('language').value)){lang=$('language').value;translatePage();buildFields();refresh();}});
 $('theme').addEventListener('click',()=>{const light=document.documentElement.dataset.theme!=='light';document.documentElement.dataset.theme=light?'light':'dark';$('theme').setAttribute('aria-pressed',String(light));});
 for(const b of $('slots').querySelectorAll('button')){b.disabled=false;b.addEventListener('click',()=>{state.select(b.dataset.slot);buildFields();refresh();});}
 for(const [id,method] of [['create-third','createThird'],['remove-third','removeThird'],['reset','reset'],['discard','discard']])$(id).addEventListener('click',()=>{state[method]();buildFields();refresh();});
 $('save').addEventListener('click',()=>{state.saveSession();refresh();$('status').textContent=t('saved');});
 window.addEventListener('beforeunload',event=>{if(state.dirty()){event.preventDefault();event.returnValue='';}});
 translatePage();buildFields();refresh();
}
start().catch(()=>{$('status').textContent=t('error');for(const b of $('slots').querySelectorAll('button'))b.disabled=true;});
