import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseAdminMatchFilter,encodeAdminMatchCursor,adminMatchCandidateQuery,ADMIN_MATCH_PAGE_SIZE,readAdminMatchCandidates} from '../src/admin-matches-inventory.ts';
import type {WorldV1} from '../src/types.ts';
import type {Database} from '../src/database.ts';
const world:WorldV1={schemaVersion:1,generation:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',revision:90,seasonNumber:3,day:28,phase:'active'};
const parse=(query:string,w=world)=>parseAdminMatchFilter(new URLSearchParams(query),w);
test('defaults to actual season, accepts historical seasons and validates exact parameters',()=>{
 assert.deepEqual(parse(''),{season:3,competition:'all',status:'all',after:null});
 assert.deepEqual(parse('season=2&competition=int-1&status=completed'),{season:2,competition:'int-1',status:'completed',after:null});
 for(const q of ['season=4','season=0','season=01','season=-1','season=1&season=2','competition=IT-3','status=failed','debug=1','cursor=','season=9007199254740992'])assert.throws(()=>parse(q));
});
test('binds cursor to world revision, generation and all filters',()=>{
 const f=parse('season=2&competition=IT-1&status=scheduled');
 const cursor=encodeAdminMatchCursor(world,f,{day:29,id:321});
 const q='season=2&competition=IT-1&status=scheduled&cursor='+cursor;
 assert.deepEqual(parse(q).after,{day:29,id:321});
 assert.throws(()=>parse(q,{...world,revision:91}),{status:409});
 assert.throws(()=>parse(q,{...world,generation:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}),{status:409});
 assert.throws(()=>parse(q.replace('IT-1','IT-2')));
 assert.throws(()=>parse(q.replace('.29.321','.57.321')));
});
test('builds a bounded, parameterized read with status filtering before keyset pagination',()=>{
 const f=parse('season=2&competition=IT-1&status=completed');
 const q=adminMatchCandidateQuery(world,{...f,after:{day:29,id:321}});
 assert.deepEqual(q.args,[world.generation,2,'IT-1',world.generation,2,'IT-1',56,'completed',29,29,321,ADMIN_MATCH_PAGE_SIZE+1]);
 assert.ok(q.sql.includes('ORDER BY day DESC,id DESC LIMIT ?'));
 assert.ok(q.sql.includes('candidate_status=?'));
 assert.ok(!q.sql.includes('receipt_json'));
 assert.ok(!q.sql.includes('outcome_json'));
 assert.doesNotMatch(q.sql,/\b(?:INSERT|UPDATE|DELETE)\b/i);
 assert.equal((q.sql.match(/\?/g)||[]).length,q.args.length);
});
test('does not query sporting tables for unstarted S0',async()=>{
 const zero:WorldV1={...world,seasonNumber:0,day:0,phase:'unstarted',revision:0};
 const db={prepare(){throw Error('unexpected sporting read')}} as unknown as Database;
 assert.deepEqual(await readAdminMatchCandidates(db,zero,parse('',zero)),{candidates:[],nextCursor:null});
});
