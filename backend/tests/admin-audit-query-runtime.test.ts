import {expect,it} from 'vitest';
import {parseAuditQuery} from '../src/admin-audit.ts';

it('accepts bounded canonical audit filters and a stable cursor',()=>{
 expect(parseAuditQuery(new URLSearchParams('category=world&from=1700000000&to=1800000000&outcome=completed')))
 .toMatchObject({category:'world',from:1700000000,to:1800000000,cursor:null});
 const q=new URLSearchParams({cursor:'1700000000|operation|test-id|51|0'});
 expect(parseAuditQuery(q).cursor).toEqual({time:1700000000,source:'operation',id:'test-id',count:51,finance:0});
});
it('rejects unknown, duplicate, malformed and unbounded audit filters',()=>{
 for(const q of ['limit=999','category=other','category=world&category=players','from=0','from=2&to=1',
 'outcome=failed','id=%3Cscript%3E','operation=a%20b','cursor=bad','cursor=1%7Cother%7Cid%7C1%7C0',
 'cursor=1%7Coperation%7Cid%7C1%7C2'])expect(()=>parseAuditQuery(new URLSearchParams(q))).toThrow();
});
