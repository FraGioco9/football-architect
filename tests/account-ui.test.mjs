import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {accountTarget,resolveLanguage}=require('../assets/account-ui.js');
test('account entry uses app host and carries only supported language and one-time tokens without a visible return destination',()=>{
 assert.equal(accountTarget('http://localhost:2000/account/login/?next=%2Fsettings%2F','it'),'http://app.localhost:2000/account/login?lang=it');
 assert.equal(accountTarget('https://www.example.com/account/register/?origin=https://evil.invalid','de'),'https://app.example.com/account/register?lang=de');
 assert.equal(accountTarget('https://app.example.com/account/login/?next=//evil.invalid','fr'),'https://app.example.com/account/login?lang=fr');
 assert.throws(()=>accountTarget('https://example.com/api/admin','it'));
 assert.equal(new URL(accountTarget('https://example.com/account/recover/?token='+'a'.repeat(64),'es')).searchParams.get('token'),'a'.repeat(64));
 assert.equal(new URL(accountTarget('http://app.localhost:2000/account/','xx')).searchParams.get('lang'),null);
});
test('language selection prioritizes explicit trusted handoff then saved language with English fallback',()=>{
 assert.equal(resolveLanguage('it','de'),'it');
 assert.equal(resolveLanguage('zz','de'),'de');
 assert.equal(resolveLanguage(null,'fr'),'fr');
 assert.equal(resolveLanguage(null,null),'en');
});

test('public pages and templates emit internal links without trailing slashes',async()=>{
 const {readdir,readFile}=await import('node:fs/promises');
 async function check(directory){
  for(const entry of await readdir(directory,{withFileTypes:true})){
   const file=new URL(entry.name+(entry.isDirectory()?'/':''),directory);
   if(entry.isDirectory()){await check(file);continue;}
   if(!entry.name.endsWith('.html'))continue;
   const html=await readFile(file,'utf8');
   for(const [,href] of html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/g)){
    if(!href.startsWith('/')||href.startsWith('//'))continue;
    const path=new URL(href,'https://fa.invalid').pathname;
    assert.ok(path==='/'||!path.endsWith('/'),file.pathname+': '+href);
   }
  }
 }
 for(const name of ['account','calendar','dashboard','settings','clubs','competitions','guide','templates'])await check(new URL('../'+name+'/',import.meta.url));
});

test('authentication pages have no back button or embedded language selector',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const route of ['login','register','recover','verify-email']){
  for(const file of ['../account/'+route+'/index.html','../templates/account-auth-'+route+'.html']){
   const html=await readFile(new URL(file,import.meta.url),'utf8');
   assert.doesNotMatch(html,/account-go-back|account-language|@@ACCOUNT_AUTH_LANGUAGE@@/,file);
  }
 }
 const shared=await readFile(new URL('../assets/account-ui.js',import.meta.url),'utf8');
 assert.doesNotMatch(shared,/account-go-back|configureBack|account-language-trigger/);
 const theme=await readFile(new URL('../assets/theme.js',import.meta.url),'utf8');
 assert.match(theme,/peek\(\)/);
});

test('registration and recovery send the selected interface locale, not the browser default, to the mock delivery API',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const file of ['account-onboarding.js','account-recovery.js']){
  const source=await readFile(new URL('../assets/'+file,import.meta.url),'utf8');
  assert.match(source,/'Accept-Language':ui\.language/,file);
 }
});

test('all authentication pages render the shared app shell without an embedded language control',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const route of ['login','register','recover','verify-email']){
  const html=await readFile(new URL('../account/'+route+'/index.html',import.meta.url),'utf8');
  assert.match(html,/<aside class="fa-shell-sidebar"/);
  assert.match(html,/<header class="fa-shell-topbar">/);
  assert.match(html,/<main class="app-main" id="main-content"/);
  assert.match(html,/<h1 class="app-page-title"/);
  assert.match(html,/<section class="app-panel app-authentication-card" inert/);
  assert.equal((html.match(/id="account-language-trigger"/g)||[]).length,0);
  assert.match(html,/<meta name="referrer" content="no-referrer">/);
  assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
 }
});

test('#915 S0-39 auth availability feedback describes a temporary failure in every locale',async()=>{
 const {readFile}=await import('node:fs/promises');
 const cases=[
  {
    "file": "account-onboarding.js",
    "expected": [
      "Account registration is currently unavailable. Please try again later.",
      "La registrazione non è al momento disponibile. Riprova più tardi.",
      "Die Registrierung ist derzeit nicht verfügbar. Bitte später erneut versuchen.",
      "El registro no está disponible en este momento. Inténtalo más tarde.",
      "L’inscription est actuellement indisponible. Veuillez réessayer plus tard."
    ],
    "obsolete": [
      "Account registration is not available yet.",
      "La registrazione non è ancora disponibile.",
      "Die Registrierung ist noch nicht verfügbar.",
      "El registro todavía no está disponible.",
      "L’inscription n’est pas encore disponible."
    ]
  },
  {
    "file": "account-recovery.js",
    "expected": [
      "Password recovery is currently unavailable. Please try again later.",
      "Il recupero della password non è al momento disponibile. Riprova più tardi.",
      "Die Passwortwiederherstellung ist derzeit nicht verfügbar. Bitte später erneut versuchen.",
      "La recuperación de contraseña no está disponible en este momento. Inténtalo más tarde.",
      "La récupération du mot de passe est actuellement indisponible. Veuillez réessayer plus tard."
    ],
    "obsolete": [
      "This service is not yet available.",
      "Il servizio non è ancora disponibile.",
      "Der Dienst ist noch nicht verfügbar.",
      "El servicio todavía no está disponible.",
      "Le service n’est pas encore disponible."
    ]
  }
];
 for(const {file,expected,obsolete} of cases){
  const source=await readFile(new URL('../assets/'+file,import.meta.url),'utf8');
  for(const copy of expected)assert.ok(source.includes(copy),file+': '+copy);
  for(const copy of obsolete)assert.ok(!source.includes(copy),file+': obsolete copy');
 }
});
