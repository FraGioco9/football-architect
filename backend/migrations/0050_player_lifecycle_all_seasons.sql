-- #884: extend the existing approved lifecycle without changing signed terms,
-- earned claims, existing Season 2 receipts or any remote world state.
-- Contract duration <=3 seasons bounds the indexed season range per contract.
-- First promotion floor persists for the rest of that term, including relegation.
DROP VIEW player_contract_promotion_salary;
CREATE VIEW player_contract_promotion_boundaries AS
 SELECT c.id AS contract_id,40 AS annual_salary_arc,
 (SELECT MIN(n.season_number)
  FROM seasons n JOIN seasons p ON p.season_number=n.season_number-1 AND p.generation=n.generation
  WHERE n.generation=c.world_generation
   AND n.season_number BETWEEN c.start_tick/56+2 AND (COALESCE(c.closed_tick,c.scheduled_end_tick)-1)/56+1
   AND EXISTS(SELECT 1 FROM json_each(n.snapshot_json,'$.bindings') bn
    CROSS JOIN json_each(bn.value,'$.clubIds') jn
    WHERE json_extract(bn.value,'$.competitionId') LIKE '%-1'
     AND json_extract(bn.value,'$.competitionId') NOT LIKE 'int-%' AND jn.value=c.club_key)
   AND EXISTS(SELECT 1 FROM json_each(p.snapshot_json,'$.bindings') bp
    CROSS JOIN json_each(bp.value,'$.clubIds') jp
    WHERE json_extract(bp.value,'$.competitionId') LIKE '%-2'
     AND json_extract(bp.value,'$.competitionId') NOT LIKE 'int-%' AND jp.value=c.club_key)
   AND (n.season_number=2 OR EXISTS(
    SELECT 1 FROM season_membership_approvals a JOIN season_membership_approval_proofs proof USING(generation,target_season)
    JOIN season_admin_events e ON e.season_number=n.season_number-1 AND e.event_id='season:next-prepare'
    WHERE a.generation=n.generation AND a.target_season=n.season_number
     AND e.status='completed' AND e.receipt_hash=a.snapshot_hash))
 ) AS effective_season
 FROM player_signed_contracts c WHERE c.annual_salary_arc<40;
-- Compatible two-column current-season projection for existing public/Admin reads.
CREATE VIEW player_contract_promotion_salary AS
 SELECT b.contract_id,b.annual_salary_arc FROM player_contract_promotion_boundaries b
 JOIN world_state w ON w.id=1 WHERE b.effective_season<=w.season_number;

-- Preserve the existing S1→S2 trigger and its historical compatibility.
CREATE TRIGGER player_lifecycle_qualified_season BEFORE UPDATE OF season_number ON world_state
WHEN OLD.generation=NEW.generation AND OLD.season_number>=2 AND OLD.phase='closed' AND OLD.day=56
 AND NEW.season_number=OLD.season_number+1 AND NEW.phase='preparing' AND NEW.day=0
BEGIN
 -- The preparation writer must first verify canonical snapshot/hash and
 -- operation proof, then insert the target and complete the predecessor
 -- milestone in the same batch. This is a second, SQL-level fence.
 SELECT CASE WHEN NEW.revision<>OLD.revision+1 OR NEW.season_number>1000000000
 OR NOT EXISTS(
  SELECT 1 FROM season_membership_approvals a
  JOIN season_membership_approval_proofs p USING(generation,target_season)
  JOIN season_archives ar ON ar.generation=a.generation AND ar.season_number=a.target_season-1
  JOIN season_archive_summaries s ON s.generation=a.generation AND s.season_number=ar.season_number
  JOIN season_admin_events e ON e.season_number=ar.season_number AND e.event_id='season:close'
  JOIN season_admin_events n ON n.season_number=ar.season_number AND n.event_id='season:next-prepare'
  WHERE a.generation=OLD.generation AND a.target_season=NEW.season_number
   AND a.source_archive_hash=ar.archive_hash AND s.archive_hash=ar.archive_hash
   AND p.source_summary_hash=s.summary_hash AND e.status='completed' AND e.receipt_hash=ar.archive_hash
   AND n.status='completed' AND n.receipt_hash=a.snapshot_hash
 ) THEN RAISE(ABORT,'invalid qualified lifecycle transition') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM seasons WHERE season_number=NEW.season_number AND generation=OLD.generation)
  OR EXISTS(SELECT 1 FROM generated_players p WHERE p.entry_season<=OLD.season_number
   AND json_extract(p.payload_json,'$.career_status')='active'
   AND (json_type(p.payload_json,'$.age') IS NOT 'integer'
    OR json_extract(p.payload_json,'$.age') NOT BETWEEN 16 AND 39
    OR json_type(p.payload_json,'$.retirement_age') IS NOT 'integer'
    OR json_extract(p.payload_json,'$.retirement_age') NOT BETWEEN 33 AND 40
    OR json_extract(p.payload_json,'$.age')>=json_extract(p.payload_json,'$.retirement_age')))
  THEN RAISE(ABORT,'invalid player lifecycle source') END;
 -- Retirements take precedence over coincident expiry; no future wage entitlement.
 UPDATE player_signed_contracts SET closed_tick=MIN(OLD.season_number*56,scheduled_end_tick),
  close_reason=CASE WHEN EXISTS(SELECT 1 FROM generated_players p WHERE p.id=player_signed_contracts.player_id
   AND p.entry_season<=OLD.season_number AND json_extract(p.payload_json,'$.career_status')='active'
   AND json_extract(p.payload_json,'$.age')+1>=json_extract(p.payload_json,'$.retirement_age'))
   THEN 'retirement' ELSE 'expiry' END
 WHERE world_generation=OLD.generation AND closed_tick IS NULL AND start_tick<OLD.season_number*56
  AND (scheduled_end_tick<=OLD.season_number*56 OR EXISTS(SELECT 1 FROM generated_players p WHERE p.id=player_signed_contracts.player_id
   AND p.entry_season<=OLD.season_number AND json_extract(p.payload_json,'$.career_status')='active'
   AND json_extract(p.payload_json,'$.age')+1>=json_extract(p.payload_json,'$.retirement_age')));
 UPDATE player_agent_mandates SET end_tick=OLD.season_number*56
 WHERE world_generation=OLD.generation AND end_tick IS NULL AND start_tick<=OLD.season_number*56
  AND EXISTS(SELECT 1 FROM generated_players p WHERE p.id=player_agent_mandates.player_id
   AND p.entry_season<=OLD.season_number AND json_extract(p.payload_json,'$.career_status')='active'
   AND json_extract(p.payload_json,'$.age')+1>=json_extract(p.payload_json,'$.retirement_age'));
 UPDATE generated_players SET payload_json=json_set(payload_json,
  '$.age',json_extract(payload_json,'$.age')+1,
  '$.career_status',CASE WHEN json_extract(payload_json,'$.age')+1>=json_extract(payload_json,'$.retirement_age')
   THEN 'retired' ELSE 'active' END)
 WHERE entry_season<=OLD.season_number AND json_extract(payload_json,'$.career_status')='active';
 -- #763's existing trigger invalidates only the derived valuation index.
END;


-- Preserve all existing payroll checks; only replace the rate predicate and
-- entitlement calculation, using the same promotion view as the planner.
DROP TRIGGER payroll_claim_insert_guard;
CREATE TRIGGER payroll_claim_insert_guard BEFORE INSERT ON payroll_claims
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM payroll_claims c WHERE c.id=NEW.id OR
 (c.contract_id=NEW.contract_id AND c.from_tick<NEW.to_tick AND NEW.from_tick<c.to_tick))
 OR EXISTS(SELECT 1 FROM payroll_run_milestones WHERE kind='sealed' AND run_id=NEW.run_id)
 OR NOT EXISTS(SELECT 1 FROM payroll_runs r JOIN player_signed_contracts c ON c.id=NEW.contract_id
 WHERE r.id=NEW.run_id AND c.world_generation=r.generation AND c.club_key=r.club_key
 AND NEW.from_tick>=MAX(c.start_tick,(r.season-1)*56+r.day-28)
 AND NEW.to_tick<=MIN(COALESCE(c.closed_tick,c.scheduled_end_tick),(r.season-1)*56+r.day)
 AND NEW.annual_salary_arc=COALESCE((SELECT annual_salary_arc FROM player_contract_promotion_boundaries WHERE contract_id=c.id AND effective_season<=r.season),c.annual_salary_arc)
 AND NEW.due_arc=(NEW.annual_salary_arc*(NEW.to_tick-MAX(c.start_tick,(r.season-1)*56)))/56
 -(NEW.annual_salary_arc*(NEW.from_tick-MAX(c.start_tick,(r.season-1)*56)))/56
 AND ((NEW.mandate_id IS NULL AND NEW.recipient_id='reserve' AND NOT EXISTS(
 SELECT 1 FROM player_agent_mandates m WHERE m.player_id=c.player_id AND m.world_generation=r.generation
 AND m.start_tick<NEW.to_tick AND COALESCE(m.end_tick,NEW.to_tick)>NEW.from_tick AND COALESCE(m.end_tick,NEW.to_tick)>m.start_tick))
 OR EXISTS(SELECT 1 FROM player_agent_mandates m WHERE m.id=NEW.mandate_id
 AND m.player_id=c.player_id AND m.world_generation=r.generation
 AND m.start_tick<=NEW.from_tick AND COALESCE(m.end_tick,NEW.to_tick)>=NEW.to_tick
 AND NEW.recipient_id='user:'||m.account_id)))
 THEN RAISE(ABORT,'invalid payroll claim') END;
END;
DROP TRIGGER payroll_seal_insert_guard;
CREATE TRIGGER payroll_seal_insert_guard BEFORE INSERT ON payroll_run_milestones WHEN NEW.kind='sealed'
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM payroll_run_milestones WHERE kind='sealed' AND run_id=NEW.run_id)
 OR NOT EXISTS(SELECT 1 FROM payroll_runs r JOIN world_state w ON w.id=1 AND w.generation=r.generation AND w.season_number=r.season AND w.day=r.day AND w.revision=r.world_revision AND w.phase='active' WHERE r.id=NEW.run_id)
 OR EXISTS(SELECT 1 FROM payroll_runs r JOIN player_signed_contracts c ON c.world_generation=r.generation AND c.club_key=r.club_key
 WHERE r.id=NEW.run_id AND MAX(c.start_tick,(r.season-1)*56+r.day-28)<MIN(COALESCE(c.closed_tick,c.scheduled_end_tick),(r.season-1)*56+r.day)
 AND COALESCE((SELECT SUM(p.due_arc) FROM payroll_claims p WHERE p.run_id=r.id AND p.contract_id=c.id),0)<>
 (COALESCE((SELECT annual_salary_arc FROM player_contract_promotion_boundaries WHERE contract_id=c.id AND effective_season<=r.season),c.annual_salary_arc)*(MIN(COALESCE(c.closed_tick,c.scheduled_end_tick),(r.season-1)*56+r.day)-MAX(c.start_tick,(r.season-1)*56)))/56
 -(COALESCE((SELECT annual_salary_arc FROM player_contract_promotion_boundaries WHERE contract_id=c.id AND effective_season<=r.season),c.annual_salary_arc)*(MAX(c.start_tick,(r.season-1)*56+r.day-28)-MAX(c.start_tick,(r.season-1)*56)))/56)
 OR EXISTS(SELECT 1 FROM payroll_runs r JOIN payroll_runs original ON original.generation=r.generation AND original.club_key=r.club_key
 JOIN payroll_claim_outstanding c ON c.run_id=original.id
 WHERE r.id=NEW.run_id AND original.season*56+original.day<=r.season*56+r.day
 AND c.outstanding_arc>0 AND NOT EXISTS(SELECT 1 FROM payroll_allocations a WHERE a.run_id=r.id AND a.claim_id=c.id))
 THEN RAISE(ABORT,'incomplete payroll allocation') END;
END;
