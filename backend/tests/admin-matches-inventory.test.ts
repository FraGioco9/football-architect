import {expect,it} from 'vitest';
import {parseAdminMatchFilter,encodeAdminMatchCursor,adminMatchCandidateQuery,ADMIN_MATCH_PAGE_SIZE,readAdminMatchCandidates} from '../src/admin-matches-inventory.ts';
import type {WorldV1} from '../src/types.ts';
import type {Database} from '../src/database.ts';
const world:WorldV1={schemaVersion:1,generation:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',revision:90,seasonNumber:3,day:28,phase:'active'};
const parse=(query:string,w=world)=>parseAdminMatchFilter(new URLSearchParams(query),w);
it('defaults to actual season, accepts historical seasons and validates exact parameters',()=>{
 expect(parse('')).toEqual({season:3,competition:'all',status:'all',after:null});
 expect(parse('season=2&competition=int-1&status=completed')).toMatchObject({season:2,competition:'int-1',status:'completed'});
 for(const q of ['season=4','season=0','season=01','season=-1','season=1&season=2','competition=IT-3','status=failed','debug=1','cursor=','season=9007199254740992'])expect(()=>parse(q)).toThrow();
});
it('binds cursor to world revision, generation and all filters',()=>{
 const f=parse('season=2&competition=IT-1&status=scheduled');
 const cursor=encodeAdminMatchCursor(world,f,{day:29,id:321});
 const q='season=2&competition=IT-1&status=scheduled&cursor='+cursor;
 expect(parse(q).after).toEqual({day:29,id:321});
 expect(()=>parse(q,{...world,revision:91})).toThrow();
 expect(()=>parse(q,{...world,generation:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'})).toThrow();
 expect(()=>parse(q.replace('IT-1','IT-2'))).toThrow();
 expect(()=>parse(q.replace('.29.321','.57.321'))).toThrow();
});
it('builds a bounded, parameterized read with status filtering before keyset pagination',()=>{
 const f=parse('season=2&competition=IT-1&status=completed');
 const q=adminMatchCandidateQuery(world,{...f,after:{day:29,id:321}});
 expect(q.args).toEqual([world.generation,2,'IT-1',world.generation,2,'IT-1',56,'completed',29,29,321,ADMIN_MATCH_PAGE_SIZE+1]);
 expect(q.sql).toContain('ORDER BY day DESC,id DESC LIMIT ?');
 expect(q.sql).toContain('candidate_status=?');
 expect(q.sql).not.toContain('receipt_json');
 expect(q.sql).not.toContain('outcome_json');
 expect(q.sql).not.toMatch(/\b(?:INSERT|UPDATE|DELETE)\b/i);
 expect((q.sql.match(/\?/g)||[]).length).toBe(q.args.length);
});
it('does not query sporting tables for unstarted S0',async()=>{
 const zero:WorldV1={...world,seasonNumber:0,day:0,phase:'unstarted',revision:0};
 const db={prepare(){throw Error('unexpected sporting read')}} as unknown as Database;
 expect(await readAdminMatchCandidates(db,zero,parse('',zero))).toEqual({candidates:[],nextCursor:null});
});
