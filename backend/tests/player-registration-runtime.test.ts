import type {Database} from '../src/database.ts';
import {beforeAll,beforeEach,describe,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import worker from '../src/index.ts';
const binding=env as any,db=binding.DB as Database,origin='http://localhost:2000';
const base={...binding,PLAYER_MODE:'local',PLAYER_ORIGIN:origin,PLAYER_LOCAL_INBOX_ENABLED:'false'};
const password='registration-synthetic-password-2026';
const send=(path:string,body:unknown,config=base)=>worker.fetch(new Request(origin+path,{
 method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),config);
beforeAll(async()=>{await applyD1Migrations(db,binding.TEST_MIGRATIONS)});
beforeEach(async()=>{await db.batch([db.prepare('DELETE FROM player_one_time_tokens'),db.prepare('DELETE FROM player_sessions'),
 db.prepare('DELETE FROM player_admin_operator_links'),db.prepare('DELETE FROM account_permissions'),
 db.prepare('DELETE FROM player_accounts'),db.prepare('DELETE FROM player_auth_throttles')])});
describe('PLAYER-AUTH registration verification deferred final gate',()=>{
 it('does not enable Cloudflare email automatically in local mode even when a fake binding and opt-in are supplied',async()=>{
  let sends=0;
  const unsafe={...base,PLAYER_EMAIL_DELIVERY_ENABLED:'cloudflare',PLAYER_EMAIL_FROM:'noreply@example.invalid',
   EMAIL:{send:async()=>{sends++}}};
  const response=await send('/api/account/register',{
   email:'binding-local@example.invalid',password,username:'local_binding_user'
  },unsafe);
  expect(response.status).toBe(503);
  expect(sends).toBe(0);
  expect((await db.prepare('SELECT COUNT(*) AS n FROM player_accounts').first<{n:number}>())?.n).toBe(0);
 });
 it('fails closed before creating an account when email delivery is not configured',async()=>{
  const response=await send('/api/account/register',{email:'new@example.invalid',password,username:'new_player'});
  expect(response.status).toBe(503);
  expect((await db.prepare('SELECT COUNT(*) AS n FROM player_accounts').first<{n:number}>())!.n).toBe(0);
 });
 it('registers pending account, retains digest only, activates once, and permits login',async()=>{
  let secret='',address='';
  const configured={...base,PLAYER_VERIFICATION_DELIVERY:async(email:string,token:string)=>{address=email;secret=token}};
  const registered=await send('/api/account/register',{email:' NEW@example.invalid ',password,username:'New_Player',nationality:'IT',city:' Bologna '},configured);
  expect(registered.status).toBe(202);
  expect(await registered.json()).toEqual({accepted:true,verificationRequired:true});
  expect(address).toBe('new@example.invalid');
  const stored=await db.prepare('SELECT status,email_verified_at FROM player_accounts WHERE email_normalized=?').bind(address).first<{status:string;email_verified_at:number|null}>();
  const profile=await db.prepare('SELECT username,nationality,city FROM player_accounts WHERE email_normalized=?').bind(address).first();
  expect(profile).toEqual({username:'New_Player',nationality:'IT',city:'Bologna'});
  expect(stored?.status).toBe('pending');expect(stored?.email_verified_at).toBeNull();
  expect((await send('/api/account/login',{email:address,password})).status).toBe(401);
  const tokens=await db.prepare('SELECT token_digest FROM player_one_time_tokens').all<{token_digest:string}>();
  expect(tokens.results).toHaveLength(1);expect(tokens.results[0].token_digest).not.toBe(secret);
  expect((await send('/api/account/verify-email',{token:secret})).status).toBe(200);
  expect((await send('/api/account/verify-email',{token:secret})).status).toBe(400);
  expect((await send('/api/account/login',{email:address,password})).status).toBe(200);
 });
 it('does not enumerate existing accounts and does not let users grant permissions',async()=>{
  const configured={...base,PLAYER_VERIFICATION_DELIVERY:async()=>{}};
  const input={email:'duplicate@example.invalid',password,username:'duplicate_player'};
  expect((await send('/api/account/register',input,configured)).status).toBe(202);
  expect((await send('/api/account/register',{...input,username:'another_free_name'},configured)).status).toBe(202);
  const rejected=await send('/api/account/register',{...input,permissions:['admin.access']},configured);
  expect(rejected.status).toBe(422);
  expect((await db.prepare('SELECT COUNT(*) AS n FROM account_permissions').first<{n:number}>())!.n).toBe(0);
 });
 it('rejects expired and malformed tokens',async()=>{
  const configured={...base,PLAYER_VERIFICATION_DELIVERY:async()=>{}};
  await send('/api/account/register',{email:'expires@example.invalid',password,username:'expires_player'},configured);
  await db.prepare('UPDATE player_one_time_tokens SET expires_at=issued_at+1').run();
  expect((await send('/api/account/verify-email',{token:'0'.repeat(64)})).status).toBe(400);
 });
});

it('unique username conflicts are case insensitive and leave no orphan tokens',async()=>{
 const configured={...base,PLAYER_VERIFICATION_DELIVERY:async()=>{}};
 const results=await Promise.all([
  send('/api/account/register',{email:'one@example.invalid',password,username:'Unique_Player'},configured),
  send('/api/account/register',{email:'two@example.invalid',password,username:'unique_player'},configured)
 ]);
 expect(results.map(r=>r.status).sort()).toEqual([202,409]);
 expect((await db.prepare('SELECT COUNT(*) AS n FROM player_accounts').first<{n:number}>())!.n).toBe(1);
 expect((await db.prepare('SELECT COUNT(*) AS n FROM player_one_time_tokens').first<{n:number}>())!.n).toBe(1);
});
it('rejects missing username, malformed countries and excessive cities before delivery',async()=>{
 let deliveries=0;
 const configured={...base,PLAYER_VERIFICATION_DELIVERY:async()=>{deliveries++}};
 for(const extra of [{},{username:'ab'},{username:'valid',nationality:'ZZ'},{username:'valid',city:'x'.repeat(101)}]){
  expect((await send('/api/account/register',{email:'invalid@example.invalid',password,...extra},configured)).status).toBe(422);
 }
 expect(deliveries).toBe(0);
});
it('failed delivery releases username and removes the one-time token',async()=>{
 const failed={...base,PLAYER_VERIFICATION_DELIVERY:async()=>{throw Error('synthetic delivery failure')}};
 const input={email:'retry@example.invalid',password,username:'Retry_Player'};
 expect((await send('/api/account/register',input,failed)).status).toBe(503);
 expect((await db.prepare('SELECT COUNT(*) AS n FROM player_one_time_tokens').first<{n:number}>())!.n).toBe(0);
 expect((await send('/api/account/register',input,{...base,PLAYER_VERIFICATION_DELIVERY:async()=>{}})).status).toBe(202);
});
it('taken username responses cannot distinguish existing and unknown emails',async()=>{
 const configured={...base,PLAYER_VERIFICATION_DELIVERY:async()=>{}};
 expect((await send('/api/account/register',{email:'known@example.invalid',password,username:'Known_User'},configured)).status).toBe(202);
 const known=await send('/api/account/register',{email:'known@example.invalid',password,username:'known_user'},configured);
 const unknown=await send('/api/account/register',{email:'unknown@example.invalid',password,username:'known_user'},configured);
 expect(known.status).toBe(unknown.status);
 expect(await known.json()).toEqual(await unknown.json());
});

it('propagates the registration request language to simulated delivery',async()=>{
 let deliveredLanguage='';
 const config={...base,PLAYER_VERIFICATION_DELIVERY:async(_email:string,_token:string,locale?:string)=>{deliveredLanguage=locale??''}};
 const response=await worker.fetch(new Request(origin+'/api/account/register',{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json','Accept-Language':'it-IT,it;q=0.9'},
  body:JSON.stringify({email:'language@example.invalid',password,username:'language_user'})
 }),config);
 expect(response.status).toBe(202);
 expect(deliveredLanguage).toBe('it-IT,it;q=0.9');
});

it('completes simulated registration, one-time verification and authenticated login without outbound email',async()=>{
 let message:{to:string;token:string;locale?:string}|undefined;
 const config={...base,PLAYER_VERIFICATION_DELIVERY:async(to:string,token:string,locale?:string)=>{message={to,token,locale}}};
 const payload={email:'journey@example.invalid',password,username:'journey_player',nationality:'IT',city:'Rome'};
 const response=await worker.fetch(new Request(origin+'/api/account/register',{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json','Accept-Language':'it-IT'},
  body:JSON.stringify(payload)
 }),config);
 expect(response.status).toBe(202);
 expect(message?.to).toBe(payload.email);
 expect(message?.locale).toBe('it-IT');
 expect((await send('/api/account/login',{email:payload.email,password})).status).toBe(401);
 const token=message!.token;
 expect(token).toMatch(/^[0-9a-f]{64}$/);
 expect((await send('/api/account/verify-email',{token})).status).toBe(200);
 expect((await send('/api/account/verify-email',{token})).status).toBe(400);
 const signed=await send('/api/account/login',{email:payload.email,password});
 expect(signed.status).toBe(200);
 const sessionCookie=signed.headers.get('set-cookie')!.split(';')[0];
 const restored=await worker.fetch(new Request(origin+'/api/account/session',{headers:{Origin:origin,Cookie:sessionCookie}}),base);
 expect(restored.status).toBe(200);
 expect(await restored.json()).toMatchObject({
  authenticated:true,actor:{email:payload.email},
  profile:{username:payload.username,nationality:payload.nationality,city:payload.city}
 });
});

it('updates profile data and changes login email only after both addresses confirm',async()=>{
 const oldEmail='old@example.invalid',newEmail='new-address@example.invalid';
 const delivered=new Map<string,string>();
 const config={...base,PLAYER_VERIFICATION_DELIVERY:async(email:string,token:string)=>{delivered.set(email,token)}};
 const verify=(token:string)=>send('/api/account/verify-email',{token},config);
 expect((await send('/api/account/register',{email:oldEmail,password,username:'original_user'},config)).status).toBe(202);
 expect((await verify(delivered.get(oldEmail)!)).status).toBe(200);
 const signed=await send('/api/account/login',{email:oldEmail,password},config);
 const cookie=signed.headers.get('set-cookie')!.split(';')[0],{csrfToken}=await signed.json() as {csrfToken:string};
 const write=(path:string,payload:unknown,csrf=csrfToken)=>worker.fetch(new Request(origin+'/api/account/'+path,{
  method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(payload)
 }),config);
 await db.prepare('UPDATE player_accounts SET username=NULL WHERE email_normalized=?').bind(oldEmail).run();
 const legacyProfile={username:null,nationality:'IT',city:'Rome'};
 const legacyUpdate=await write('profile',{nationality:'IT',city:'Rome'});
 expect(legacyUpdate.status).toBe(200);
 expect(await legacyUpdate.json()).toEqual({profile:legacyProfile});
 const profile={username:'updated_user',nationality:'IT',city:'Rome'};
 expect((await write('profile',profile,'')).status).toBe(403);
 const updated=await write('profile',profile);
 expect(updated.status).toBe(200);
 expect(await updated.json()).toEqual({profile});
 expect((await write('profile',legacyProfile)).status).toBe(422);
 const [cityUpdate,countryUpdate]=await Promise.all([write('profile',{city:'Milan'}),write('profile',{nationality:'FR'})]);
 expect([cityUpdate.status,countryUpdate.status]).toEqual([200,200]);
 expect(await db.prepare('SELECT username,nationality,city FROM player_accounts WHERE email_normalized=?').bind(oldEmail).first())
  .toEqual({username:'updated_user',nationality:'FR',city:'Milan'});
 expect((await write('profile',{...profile,role:'admin'})).status).toBe(422);
 expect((await write('change-email',{email:newEmail,currentPassword:password+'x'})).status).toBe(403);
 delivered.clear();
 expect((await write('change-email',{email:newEmail,currentPassword:password})).status).toBe(202);
 expect([...delivered.keys()].sort()).toEqual([newEmail,oldEmail].sort());
 const first=await verify(delivered.get(newEmail)!);
 expect(first.status).toBe(200);
 expect(await first.json()).toEqual({verified:false,remainingConfirmation:true});
 expect((await verify(delivered.get(newEmail)!)).status).toBe(400);
 expect((await db.prepare('SELECT email_normalized FROM player_accounts').first())?.email_normalized).toBe(oldEmail);
 expect((await verify(delivered.get(oldEmail)!)).status).toBe(200);
 expect((await verify(delivered.get(oldEmail)!)).status).toBe(400);
 const restored=await worker.fetch(new Request(origin+'/api/account/session',{headers:{Origin:origin,Cookie:cookie}}),config);
 expect(restored.status).toBe(401);
 expect((await db.prepare('SELECT COUNT(*) AS n FROM player_sessions').first())?.n).toBe(0);
 expect((await send('/api/account/login',{email:oldEmail,password},config)).status).toBe(401);
 expect((await send('/api/account/login',{email:newEmail,password},config)).status).toBe(200);
});

// #858: actual authenticated API writes and registration.
it('permanently retires verified usernames and arbitrates concurrent claims',async()=>{
 const tokens=new Map<string,string>();
 const config={...base,PLAYER_VERIFICATION_DELIVERY:async(email:string,token:string)=>{tokens.set(email,token)}};
 async function account(email:string,username:string){
  expect((await send('/api/account/register',{email,password,username},config)).status).toBe(202);
  expect((await send('/api/account/verify-email',{token:tokens.get(email)},config)).status).toBe(200);
  const signed=await send('/api/account/login',{email,password},config);
  expect(signed.status).toBe(200);
  const cookie=signed.headers.get('set-cookie')!.split(';')[0],{csrfToken}=await signed.json() as {csrfToken:string};
  return (path:string,body:unknown)=>worker.fetch(new Request(origin+'/api/account/'+path,{
   method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':csrfToken},body:JSON.stringify(body)
  }),config);
 }
 const first=await account('retire-first@example.invalid','Original858');
 const second=await account('retire-second@example.invalid','Other858');
 const read=(username:string)=>worker.fetch(new Request(origin+'/api/profiles/'+username),config);
 const initial=await read('original858');
 expect(initial.status).toBe(200);expect(await initial.json()).toEqual({username:'Original858'});
 expect((await first('profile',{username:'ORIGINAL858'})).status).toBe(200);
 expect(await (await read('original858')).json()).toEqual({username:'ORIGINAL858'});
 expect((await first('profile',{username:'Renamed858'})).status).toBe(200);
 for(const old of ['Original858','ORIGINAL858','original858']){
  const missing=await read(old);expect(missing.status).toBe(404);expect(missing.headers.get('location')).toBeNull();
 }
 expect((await first('profile',{username:'Original858'})).status).toBe(409);
 expect((await second('profile',{username:'original858'})).status).toBe(409);
 expect((await send('/api/account/register',{email:'retire-new@example.invalid',password,username:'ORIGINAL858'},config)).status).toBe(409);
 const race=await Promise.all([first('profile',{username:'Race858'}),second('profile',{username:'race858'})]);
 expect(race.map(r=>r.status).sort()).toEqual([200,409]);
 const winner=race[0].status===200?first:second;
 expect((await winner('profile',{username:'Final858'})).status).toBe(200);
 expect((await read('race858')).status).toBe(404);
 expect(await (await read('final858')).json()).toEqual({username:'Final858'});
 const deletion=await winner('delete',{password,confirmation:'DELETE MY ACCOUNT'});
 const deletedBody=await deletion.json();
 expect(deletion.status,JSON.stringify(deletedBody)).toBe(200);
 expect(deletedBody).toEqual({deleted:true});
 expect(await db.prepare("SELECT username FROM retired_usernames WHERE username='Final858'").first()).toEqual({username:'final858'});
 expect((await read('Final858')).status).toBe(404);
 expect((await send('/api/account/register',{email:'retire-deleted@example.invalid',password,username:'final858'},config)).status).toBe(409);
});
