import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMatchDirectoryQuery,parseMatchContextQuery,parsePlayerMatchesQuery} from '../backend/src/public-match-query.mjs';
test('match context requires exactly one canonical season and competition',()=>{
 for(const raw of ['?season=1&competition=IT-1','?competition=IT-1&season=1'])assert.deepEqual(parseMatchContextQuery(raw),{season:1,competition:'IT-1'});
 for(const raw of ['','?season=0&competition=IT-1','?season=01&competition=IT-1','?season=%31&competition=IT-1','?season=1&competition=IT-3','?season=1&competition=IT-1&season=2','?season=1&competition=IT-1&extra=1'])assert.throws(()=>parseMatchContextQuery(raw),/invalid_public_request/);
});
test('player matches preserves defaults and opaque encoded cursor; rejects invalid query shape',()=>{
 assert.deepEqual(parsePlayerMatchesQuery(),{season:'all',competition:'all',cursor:null,limit:20});
 const cursor=JSON.stringify({generation:'test',revision:2,season:1,competition:'int-2',matchId:'15'});
 assert.deepEqual(parsePlayerMatchesQuery('?'+new URLSearchParams({season:'1',competition:'int-2',limit:'100',cursor})),{season:1,competition:'int-2',cursor,limit:100});
 for(const raw of ['?season=0','?season=9007199254740992','?competition=IT-3','?limit=0','?limit=101','?limit=01','?cursor=','?cursor='+('x'.repeat(513)),'?limit=1&limit=2','?page=2'])assert.throws(()=>parsePlayerMatchesQuery(raw),/invalid_public_request/);
});

test('match directory shares canonical season/day validation and rejects ambiguous queries',()=>{
 for(const raw of ['?season=1&day=56','?day=56&season=1'])assert.deepEqual(parseMatchDirectoryQuery(raw),{season:1,day:56});
 for(const raw of ['','?season=1','?season=0&day=1','?season=1&day=0','?season=1&day=57','?season=01&day=1','?season=1&day=01','?season=%31&day=1','?season=1&day=1&day=2','?season=1&day=1&extra=1','?season=1000000000&day=1'])assert.throws(()=>parseMatchDirectoryQuery(raw),/invalid_public_request/,raw);
});
