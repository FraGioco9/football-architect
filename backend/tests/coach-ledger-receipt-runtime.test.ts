/** Local Worker/D1 capability probe for #855.
 * Synthetic independent tables only; never use shared or remote D1.
 * This is not a migration or a Coach money writer.
 */
import {expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import type {Database} from '../src/database.ts';

it('requires the exact deferred journal receipt pair at D1 batch commit',async()=>{
 const db=(env as any).DB as Database;
 // Independent names intentionally do not overlap production schema.
 const q=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args);
 await db.batch([
  q('CREATE TABLE coach_probe_journal(id TEXT PRIMARY KEY NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),source_id TEXT NOT NULL UNIQUE)'),
  q('CREATE TABLE coach_probe_receipts(id TEXT PRIMARY KEY NOT NULL,transaction_id TEXT NOT NULL UNIQUE REFERENCES coach_probe_journal(id),UNIQUE(id,transaction_id))'),
  q('CREATE TABLE coach_probe_obligations(transaction_id TEXT PRIMARY KEY NOT NULL REFERENCES coach_probe_journal(id),receipt_id TEXT NOT NULL UNIQUE,FOREIGN KEY(receipt_id,transaction_id) REFERENCES coach_probe_receipts(id,transaction_id) DEFERRABLE INITIALLY DEFERRED)'),
  q('CREATE TABLE coach_probe_effects(id TEXT PRIMARY KEY NOT NULL)'),
  q(`CREATE TRIGGER coach_probe_obligation AFTER INSERT ON coach_probe_journal
     BEGIN INSERT INTO coach_probe_obligations VALUES(NEW.id,NEW.source_id); END`),
  q(`CREATE TRIGGER coach_probe_obligation_no_delete BEFORE DELETE ON coach_probe_obligations
     BEGIN SELECT RAISE(ABORT,'immutable obligation'); END`),
  q(`CREATE TRIGGER coach_probe_obligation_no_update BEFORE UPDATE ON coach_probe_obligations
     BEGIN SELECT RAISE(ABORT,'immutable obligation'); END`)
 ]);
 const post=(id:string,receipt:string)=>q('INSERT INTO coach_probe_journal VALUES(?,1,?)',id,receipt);
 const receive=(receipt:string,id:string)=>q('INSERT INTO coach_probe_receipts VALUES(?,?)',receipt,id);
 const effect=(id:string)=>q('INSERT INTO coach_probe_effects VALUES(?)',id);
 const snapshot=async()=>Promise.all(['journal','receipts','obligations','effects'].map(async name=>
  (await q('SELECT * FROM coach_probe_'+name+' ORDER BY 1').all()).results));
 const empty=await snapshot();
 // Trigger-generated obligations must be enforced at the batch boundary,
 // including on standalone statements, with no partially committed effects.
 await expect(db.batch([effect('missing'),post('t1','r1')])).rejects.toThrow();
 expect(await snapshot()).toEqual(empty);
 await expect(post('t1','r1').run()).rejects.toThrow();
 expect(await snapshot()).toEqual(empty);
 await expect(db.batch([effect('wrong'),post('t1','r1'),receive('r2','t1')])).rejects.toThrow();
 expect(await snapshot()).toEqual(empty);
 await db.batch([effect('complete'),post('t1','r1'),receive('r1','t1')]);
 const committed=await snapshot();
 expect(committed).toEqual([
  [{id:'t1',amount:1,source_id:'r1'}],
  [{id:'r1',transaction_id:'t1'}],
  [{transaction_id:'t1',receipt_id:'r1'}],
  [{id:'complete'}]
 ]);
 // A receipt for an already committed journal cannot satisfy a new pair.
 await expect(db.batch([effect('reuse'),post('t2','r2')])).rejects.toThrow();
 expect(await snapshot()).toEqual(committed);
 await expect(db.batch([effect('late-failure'),post('t2','r2'),receive('r2','t2'),
  q('INSERT INTO coach_probe_effects VALUES(?)','complete')])).rejects.toThrow();
 expect(await snapshot()).toEqual(committed);
 await expect(q('DELETE FROM coach_probe_obligations').run()).rejects.toThrow();
 await expect(q("UPDATE coach_probe_obligations SET receipt_id='fake'").run()).rejects.toThrow();
 expect(await snapshot()).toEqual(committed);
});
