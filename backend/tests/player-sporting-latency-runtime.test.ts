// #841 — isolated diagnostic, synthetic archives; never remote D1.
import {beforeAll,beforeEach,it,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import {clearTestWorld} from './fixtures/test-world.ts';
const bindings=env as any,db=bindings.DB;
beforeAll(async()=>applyD1Migrations(db,bindings.TEST_MIGRATIONS));
beforeEach(async()=>clearTestWorld(db));
it('reports local Worker endpoint latency for a ten-season 300-appearance career',async()=>{
  const {canonicalHash}=await import('../src/catalogue-snapshot.ts');
  const {hashText}=await import('../src/auth.ts');
  const {matchIdForSlot}=await import('../src/domain/calendar/match-slot-identity.ts');
  const {readWorld}=await import('../src/world-repository.ts');
  const {activePlayerReadPrefixWrite}=await import('../src/active-player-read-prefix.ts');
  const worker=(await import('../src/index.ts')).default;
  const gen=(await readWorld(db)).generation,h='a'.repeat(64),draft=crypto.randomUUID(),playerId=49;
  await db.prepare("INSERT INTO admin_accounts(id,email_normalized,password_verifier,created_at) VALUES('fixture-owner','future@example.invalid','fixture',1)").run();
  await db.prepare(`INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at)
   VALUES(?,?,0,'fixture-owner','{}','[]',12,'future-fixture','committed',1,3,2)`).bind(draft,gen).run();
  for(let season=41;season<=50;season++){
   const revision=season*100,home=season<46?'IT-1':'IT-3',away='IT-2';
   await db.batch([
    db.prepare('INSERT INTO seasons VALUES(?,?,?,?,?,1)').bind(season,gen,h,h,'{}'),
    db.prepare('INSERT INTO season_calendars VALUES(?,?,?,?,?,1)').bind(season,'synthetic',h,'{}','generated'),
    db.prepare("UPDATE world_state SET season_number=?,day=30,phase='active',revision=? WHERE id=1").bind(season,revision),
     ...(season===41?[db.prepare('INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,?,?,?,1)').bind(playerId,draft,gen,season,JSON.stringify({id:playerId,age:22,career_status:'active'}))]:[])
   ]);
   const entries=new Map<number,unknown[]>();
   for(let day=1;day<=30;day++){
    const round=day,marker='N'+String(round).padStart(2,'0'),slot='round:'+round+':match:1',mid=season*100+day;
    const fixtureId='season:'+season+':IT-1:'+marker+':'+home+':'+away;
    const slotId=await matchIdForSlot({generation:gen,season,competitionId:'IT-1',phaseId:'league',slotId:slot});
    const receipt={schemaVersion:1,authority:'official',algorithmVersion:'temporary-lineup-v1',rosterSourceDigest:h,sourceCandidateDigest:h,
     fixture:{matchId:mid,generation:gen,season,day,fixtureId,competitionId:'IT-1',homeClubId:home,awayClubId:away,sourceHash:h},
     result:{algorithmVersion:'temporary-lineup-v1',matchKey:fixtureId,homeClubId:home,awayClubId:away,
      homeGoals:1,awayGoals:0,winnerClubId:home,resolution:'regulation',extraTime:null,penalties:null,ratingVersion:'test-rating-v1',
      home:{kind:'real_xi',starters:[{playerId,role:'ST'}],appearances:[{playerId,started:true,role:'ST',minutes:90,goals:1,rating:7.2}]},
      away:{kind:'team_fallback',unattributedGoals:0,appearances:[]},events:[]}};
    const json=JSON.stringify(receipt),digest=await hashText(json);
    entries.set(day,[{matchId:mid,fixtureId,receiptHash:digest,homeClubId:home,awayClubId:away,homeGoals:1,awayGoals:0,winnerClubId:home,resolution:'regulation',extraTime:null,penalties:null}]);
    await db.batch([
     db.prepare(`INSERT INTO season_match_slots(match_id,generation,season_number,competition_id,phase_id,slot_id,source_fixture_id,marker,scheduled_day,round_number,home_club_id,away_club_id,source_kind,source_hash,published_at)
      VALUES(?,?,?,'IT-1','league',?,?,?,?,?,?,?,'calendar',?,1)`).bind(slotId,gen,season,slot,fixtureId,marker,day,round,home,away,h),
     db.prepare('INSERT INTO public_match_numbers(id,slot_match_id,generation,season_number) VALUES(?,?,?,?)').bind(mid,slotId,gen,season),
     db.prepare('INSERT INTO match_lineup_result_receipts VALUES(?,?,?,?,?,?,?,?,?,1)').bind(mid,slotId,gen,season,day,fixtureId,'temporary-lineup-v1',digest,json)
    ]);
   }
   const hashes:string[]=[];
   for(let day=1;day<=30;day++){
    const payload={schemaVersion:2,simulationVersion:'temporary-lineup-v1',season,generation:gen,day,calendarHash:h,results:entries.get(day)??[]};
    const hash=await canonicalHash(payload);hashes.push(hash);
    await db.prepare('INSERT INTO season_lineup_day_outcomes VALUES(?,?,?,?,?,?,?,1)').bind(season,gen,day,h,'temporary-lineup-v1',hash,JSON.stringify(payload)).run();
   }
   if(season===50){
    const world=await readWorld(db),operationId=crypto.randomUUID();
   await db.batch([
    db.prepare(`INSERT INTO admin_operations(id,generation,idempotency_key,request_hash,account_id,command,expected_revision,resulting_revision,outcome_json,created_at)
     VALUES(?,?,?,?,'fixture-owner','advance-season-v1',?,?,?,1)`).bind(operationId,gen,'future-fixture-'+season,h,revision-1,revision,JSON.stringify({operationId,world})),
    await activePlayerReadPrefixWrite(db,world,operationId,h,hashes,30)
   ]);
   }
   else {
    // Synthetic closed archives: 30 digest-bound appearances plus 4052 zero-appearance filler receipts.
    const emptyReceipt=JSON.stringify({authority:'official',algorithmVersion:'temporary-lineup-v1',fixture:{competitionId:'IT-1'},
     result:{home:{kind:'team_fallback',appearances:[]},away:{kind:'team_fallback',appearances:[]}}});
    const fillerBase=100000+season*10000;
     for(let start=1;start<=4052;start+=256){
     const n=Math.min(4052,start+255);
     await db.batch([
      db.prepare(`WITH RECURSIVE seq(i) AS (SELECT ? UNION ALL SELECT i+1 FROM seq WHERE i<?)
       INSERT INTO public_match_numbers(id,slot_match_id,generation,season_number)
       SELECT ?+i,printf('m1_%032x',?+i),?,? FROM seq`).bind(start,n,fillerBase,fillerBase,gen,season),
      db.prepare(`INSERT INTO match_lineup_result_receipts
       SELECT id,slot_match_id,generation,season_number,31,'synthetic:season:'||season_number||':fixture:'||id,'temporary-lineup-v1',?,?,1
       FROM public_match_numbers WHERE id BETWEEN ? AND ?`).bind(h,emptyReceipt,fillerBase+start,fillerBase+n)
     ]);
    }
    const archiveHash=await canonicalHash({schemaVersion:1,season,generation:gen,calendarHash:h,
     resultsHash:h,knockoutHash:h,resultsCount:4082,daysCount:56,tiesCount:54});
    await db.batch([
     db.prepare("UPDATE world_state SET day=56,phase='closed',revision=revision+1 WHERE id=1"),
     db.prepare('INSERT INTO season_archives VALUES(?,?,?,?,?,?,4082,56,54,1)').bind(season,gen,h,h,h,archiveHash),
     db.prepare('INSERT INTO season_archive_summaries VALUES(?,?,?,?,?,1)').bind(season,gen,archiveHash,h,'{}'),
     db.prepare(`INSERT INTO season_admin_events(season_number,event_id,kind,scope,scheduled_day,event_order,status,completed_at,receipt_hash,created_at)
      VALUES(?,'season:close','close-season','world',56,1,'completed',1,?,1)`).bind(season,archiveHash),
     db.prepare('INSERT INTO season_player_read_seals VALUES(?,?,?,?,?)').bind(gen,season,archiveHash,h,revision+1)
    ]);
   }
  }
  const world=await readWorld(db);
  const route='/api/players/'+playerId;
  const queries:string[]=[];
  const observed={prepare(sql:string){queries.push(sql);return db.prepare(sql)},batch(){throw Error('GET attempted a write')}} as any;
  const get=async(path:string)=>{
   queries.length=0;
   const start=performance.now();
   const response=await worker.fetch(new Request('https://example.invalid'+path),{DB:observed});
   const body=await response.text();
   const data=JSON.parse(body) as any;
   const ms=performance.now()-start;
   const bytes=new TextEncoder().encode(body).byteLength;
   expect(response.status).toBe(200);
   return {data,ms,bytes,queries:[...queries]};
  };
  const pagePath=route+'/matches?limit=20';
  const first=await get(pagePath);
  expect(first.data.total).toBe(300);
  expect(first.data.items).toHaveLength(20);
  expect(typeof first.data.nextCursor).toBe('string');
  const nextPath=pagePath+'&cursor='+encodeURIComponent(first.data.nextCursor);
  const cases=[
   {name:'stats-career',path:route+'/stats',pages:5,check:(data:any)=>{
    expect(data.seasons.map((s:any)=>s.season)).toEqual(Array.from({length:10},(_,i)=>50-i));
    expect(data.seasons.every((s:any)=>s.data.total.appearances===30&&s.data.total.minutes===2700&&s.data.total.goals===30)).toBe(true);
    expect(data.seasons[0].data.competitions[0].clubId).toBe('IT-3');
    expect(data.seasons[9].data.competitions[0].clubId).toBe('IT-1');
   }},
   {name:'matches-first',path:pagePath,pages:1,check:(data:any)=>{expect(data.total).toBe(300);expect(data.items).toHaveLength(20);expect(data.items.every((m:any)=>m.season===50)).toBe(true);}},
   {name:'matches-first-100',path:route+'/matches?limit=100',pages:1,check:(data:any)=>{expect(data.total).toBe(300);expect(data.items).toHaveLength(100);expect(data.items.slice(0,20)).toEqual(first.data.items);}},
   {name:'matches-next',path:nextPath,pages:1,check:(data:any)=>{expect(data.total).toBe(300);expect(data.items).toHaveLength(20);expect(data.items.map((m:any)=>m.season)).toEqual([...Array(10).fill(50),...Array(10).fill(49)]);}},
   {name:'matches-filtered',path:route+'/matches?season=41&competition=IT-1&limit=20',pages:1,check:(data:any)=>{expect(data.total).toBe(30);expect(data.items).toHaveLength(20);expect(data.items.every((m:any)=>m.season===41&&m.clubId==='IT-1')).toBe(true);}}
  ];
  for(const sample of cases){
   // Warm-up excluded. Measure handler + body, not fixture setup or Internet/hosted D1.
   const warm=await get(sample.path);sample.check(warm.data);
   const times:number[]=[],counts:number[]=[],sizes:number[]=[];
   for(let i=0;i<20;i++){
    const result=await get(sample.path);sample.check(result.data);
    expect(result.queries.filter(q=>q.includes('WITH selected AS ('))).toHaveLength(sample.pages);
    expect(result.queries.filter(q=>q.includes('FROM match_lineup_result_receipts')&&!q.includes('WITH selected AS ('))).toHaveLength(0);
    expect(result.queries.length).toBeLessThanOrEqual(20);
    times.push(result.ms);counts.push(result.queries.length);sizes.push(result.bytes);
   }
   times.sort((a,b)=>a-b);
   const percentile=(p:number)=>times[Math.ceil(p*times.length)-1];
   expect(times.every(t=>Number.isFinite(t)&&t>=0)).toBe(true);
   expect(times.at(-1)).toBeGreaterThan(0);
   console.log('SPORTING_READ_LATENCY '+JSON.stringify({case:sample.name,season:50,careerSeasons:10,appearances:300,samples:times.length,minMs:times[0],p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:times.at(-1),minPrepare:Math.min(...counts),maxPrepare:Math.max(...counts),receiptPages:sample.pages,minBytes:Math.min(...sizes),maxBytes:Math.max(...sizes),rawMs:times}));
  }
  expect(await readWorld(db)).toEqual(world);
 },180000);
