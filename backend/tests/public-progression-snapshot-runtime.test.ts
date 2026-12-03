import {test,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {setupDailyProgressionFixture} from './fixtures/daily-progression.ts';
import {initializePrivateProgression} from '../src/domain/progression/private-progression-repository.ts';
import {appendIsolatedDestinationPage,commitIsolatedDestinationMember} from '../src/domain/progression/natural-event-repository.ts';
import {openIsolatedDailyManifest,beginIsolatedDailyProcessing,beginIsolatedDailyReconciliation,reconcileIsolatedDailyPage,completeIsolatedDailyEvent,isolatedDailyCompletionGuard} from '../src/domain/progression/daily-event-manifest-repository.ts';
import {readProgressionSnapshot} from '../src/public-progression-snapshot.ts';

test('D12 native snapshot separates missing baseline, pending, completed and published receipts',async()=>{
 const bindings=env as any,db=bindings.DB as Database;
 await applyD1Migrations(db,bindings.TEST_MIGRATIONS);
 const {world,context,rules,training}=await setupDailyProgressionFixture(db);
 const first=await readProgressionSnapshot(db,1);
 expect(first.baseline?.attributes.passing).toBe(60);
 expect(first.baseline?.season).toBe(0);
 expect(first.publishedReceipts).toEqual([]);
 expect(first.pendingDestination).toBe(false);
 expect((await readProgressionSnapshot(db,4)).baseline).toBeNull();
 await expect(readProgressionSnapshot(db,999)).rejects.toMatchObject({status:404,code:'player_not_found'});
 for(const id of [2,3,6])await initializePrivateProgression(db,id,world,context,1800000000000);
 await openIsolatedDailyManifest(db,world,context);
 const pending=await readProgressionSnapshot(db,1);
 expect(pending.pendingDestination).toBe(true);
 expect(pending.currentAttributes).toBeNull();
 expect(pending.publishedReceipts).toEqual([]);
 await appendIsolatedDestinationPage(db,world,context,rules,training);
 await beginIsolatedDailyProcessing(db,world,context,rules,training);
 for(const id of [1,2,3,6])await commitIsolatedDestinationMember(db,id,world,context,rules,training);
 expect(await readProgressionSnapshot(db,1)).toMatchObject({pendingDestination:true,currentAttributes:null,publishedReceipts:[]});
 await beginIsolatedDailyReconciliation(db,world,context);
 await reconcileIsolatedDailyPage(db,world,context);
 const complete=await completeIsolatedDailyEvent(db,world,context);
 expect(await readProgressionSnapshot(db,1)).toMatchObject({pendingDestination:true,currentAttributes:null,publishedReceipts:[]});
 await db.batch([isolatedDailyCompletionGuard(db,world,complete.manifestRoot,complete.receiptRoot),
  db.prepare('UPDATE world_state SET day=8,revision=revision+1 WHERE id=1')]);
 const published=await readProgressionSnapshot(db,1);
 expect(published.world.day).toBe(8);
 expect(published.pendingDestination).toBe(false);
 expect(published.currentAttributes).not.toBeNull();
 expect(published.publishedReceipts).toHaveLength(1);
 expect(published.publishedReceipts[0]).toMatchObject({season:1,day:8,verifiedDaily:true});
 // Fixture deliberately skipped earlier days. A single completed receipt
 // proves this day only; the period coverage projector must not infer the gap.
 expect(published.publishedReceipts[0].changes.every(c=>c.after>c.before)).toBe(true);
});
