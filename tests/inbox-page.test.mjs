import test from 'node:test';
import assert from 'node:assert/strict';
import {messageText,messageHref,selectedMessage} from '../assets/inbox-page.mjs';
const id='00000000-0000-4000-8000-000000000001';
const row={id,sender:{kind:'system'},kind:'information',category:'club_license',templateKey:'license.assigned',payload:{clubKey:'IT-1'},readAt:null};
test('real license templates have complete five-language copy and reject unsupported data',()=>{
 for(const lang of ['en','de','es','fr','it']){
  for(const templateKey of ['license.assigned','license.revoked']){
   const content=messageText({...row,templateKey},lang);
   assert.ok(content.body.includes('IT-1'));
   assert.ok(content.subject&&content.sender&&content.category&&content.state);
   assert.ok(!content.body.includes('{club}'));
  }
 }
 assert.throws(()=>messageText({...row,templateKey:'offer.fake'},'en'));
 assert.throws(()=>messageText({...row,sender:{kind:'user'}},'en'));
});
test('message URL preserves language and does not accept arbitrary identifiers',()=>{
 const url=new URL('https://app.example/inbox?lang=it');
 assert.equal(messageHref(url,id),'/inbox?lang=it&message='+id);
 const detail=new URL('https://app.example'+messageHref(url,id));
 assert.equal(selectedMessage(detail),id);
 assert.equal(messageHref(detail,null),'/inbox?lang=it');
 assert.equal(selectedMessage(new URL('https://app.example/inbox?message=invalid')),null);
});
