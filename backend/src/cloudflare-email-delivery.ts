import type {VerificationDelivery} from './player-registration.ts';

// Native Cloudflare Email Service adapter. No send_email binding or activation vars
// are shipped in wrangler.toml. Production retains its existing opt-in; Preview
// has a separate, restricted opt-in. Local and incomplete configurations fail closed.
type EmailBinding={send(message:{to:string;from:string;subject:string;text:string;html:string}):Promise<unknown>};
export interface CloudflareDeliveryEnv{
 PLAYER_MODE?:string;
 PLAYER_TRUSTED_SOURCE?:string;
 PLAYER_ORIGIN?:string;
 PLAYER_EMAIL_DELIVERY_ENABLED?:string;
 PLAYER_EMAIL_FROM?:string;
 PLAYER_EMAIL_PREVIEW_RECIPIENTS?:string;
 EMAIL?:EmailBinding;
}
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
type Locale='en'|'de'|'es'|'fr'|'it';
const messages:Record<Locale,Record<'verification'|'reset',{subject:string;lead:string;ignore:string}>>={
 en:{verification:{subject:'Verify your Football Conductor email',lead:'Confirm your email address',ignore:'If you did not request this, ignore this message.'},reset:{subject:'Reset your Football Conductor password',lead:'Use this link to reset your password',ignore:'If you did not request this, ignore this message.'}},
 de:{verification:{subject:'Bestätige deine Football Conductor-E-Mail-Adresse',lead:'Bestätige deine E-Mail-Adresse',ignore:'Falls du dies nicht angefordert hast, ignoriere diese Nachricht.'},reset:{subject:'Setze dein Football Conductor-Passwort zurück',lead:'Verwende diesen Link, um dein Passwort zurückzusetzen',ignore:'Falls du dies nicht angefordert hast, ignoriere diese Nachricht.'}},
 es:{verification:{subject:'Verifica tu correo de Football Conductor',lead:'Confirma tu dirección de correo electrónico',ignore:'Si no has solicitado esto, ignora este mensaje.'},reset:{subject:'Restablece tu contraseña de Football Conductor',lead:'Utiliza este enlace para restablecer tu contraseña',ignore:'Si no has solicitado esto, ignora este mensaje.'}},
 fr:{verification:{subject:'Vérifie ton adresse e-mail Football Conductor',lead:'Confirme ton adresse e-mail',ignore:'Si tu n’as pas fait cette demande, ignore ce message.'},reset:{subject:'Réinitialise ton mot de passe Football Conductor',lead:'Utilise ce lien pour réinitialiser ton mot de passe',ignore:'Si tu n’as pas fait cette demande, ignore ce message.'}},
 it:{verification:{subject:'Verifica la tua email Football Conductor',lead:'Conferma il tuo indirizzo email',ignore:'Se non hai richiesto questa operazione, ignora il messaggio.'},reset:{subject:'Reimposta la tua password Football Conductor',lead:'Usa questo link per reimpostare la password',ignore:'Se non hai richiesto questa operazione, ignora il messaggio.'}}
};
export function emailLocale(value?:string|null):Locale{
 // Explicit Account UI language has priority. For generic Accept-Language,
 // select the first supported locale with a nonzero q-value.
 for(const item of (value??'').slice(0,256).split(',').slice(0,12)){
  const [tag,...parameters]=item.trim().toLowerCase().split(';');
  const q=parameters.find(p=>p.trim().startsWith('q='));
  if(q){
   const weight=Number(q.trim().slice(2));
   if(!Number.isFinite(weight)||weight<=0||weight>1)continue;
  }
  const primary=tag.trim().split('-')[0];
  if(primary==='en'||primary==='de'||primary==='es'||primary==='fr'||primary==='it')return primary;
 }
 return 'en';
}
/** Shared message content only; this helper never authorizes or sends mail. */
export function buildAccountDeliveryMessage(kind:'verification'|'reset',origin:string,from:string,email:string,token:string,requestedLocale?:string){
 if(!/^[a-f0-9]{64}$/i.test(token))throw Error('invalid_delivery_token');
 const target=new URL(kind==='verification'?'/account/verify-email':'/account/recover',origin);
 target.searchParams.set('token',token);
 const locale=emailLocale(requestedLocale);
 if(locale!=='en')target.searchParams.set('lang',locale);
 const {subject,lead,ignore}=messages[locale][kind],url=target.toString();
 return {to:email,from,subject,text:lead+'\n'+url+'\n'+ignore,
  html:'<p>'+escapeHtml(lead)+'</p><p><a href="'+escapeHtml(url)+'">'+escapeHtml(lead)+'</a></p><p>'+escapeHtml(ignore)+'</p>'};
}
const previewOrigin='https://app.preview.footballconductor.com';
const previewFrom='notifications@footballconductor.com';
const safePreviewAddress=(value:string)=>value.length<=254&&value===value.trim().toLowerCase()&&/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(value);
export function cloudflareEmailDeliveries(env:CloudflareDeliveryEnv):{verification?:VerificationDelivery;reset?:VerificationDelivery}{
 const preview=env.PLAYER_MODE==='preview'&&env.PLAYER_EMAIL_DELIVERY_ENABLED==='cloudflare-preview';
 const production=env.PLAYER_MODE==='production'&&env.PLAYER_EMAIL_DELIVERY_ENABLED==='cloudflare';
 if((!preview&&!production)||!env.EMAIL||typeof env.EMAIL.send!=='function')return {};
 let origin:URL;
 try{
  origin=new URL(env.PLAYER_ORIGIN??'');
  if(origin.protocol!=='https:'||origin.origin!==env.PLAYER_ORIGIN||origin.hostname==='localhost'||origin.username||origin.password) return {};
 }catch{return {}}
 const from=env.PLAYER_EMAIL_FROM??'';
 if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from)||/[\r\n]/.test(from))return {};
 const binding=env.EMAIL;
 let allowlist:Set<string>|undefined;
 if(preview){
  if(env.PLAYER_TRUSTED_SOURCE!=='cloudflare'||env.PLAYER_ORIGIN!==previewOrigin||from!==previewFrom)return {};
  const recipients=(env.PLAYER_EMAIL_PREVIEW_RECIPIENTS??'').split(',');
  if(recipients.length>10||!recipients.every(safePreviewAddress)||new Set(recipients).size!==recipients.length)return {};
  allowlist=new Set(recipients);
 }
 const build=(kind:'verification'|'reset'):VerificationDelivery=>async(email,token,requestedLocale)=>{
  if(!allowlist){
   await binding.send(buildAccountDeliveryMessage(kind,origin.origin,from,email,token,requestedLocale));
   return;
  }
  try{
   if(!safePreviewAddress(email)||!allowlist.has(email))throw Error('email_delivery_unavailable');
   await binding.send(buildAccountDeliveryMessage(kind,origin.origin,from,email,token,requestedLocale));
  }catch{throw Error('email_delivery_unavailable')} // Never retry or expose provider details.
 };
 return {verification:build('verification'),reset:build('reset')};
}
