/** Isolated native D1 read instrumentation. Does not alter SQL or persisted state.
 * Measurements cover the public Worker route, not a hosted SLA. */
import type {Database,Statement,SqlResult} from '../../src/database.ts';
import worker from '../../src/index.ts';
type Recorded={sql:string;binds:unknown[];raw:Statement};
type NativeMeta={rows_read?:number;rows_written?:number;duration?:number};
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
function check(ok:unknown,why:string){if(!ok)throw Error(why);}
const percentile=(xs:number[],p:number)=>[...xs].sort((a,b)=>a-b)[Math.max(0,Math.ceil(xs.length*p)-1)];
export async function measurePublicProgression(db:Database,playerId:number,query:string,{samples=5,expectStatus=200,label='fixture'}={}){
 check(Number.isSafeInteger(samples)&&samples>0&&samples<=100,'invalid sample count');
 const records=new WeakMap<Statement,Recorded>();
 const rows:number[]=[],times:number[]=[],sizes:number[]=[],returned:number[]=[],sqlTimes:number[]=[];
 let queries=0,batches=0,allNativeRows=true;
 const statements:Recorded[]=[];
 function wrap(sql:string,binds:unknown[],raw:Statement):Statement{
  const s:Statement={
   bind(...v){return wrap(sql,v,raw.bind(...v));},
   first<T=Record<string,unknown>>():Promise<T|null>{throw Error('unexpected per-statement first');},
   all<T=Record<string,unknown>>():Promise<SqlResult<T>>{throw Error('unexpected per-statement all');},
   run<T=Record<string,unknown>>():Promise<SqlResult<T>>{throw Error('unexpected write/run');}
  };
  records.set(s,{sql,binds,raw});return s;
 }
 const measured:Database={
  prepare(sql){check(/^\s*SELECT\b/i.test(sql),'public benchmark must be read only');return wrap(sql,[],db.prepare(sql));},
  async batch(input){
   batches++;queries+=input.length;check(input.length===4,'one canonical four-statement snapshot');
   const batch=input.map(s=>records.get(s)!);check(batch.every(Boolean),'untracked statement');
   if(!statements.length)statements.push(...batch);
   const started=performance.now(),results=await db.batch(batch.map(s=>s.raw));sqlTimes.push(performance.now()-started);
   let count=0,read=0;
   for(const result of results){
    count+=result.results.length;const meta=result.meta as NativeMeta;
    check(!finite(meta.rows_written)||meta.rows_written===0,'public read wrote rows');
    if(finite(meta.rows_read))read+=meta.rows_read;else allNativeRows=false;
   }
   rows.push(read);returned.push(count);return results;
  }
 };
 for(let i=0;i<samples;i++){
  const start=performance.now(),res=await worker.fetch(new Request('https://local.invalid/api/players/'+playerId+'/progression'+query),{DB:measured});
  check(res.status===expectStatus,'unexpected public read status '+res.status+' for '+label);
  const bytes=new TextEncoder().encode(await res.text()).length;
  times.push(performance.now()-start);sizes.push(bytes);check(bytes<=512*1024,'public response exceeds DEV bridge limit');
 }
 check(batches===samples&&queries===samples*4,'N+1 or extra batch in public read');
 const plans=await Promise.all(statements.map(async q=>{
  const result=await db.prepare('EXPLAIN QUERY PLAN '+q.sql).bind(...q.binds).all<{detail:string}>();
  return result.results.map(x=>x.detail);
 }));
 const detail=plans.flat().join('\n');
 check(!/\bSCAN (?:r|m|q|player_progression_event_receipts|progression_daily_manifest|progression_daily_reconciliation_evidence|player_attribute_progression_history)\b/i.test(detail),'unbounded history/manifest scan: '+detail);
 const metrics={label,playerId,query,samples,batches,queries,returnedRows:returned,
  nativeRowsRead:allNativeRows?rows:null,bytes:{min:Math.min(...sizes),max:Math.max(...sizes)},
  endToEndMs:{p50:percentile(times,.5),p95:percentile(times,.95)},
  nativeBatchMs:{p50:percentile(sqlTimes,.5),p95:percentile(sqlTimes,.95)},plans};
 console.log('D12-PUBLIC-READ-METRICS '+JSON.stringify(metrics));
 return metrics;
}
