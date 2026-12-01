DROP TRIGGER "payroll_seal_insert_guard";

DROP TRIGGER "payroll_claim_insert_guard";

DROP TRIGGER "player_lifecycle_qualified_season";

DROP TRIGGER "record_player_retirement_season";

DROP TRIGGER "economic_genesis_hold_guard";

DROP TRIGGER "economic_genesis_control_guard";

DROP TRIGGER "player_lifecycle_season_two";

DROP TRIGGER "economic_genesis_season_guard";

DROP TRIGGER "economic_genesis_reward_release_guard";

DROP TRIGGER "economic_genesis_post_guard";

DROP TRIGGER "economic_genesis_policy_pin";

DROP TRIGGER "payroll_run_milestones_no_delete";

DROP TRIGGER "payroll_run_milestones_no_update";

DROP TRIGGER "payroll_payment_receipts_no_delete";

DROP TRIGGER "payroll_payment_receipts_no_update";

DROP TRIGGER "payroll_allocations_no_delete";

DROP TRIGGER "payroll_allocations_no_update";

DROP TRIGGER "payroll_claims_no_delete";

DROP TRIGGER "payroll_claims_no_update";

DROP TRIGGER "payroll_runs_no_delete";

DROP TRIGGER "payroll_runs_no_update";

DROP TRIGGER "payroll_completion_insert_guard";

DROP TRIGGER "payroll_receipt_insert_guard";

DROP TRIGGER "payroll_allocation_insert_guard";

DROP TRIGGER "payroll_run_insert_guard";

DROP TRIGGER "reward_calendar_no_delete";

DROP TRIGGER "reward_calendar_fixed";

DROP TRIGGER "reward_calendar_insert_guard";

DROP TRIGGER "season_admin_event_no_delete_completed";

DROP TRIGGER "season_admin_event_no_retroactive_update";

DROP TRIGGER "opening_world_block_index_update";

DROP TRIGGER "opening_world_block_index_delete";

DROP TRIGGER "opening_world_publish_guard";

DROP TRIGGER "opening_world_block_contract_update";

DROP TRIGGER "opening_world_block_contract_insert";

DROP TRIGGER "opening_world_block_player_delete";

DROP TRIGGER "opening_world_block_player_update";

DROP TRIGGER "opening_world_block_other_generation";

DROP TRIGGER "opening_world_block_clock";

DROP TRIGGER "opening_world_run_no_delete";

DROP TRIGGER "opening_world_run_no_update";

DROP TRIGGER "opening_world_run_insert_guard";

DROP TRIGGER "player_contract_generation_guard";

DROP TRIGGER "player_signed_contracts_no_delete";

DROP TRIGGER "player_signed_contracts_close_only";

DROP TRIGGER "player_signed_contracts_insert_guard";

DROP TRIGGER "economic_entry_no_delete";

DROP TRIGGER "economic_entry_no_update";

DROP TRIGGER "economic_transaction_no_delete";

DROP TRIGGER "economic_transaction_no_update";

DROP TRIGGER "economic_materialize_entries";

DROP TRIGGER "economic_entries_insert_guard";

DROP TRIGGER "economic_transaction_guard";

DROP TRIGGER "economic_control_no_replace";

DROP TRIGGER "economic_control_no_delete";

DROP TRIGGER "economic_world_reset_guard";

DROP TRIGGER "economic_release_no_delete";

DROP TRIGGER "economic_release_no_update";

DROP TRIGGER "economic_release_guard";

DROP TRIGGER "economic_hold_no_delete";

DROP TRIGGER "economic_hold_no_update";

DROP TRIGGER "economic_hold_guard";

DROP TRIGGER "economic_policy_no_delete";

DROP TRIGGER "economic_policy_no_update";

DROP TRIGGER "economic_policy_no_replace";

DROP TRIGGER "player_market_values_inputs_changed";

DROP TRIGGER "player_market_values_insert";

DROP TRIGGER "world_cannot_delete";

DROP VIEW "player_contract_promotion_salary";

DROP VIEW "player_contract_promotion_boundaries";

DROP VIEW "economic_genesis_status";

DROP VIEW "payroll_claim_outstanding";

DROP VIEW "payroll_allocation_paid";

DROP VIEW "economic_available_balances";

DROP VIEW "economic_balances";

DROP VIEW "economic_open_holds";

ALTER TABLE "player_market_values" RENAME COLUMN "market_value_arc" TO "market_value_cc";

ALTER TABLE "economic_policy_versions" RENAME COLUMN "genesis_reserve_arc" TO "genesis_reserve_cc";

ALTER TABLE "economic_policy_versions" RENAME COLUMN "issuance_limit_arc" TO "issuance_limit_cc";

ALTER TABLE "economic_entries" RENAME COLUMN "amount_arc" TO "amount_cc";

ALTER TABLE "economic_holds" RENAME COLUMN "amount_arc" TO "amount_cc";

ALTER TABLE "economic_hold_releases" RENAME COLUMN "amount_arc" TO "amount_cc";

ALTER TABLE "player_signed_contracts" RENAME COLUMN "annual_salary_arc" TO "annual_salary_cc";

ALTER TABLE "player_signed_contracts" RENAME COLUMN "minimum_arc" TO "minimum_cc";

ALTER TABLE "player_signed_contracts" RENAME COLUMN "reference_arc" TO "reference_cc";

ALTER TABLE "player_signed_contracts" RENAME COLUMN "maximum_arc" TO "maximum_cc";

ALTER TABLE "player_signed_contracts" RENAME COLUMN "ai_demand_arc" TO "ai_demand_cc";

ALTER TABLE "payroll_claims" RENAME COLUMN "annual_salary_arc" TO "annual_salary_cc";

ALTER TABLE "payroll_claims" RENAME COLUMN "due_arc" TO "due_cc";

ALTER TABLE "payroll_allocations" RENAME COLUMN "planned_arc" TO "planned_cc";

CREATE VIEW economic_open_holds AS
 SELECT h.*, h.amount_cc-COALESCE((SELECT SUM(r.amount_cc) FROM economic_hold_releases r WHERE r.hold_id=h.id),0) AS remaining_cc
 FROM economic_holds h;

CREATE VIEW economic_balances AS
 SELECT a.id,a.kind,a.owner_id,COALESCE((SELECT SUM(e.amount_cc) FROM economic_entries e WHERE e.account_id=a.id),0) AS balance_cc
 FROM economic_accounts a;

CREATE VIEW economic_available_balances AS
 SELECT b.*, COALESCE((SELECT SUM(h.remaining_cc) FROM economic_open_holds h WHERE h.account_id=b.id),0) AS reserved_cc,
 b.balance_cc-COALESCE((SELECT SUM(h.remaining_cc) FROM economic_open_holds h WHERE h.account_id=b.id),0) AS available_cc
 FROM economic_balances b;

CREATE VIEW payroll_allocation_paid AS
 SELECT a.id,a.run_id,a.claim_id,a.planned_cc,
 COALESCE((SELECT SUM(e.amount_cc) FROM payroll_payment_receipts p
 JOIN economic_entries e ON e.transaction_id=p.transaction_id
 WHERE p.allocation_id=a.id AND e.amount_cc>0
 AND NOT EXISTS(SELECT 1 FROM economic_transactions v WHERE v.reversal_of=p.transaction_id)),0) AS paid_cc,
 EXISTS(SELECT 1 FROM payroll_payment_receipts p JOIN economic_transactions v
 ON v.reversal_of=p.transaction_id WHERE p.allocation_id=a.id) AS reversed
 FROM payroll_allocations a;

CREATE VIEW payroll_claim_outstanding AS
 SELECT c.*,c.due_cc-COALESCE((SELECT SUM(a.paid_cc) FROM payroll_allocation_paid a WHERE a.claim_id=c.id),0) AS outstanding_cc
 FROM payroll_claims c;

CREATE VIEW economic_genesis_status AS
SELECT p.version, json_extract(p.rules_json,'$.genesisGeneration') AS generation,
 json_extract(p.rules_json,'$.rewardVersion') AS reward_version,
 json_extract(p.rules_json,'$.annualRewardsArc') AS annual_rewards_cc,
 json_extract(p.rules_json,'$.freeReserveArc') AS free_reserve_cc,
 c.posting_enabled,
 (SELECT COUNT(*) FROM json_each(p.club_opening_json) WHERE value>0) AS expected_funded_clubs,
 (SELECT COUNT(*) FROM economic_transactions t WHERE t.purpose='CLUB_OPENING' AND t.config_version=p.version) AS funded_clubs,
 CASE WHEN EXISTS(SELECT 1 FROM economic_holds h WHERE h.id='reward-budget:'||json_extract(p.rules_json,'$.genesisGeneration')||':1:'||json_extract(p.rules_json,'$.rewardVersion')
 AND h.source_id=h.id AND h.account_id='reserve' AND h.purpose='REWARD_BUDGET' AND h.config_version=p.version
 AND h.actor_id='reward-settlement-v1' AND h.amount_cc=json_extract(p.rules_json,'$.annualRewardsArc')) THEN 1 ELSE 0 END AS completed
FROM economic_control c JOIN economic_policy_versions p ON p.version=c.active_version
WHERE json_extract(p.rules_json,'$.genesisProtocol')=1;

CREATE VIEW player_contract_promotion_boundaries AS
 SELECT c.id AS contract_id,40 AS annual_salary_cc,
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
 FROM player_signed_contracts c WHERE c.annual_salary_cc<40;

CREATE VIEW player_contract_promotion_salary AS
 SELECT b.contract_id,b.annual_salary_cc FROM player_contract_promotion_boundaries b
 JOIN world_state w ON w.id=1 WHERE b.effective_season<=w.season_number;

CREATE TRIGGER world_cannot_delete BEFORE DELETE ON world_state
 BEGIN SELECT RAISE(ABORT,'world singleton cannot be deleted'); END;

CREATE TRIGGER player_market_values_insert AFTER INSERT ON generated_players
BEGIN
 INSERT INTO player_market_values(player_id) VALUES(NEW.id);
END;

CREATE TRIGGER player_market_values_inputs_changed AFTER UPDATE OF payload_json ON generated_players
WHEN json_extract(OLD.payload_json,'$.age') IS NOT json_extract(NEW.payload_json,'$.age')
 OR json_extract(OLD.payload_json,'$.career_status') IS NOT json_extract(NEW.payload_json,'$.career_status')
 OR json_extract(OLD.payload_json,'$.primary_position') IS NOT json_extract(NEW.payload_json,'$.primary_position')
 OR json_extract(OLD.payload_json,'$.secondary_positions') IS NOT json_extract(NEW.payload_json,'$.secondary_positions')
 OR json_extract(OLD.payload_json,'$.attributes') IS NOT json_extract(NEW.payload_json,'$.attributes')
BEGIN
 UPDATE player_market_values SET input_revision=input_revision+1,config_version=NULL,market_value_cc=NULL WHERE player_id=NEW.id;
END;

CREATE TRIGGER economic_policy_no_replace BEFORE INSERT ON economic_policy_versions
WHEN EXISTS(SELECT 1 FROM economic_policy_versions WHERE version=NEW.version)
BEGIN SELECT RAISE(ABORT,'economic policy immutable'); END;

CREATE TRIGGER economic_policy_no_update BEFORE UPDATE ON economic_policy_versions
BEGIN SELECT RAISE(ABORT,'economic policy immutable'); END;

CREATE TRIGGER economic_policy_no_delete BEFORE DELETE ON economic_policy_versions
BEGIN SELECT RAISE(ABORT,'economic policy immutable'); END;

CREATE TRIGGER economic_hold_guard BEFORE INSERT ON economic_holds
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM economic_holds WHERE id=NEW.id OR (purpose=NEW.purpose AND source_id=NEW.source_id AND account_id=NEW.account_id))
 THEN RAISE(ABORT,'economic duplicate hold') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM economic_control WHERE id=1 AND posting_enabled=1 AND active_version=NEW.config_version)
 THEN RAISE(ABORT,'economic posting disabled or stale policy') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM economic_available_balances WHERE id=NEW.account_id AND available_cc>=NEW.amount_cc
 AND ((NEW.purpose='REWARD_BUDGET' AND kind='PLATFORM_RESERVE') OR (NEW.purpose='COMMITMENT' AND kind='CLUB_TREASURY')))
 THEN RAISE(ABORT,'economic insufficient available funds') END;
END;

CREATE TRIGGER economic_hold_no_update BEFORE UPDATE ON economic_holds BEGIN SELECT RAISE(ABORT,'economic hold immutable'); END;

CREATE TRIGGER economic_hold_no_delete BEFORE DELETE ON economic_holds BEGIN SELECT RAISE(ABORT,'economic hold immutable'); END;

CREATE TRIGGER economic_release_guard BEFORE INSERT ON economic_hold_releases
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM economic_hold_releases WHERE id=NEW.id OR (NEW.transaction_id IS NOT NULL AND transaction_id=NEW.transaction_id))
 THEN RAISE(ABORT,'economic duplicate release') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM economic_control WHERE id=1 AND posting_enabled=1)
 OR NOT EXISTS(SELECT 1 FROM economic_open_holds h WHERE h.id=NEW.hold_id AND h.remaining_cc>=NEW.amount_cc)
 THEN RAISE(ABORT,'economic invalid release') END;
 SELECT CASE WHEN NEW.transaction_id IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM economic_transactions t JOIN economic_holds h ON h.id=t.hold_id JOIN json_each(t.lines_json) j
 WHERE t.id=NEW.transaction_id AND h.id=NEW.hold_id AND t.actor_id=NEW.actor_id
 AND json_extract(j.value,'$.accountId')=h.account_id AND json_extract(j.value,'$.amountArc')=-NEW.amount_cc)
 THEN RAISE(ABORT,'economic release not bound to posting') END;
END;

CREATE TRIGGER economic_release_no_update BEFORE UPDATE ON economic_hold_releases BEGIN SELECT RAISE(ABORT,'economic release immutable'); END;

CREATE TRIGGER economic_release_no_delete BEFORE DELETE ON economic_hold_releases BEGIN SELECT RAISE(ABORT,'economic release immutable'); END;

CREATE TRIGGER economic_world_reset_guard BEFORE UPDATE OF generation ON world_state
WHEN OLD.generation<>NEW.generation AND (EXISTS(SELECT 1 FROM economic_control) OR EXISTS(SELECT 1 FROM economic_transactions))
BEGIN SELECT RAISE(ABORT,'economic reset requires reconciled restart'); END;

CREATE TRIGGER economic_control_no_delete BEFORE DELETE ON economic_control BEGIN SELECT RAISE(ABORT,'economic control retained'); END;

CREATE TRIGGER economic_control_no_replace BEFORE INSERT ON economic_control
WHEN EXISTS(SELECT 1 FROM economic_control WHERE id=NEW.id)
BEGIN SELECT RAISE(ABORT,'economic control retained'); END;

CREATE TRIGGER economic_transaction_guard BEFORE INSERT ON economic_transactions
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM economic_transactions WHERE id=NEW.id OR business_key=NEW.business_key
 OR (actor_kind=NEW.actor_kind AND actor_id=NEW.actor_id AND request_key=NEW.request_key)
 OR (NEW.reversal_of IS NOT NULL AND reversal_of=NEW.reversal_of)
 OR (NEW.purpose='GENESIS_RESERVE' AND purpose='GENESIS_RESERVE')
 OR (NEW.purpose='CLUB_OPENING' AND purpose='CLUB_OPENING' AND source_id=NEW.source_id))
 THEN RAISE(ABORT,'economic duplicate operation') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM economic_control WHERE id=1 AND posting_enabled=1 AND active_version=NEW.config_version)
 THEN RAISE(ABORT,'economic posting disabled or stale policy') END;
 SELECT CASE WHEN (CASE WHEN NEW.purpose IN ('MANDATE_TRADE','REVERSAL') THEN json_array_length(NEW.lines_json) NOT BETWEEN 2 AND 3 ELSE json_array_length(NEW.lines_json)<>2 END)
 OR EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j WHERE j.type<>'object'
 OR json_type(j.value,'$.accountId') IS NOT 'text'
 OR json_type(j.value,'$.amountArc') IS NOT 'integer'
 OR json_extract(j.value,'$.amountArc') NOT BETWEEN -1000000000000 AND 1000000000000
 OR json_extract(j.value,'$.amountArc')=0
 OR (SELECT COUNT(*) FROM json_each(j.value))<>2
 OR NOT EXISTS(SELECT 1 FROM economic_accounts a WHERE a.id=json_extract(j.value,'$.accountId')))
 THEN RAISE(ABORT,'economic invalid entries') END;
 SELECT CASE WHEN (SELECT COUNT(DISTINCT json_extract(value,'$.accountId')) FROM json_each(NEW.lines_json))<>json_array_length(NEW.lines_json)
 OR (SELECT SUM(json_extract(value,'$.amountArc')) FROM json_each(NEW.lines_json))<>0
 THEN RAISE(ABORT,'economic unbalanced entries') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j JOIN economic_balances b
 ON b.id=json_extract(j.value,'$.accountId')
 WHERE b.balance_cc+json_extract(j.value,'$.amountArc') NOT BETWEEN
 CASE WHEN b.kind='ISSUANCE_CONTROL' THEN -1000000000000 ELSE 0 END
 AND CASE WHEN b.kind='ISSUANCE_CONTROL' THEN 0 ELSE 1000000000000 END)
 THEN RAISE(ABORT,'economic insufficient funds or balance limit') END;
 SELECT CASE WHEN NEW.hold_id IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM economic_open_holds h JOIN json_each(NEW.lines_json) j
 WHERE h.id=NEW.hold_id AND h.config_version=NEW.config_version
 AND h.account_id=json_extract(j.value,'$.accountId') AND json_extract(j.value,'$.amountArc')<0
 AND h.remaining_cc>=-json_extract(j.value,'$.amountArc')
 AND ((h.purpose='REWARD_BUDGET' AND NEW.purpose='REWARD') OR (h.purpose='COMMITMENT' AND NEW.purpose IN ('PAYROLL_AI','PAYROLL_HUMAN','SPORTING_TRANSFER'))))
 THEN RAISE(ABORT,'economic invalid hold consumption') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j JOIN economic_available_balances b
 ON b.id=json_extract(j.value,'$.accountId') WHERE b.kind<>'ISSUANCE_CONTROL' AND json_extract(j.value,'$.amountArc')<0
 AND b.available_cc+json_extract(j.value,'$.amountArc')+
 CASE WHEN EXISTS(SELECT 1 FROM economic_holds h WHERE h.id=NEW.hold_id AND h.account_id=b.id)
 THEN -json_extract(j.value,'$.amountArc') ELSE 0 END<0)
 THEN RAISE(ABORT,'economic insufficient funds or reserved funds') END;
 -- Only approved route shapes; domain adapters must supply their own authority,
 -- certificate/ownership/entitlement predicates in the same batch.
 SELECT CASE WHEN NEW.purpose NOT IN ('REVERSAL','MANDATE_TRADE') AND NOT EXISTS(
 SELECT 1 FROM json_each(NEW.lines_json) d JOIN economic_accounts da ON da.id=json_extract(d.value,'$.accountId'),
 json_each(NEW.lines_json) c JOIN economic_accounts ca ON ca.id=json_extract(c.value,'$.accountId')
 WHERE json_extract(d.value,'$.amountArc')<0 AND json_extract(c.value,'$.amountArc')>0 AND (
 (NEW.purpose IN ('GENESIS_RESERVE','ISSUE_RESERVE') AND da.kind='ISSUANCE_CONTROL' AND ca.kind='PLATFORM_RESERVE') OR
 (NEW.purpose='RETIRE_RESERVE' AND da.kind='PLATFORM_RESERVE' AND ca.kind='ISSUANCE_CONTROL') OR
 (NEW.purpose IN ('CLUB_OPENING','REWARD','CAPITAL_PURCHASE') AND da.kind='PLATFORM_RESERVE' AND ca.kind='CLUB_TREASURY') OR
 (NEW.purpose='PAYROLL_HUMAN' AND da.kind='CLUB_TREASURY' AND ca.kind='USER_WALLET') OR
 (NEW.purpose='PAYROLL_AI' AND da.kind='CLUB_TREASURY' AND ca.kind='PLATFORM_RESERVE') OR
 (NEW.purpose IN ('YOUTH_PURCHASE','PRIMARY_MANDATE_PURCHASE') AND da.kind='USER_WALLET' AND ca.kind='PLATFORM_RESERVE') OR
 (NEW.purpose='SPORTING_TRANSFER' AND da.kind='CLUB_TREASURY' AND ca.kind='CLUB_TREASURY') OR
 (NEW.purpose='ARC_ACQUISITION' AND da.kind='PLATFORM_RESERVE' AND ca.kind='USER_WALLET')))
 THEN RAISE(ABORT,'economic invalid route') END;
 -- Only the explicit future ARC mandate trade may split a wallet debit into
 -- seller and reserve legs; no generic P2P and no ARC club-license purchase.
 -- Actual fee calculation, mandate ownership and approval remain domain guards.
 SELECT CASE WHEN NEW.purpose='MANDATE_TRADE' AND (
 (SELECT COUNT(*) FROM json_each(NEW.lines_json) j JOIN economic_accounts a ON a.id=json_extract(j.value,'$.accountId') WHERE a.kind='USER_WALLET' AND json_extract(j.value,'$.amountArc')<0)<>1 OR
 (SELECT COUNT(*) FROM json_each(NEW.lines_json) j JOIN economic_accounts a ON a.id=json_extract(j.value,'$.accountId') WHERE a.kind='USER_WALLET' AND json_extract(j.value,'$.amountArc')>0)<>1 OR
 (SELECT COUNT(*) FROM json_each(NEW.lines_json) j JOIN economic_accounts a ON a.id=json_extract(j.value,'$.accountId') WHERE a.kind='PLATFORM_RESERVE' AND json_extract(j.value,'$.amountArc')>0)<>json_array_length(NEW.lines_json)-2)
 THEN RAISE(ABORT,'economic invalid mandate trade route') END;
 SELECT CASE WHEN NEW.purpose='GENESIS_RESERVE' AND
 (SELECT MAX(json_extract(value,'$.amountArc')) FROM json_each(NEW.lines_json))<>
 (SELECT genesis_reserve_cc FROM economic_policy_versions WHERE version=NEW.config_version)
 THEN RAISE(ABORT,'economic invalid genesis') END;
 SELECT CASE WHEN NEW.purpose='CLUB_OPENING' AND NOT EXISTS(
 SELECT 1 FROM json_each(NEW.lines_json) j JOIN economic_accounts a ON a.id=json_extract(j.value,'$.accountId')
 JOIN economic_policy_versions p ON p.version=NEW.config_version
 JOIN json_each(p.club_opening_json) seed ON seed.key=a.owner_id
 WHERE a.kind='CLUB_TREASURY' AND a.owner_id=NEW.source_id AND seed.type='integer'
 AND seed.value=json_extract(j.value,'$.amountArc') AND seed.value>0)
 THEN RAISE(ABORT,'economic invalid opening capital') END;
 SELECT CASE WHEN EXISTS(
 SELECT 1 FROM json_each(NEW.lines_json) j JOIN economic_balances b ON b.id=json_extract(j.value,'$.accountId')
 WHERE b.kind='ISSUANCE_CONTROL' AND json_extract(j.value,'$.amountArc')<0
 AND -(b.balance_cc+json_extract(j.value,'$.amountArc'))>
 (SELECT issuance_limit_cc FROM economic_policy_versions WHERE version=NEW.config_version))
 THEN RAISE(ABORT,'economic issuance ceiling') END;
 SELECT CASE WHEN NEW.purpose='REVERSAL' AND (
 NOT EXISTS(SELECT 1 FROM economic_transactions t WHERE t.id=NEW.reversal_of AND t.purpose<>'REVERSAL' AND json_array_length(t.lines_json)=json_array_length(NEW.lines_json))
 OR EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j WHERE NOT EXISTS(
 SELECT 1 FROM economic_entries e WHERE e.transaction_id=NEW.reversal_of
 AND e.account_id=json_extract(j.value,'$.accountId') AND e.amount_cc=-json_extract(j.value,'$.amountArc'))))
 THEN RAISE(ABORT,'economic invalid reversal') END;
END;

CREATE TRIGGER economic_entries_insert_guard BEFORE INSERT ON economic_entries
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM economic_entries WHERE transaction_id=NEW.transaction_id
 AND (line_no=NEW.line_no OR account_id=NEW.account_id))
 OR NOT EXISTS(SELECT 1 FROM economic_transactions t JOIN json_each(t.lines_json) j
 WHERE t.id=NEW.transaction_id AND j.key=NEW.line_no
 AND json_extract(j.value,'$.accountId')=NEW.account_id
 AND json_extract(j.value,'$.amountArc')=NEW.amount_cc)
 THEN RAISE(ABORT,'economic entry not in sealed envelope') END;
END;

CREATE TRIGGER economic_materialize_entries AFTER INSERT ON economic_transactions
BEGIN
 INSERT INTO economic_entries(transaction_id,line_no,account_id,amount_cc)
 SELECT NEW.id,j.key,json_extract(j.value,'$.accountId'),json_extract(j.value,'$.amountArc')
 FROM json_each(NEW.lines_json) j;
 INSERT INTO economic_hold_releases(id,hold_id,amount_cc,transaction_id,actor_id,created_at)
 SELECT 'post:'||NEW.id,NEW.hold_id,-e.amount_cc,NEW.id,NEW.actor_id,NEW.occurred_at
 FROM economic_entries e JOIN economic_holds h ON h.id=NEW.hold_id AND h.account_id=e.account_id WHERE e.transaction_id=NEW.id;
END;

CREATE TRIGGER economic_transaction_no_update BEFORE UPDATE ON economic_transactions
BEGIN SELECT RAISE(ABORT,'economic transaction immutable'); END;

CREATE TRIGGER economic_transaction_no_delete BEFORE DELETE ON economic_transactions
BEGIN SELECT RAISE(ABORT,'economic transaction immutable'); END;

CREATE TRIGGER economic_entry_no_update BEFORE UPDATE ON economic_entries
BEGIN SELECT RAISE(ABORT,'economic entry immutable'); END;

CREATE TRIGGER economic_entry_no_delete BEFORE DELETE ON economic_entries
BEGIN SELECT RAISE(ABORT,'economic entry immutable'); END;

CREATE TRIGGER player_signed_contracts_insert_guard BEFORE INSERT ON player_signed_contracts
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM world_state WHERE id=1 AND generation=NEW.world_generation)
  OR EXISTS(SELECT 1 FROM player_signed_contracts c WHERE c.id=NEW.id OR c.signing_key=NEW.signing_key)
  OR NEW.closed_tick IS NOT NULL OR EXISTS(
   SELECT 1 FROM player_signed_contracts c WHERE c.player_id=NEW.player_id
    AND (c.closed_tick IS NULL OR c.closed_tick>NEW.start_tick))
  OR (NEW.signed_mandate_id IS NULL AND EXISTS(
   SELECT 1 FROM player_agent_mandates m WHERE m.player_id=NEW.player_id AND m.end_tick IS NULL))
  OR (NEW.signed_mandate_id IS NOT NULL AND NOT EXISTS(
   SELECT 1 FROM player_agent_mandates m WHERE m.id=NEW.signed_mandate_id
    AND m.player_id=NEW.player_id AND m.end_tick IS NULL AND m.start_tick<=NEW.start_tick))
  THEN RAISE(ABORT,'invalid contract interval or mandate') END;
END;

CREATE TRIGGER player_signed_contracts_close_only BEFORE UPDATE ON player_signed_contracts
BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.player_id IS NOT OLD.player_id
  OR NEW.world_generation IS NOT OLD.world_generation OR NEW.club_key IS NOT OLD.club_key
  OR NEW.signed_at_ms IS NOT OLD.signed_at_ms OR NEW.start_tick IS NOT OLD.start_tick
  OR NEW.duration_seasons IS NOT OLD.duration_seasons OR NEW.scheduled_end_tick IS NOT OLD.scheduled_end_tick
  OR NEW.annual_salary_cc IS NOT OLD.annual_salary_cc OR NEW.minimum_cc IS NOT OLD.minimum_cc
  OR NEW.reference_cc IS NOT OLD.reference_cc OR NEW.maximum_cc IS NOT OLD.maximum_cc
  OR NEW.policy_version IS NOT OLD.policy_version OR NEW.signed_mandate_id IS NOT OLD.signed_mandate_id
  OR NEW.ai_demand_cc IS NOT OLD.ai_demand_cc
  OR NEW.signing_key IS NOT OLD.signing_key OR OLD.closed_tick IS NOT NULL OR NEW.closed_tick IS NULL
  THEN RAISE(ABORT,'immutable contract history') END;
END;

CREATE TRIGGER player_signed_contracts_no_delete BEFORE DELETE ON player_signed_contracts
 BEGIN SELECT RAISE(ABORT,'immutable contract history'); END;

CREATE TRIGGER player_contract_generation_guard BEFORE UPDATE OF generation ON world_state
WHEN OLD.generation<>NEW.generation AND
 (EXISTS(SELECT 1 FROM player_signed_contracts) OR EXISTS(SELECT 1 FROM player_agent_mandates))
 BEGIN SELECT RAISE(ABORT,'contract reset requires reviewed procedure'); END;

CREATE TRIGGER opening_world_run_insert_guard BEFORE INSERT ON opening_world_runs
WHEN NEW.batch_index<>256
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM world_state WHERE id=1 AND generation=NEW.world_generation AND revision=0 AND season_number=0 AND day=0 AND phase='unstarted')
 OR COALESCE((SELECT seq FROM sqlite_sequence WHERE name='generated_players'),0)<>NEW.after_high_water
 THEN RAISE(ABORT,'opening world changed or sequence mismatch') END;
 SELECT CASE WHEN NEW.batch_index=-1 AND (
  json_extract(NEW.payload_json,'$.runKey') IS NOT NEW.run_key OR json_extract(NEW.payload_json,'$.worldGeneration') IS NOT NEW.world_generation
  OR json_extract(NEW.payload_json,'$.worldRevision') IS NOT 0 OR json_extract(NEW.payload_json,'$.slotCount') IS NOT 6400
  OR json_extract(NEW.payload_json,'$.batchSize') IS NOT 25 OR json_extract(NEW.payload_json,'$.initialHighWater') IS NOT NEW.before_high_water
  OR json_extract(NEW.payload_json,'$.schema') IS NOT 'opening-persistence-v2'
  OR json_type(NEW.payload_json,'$.batchIntentHashes') IS NOT 'array' OR json_array_length(NEW.payload_json,'$.batchIntentHashes')<>256
  OR EXISTS(SELECT 1 FROM json_each(NEW.payload_json,'$.batchIntentHashes') WHERE type<>'text' OR length(value)<>64 OR value GLOB '*[^0-9a-f]*')
  OR json_type(NEW.payload_json,'$.contractClubs') IS NOT 'array' OR json_array_length(NEW.payload_json,'$.contractClubs')<>256
  OR (SELECT COUNT(DISTINCT value) FROM json_each(NEW.payload_json,'$.contractClubs'))<>256
  OR EXISTS(SELECT 1 FROM json_each(NEW.payload_json,'$.contractClubs') WHERE type<>'text' OR length(value)=0)
  OR json_type(NEW.payload_json,'$.contractTerms') IS NOT 'array' OR json_array_length(NEW.payload_json,'$.contractTerms')<>6400
  OR EXISTS(SELECT 1 FROM json_each(NEW.payload_json,'$.contractTerms') WHERE type<>'integer' OR value NOT BETWEEN 1 AND 3)
  OR EXISTS(SELECT 1 FROM club_license_state l JOIN json_each(NEW.payload_json,'$.contractClubs') c ON c.value=l.club_key WHERE l.account_id IS NOT NULL)
  OR json_type(NEW.payload_json,'$.baseline') IS NOT 'array'
  OR json_array_length(NEW.payload_json,'$.baseline')<>(SELECT COUNT(*) FROM generated_players)
  OR EXISTS(SELECT 1 FROM player_signed_contracts) OR EXISTS(SELECT 1 FROM player_agent_mandates)
  OR EXISTS(SELECT 1 FROM seasons) OR EXISTS(SELECT 1 FROM season_archives) OR EXISTS(SELECT 1 FROM match_lineup_result_receipts)
 ) THEN RAISE(ABORT,'invalid opening root') END;
 SELECT CASE WHEN NEW.batch_index BETWEEN 0 AND 255 AND (
  NOT EXISTS(SELECT 1 FROM opening_world_runs WHERE run_key=NEW.run_key AND world_generation=NEW.world_generation AND batch_index=-1)
  OR NEW.batch_index<>(SELECT COUNT(*) FROM opening_world_runs WHERE run_key=NEW.run_key AND batch_index BETWEEN 0 AND 255)
  OR NEW.before_high_water IS NOT (SELECT after_high_water FROM opening_world_runs WHERE run_key=NEW.run_key AND batch_index=NEW.batch_index-1)
  OR json_extract(NEW.payload_json,'$.runKey') IS NOT NEW.run_key OR json_extract(NEW.payload_json,'$.index') IS NOT NEW.batch_index
  OR json_extract(NEW.payload_json,'$.requestHash') IS NOT NEW.request_hash
  OR json_extract(NEW.payload_json,'$.beforeHighWater') IS NOT NEW.before_high_water OR json_extract(NEW.payload_json,'$.afterHighWater') IS NOT NEW.after_high_water
  OR json_type(NEW.payload_json,'$.entries') IS NOT 'array' OR json_array_length(NEW.payload_json,'$.entries')<>25
  OR (SELECT COUNT(DISTINCT json_extract(value,'$.playerId')) FROM json_each(NEW.payload_json,'$.entries'))<>25
  OR (SELECT COUNT(DISTINCT json_extract(value,'$.slotKey')) FROM json_each(NEW.payload_json,'$.entries'))<>25
  OR EXISTS(SELECT 1 FROM json_each(NEW.payload_json,'$.entries') j JOIN opening_world_runs root ON root.run_key=NEW.run_key AND root.batch_index=-1
   WHERE json_extract(j.value,'$.slotKey') IS NOT (json_extract(root.payload_json,'$.contractClubs['||NEW.batch_index||']')||'/'||printf('%03d',CAST(j.key AS INTEGER)+1)))
  OR EXISTS(SELECT 1 FROM json_each(NEW.payload_json,'$.entries') j WHERE json_type(j.value,'$.playerId') IS NOT 'integer' OR json_type(j.value,'$.slotKey') IS NOT 'text'
    OR json_type(j.value,'$.fingerprint') IS NOT 'text' OR length(json_extract(j.value,'$.fingerprint'))<>64 OR json_extract(j.value,'$.fingerprint') GLOB '*[^0-9a-f]*'
    OR COALESCE(json_extract(j.value,'$.kind'),'') NOT IN ('reuse','generate')
    OR NOT EXISTS(SELECT 1 FROM generated_players p WHERE p.id=json_extract(j.value,'$.playerId'))
    OR (json_extract(j.value,'$.kind')='generate' AND (json_extract(j.value,'$.playerId')<=NEW.before_high_water OR json_extract(j.value,'$.playerId')>NEW.after_high_water))
    OR (json_extract(j.value,'$.kind')='reuse' AND NOT EXISTS(SELECT 1 FROM opening_world_runs root,json_each(root.payload_json,'$.baseline') b WHERE root.run_key=NEW.run_key AND root.batch_index=-1 AND json_extract(b.value,'$.id')=json_extract(j.value,'$.playerId') AND json_extract(b.value,'$.fingerprint')=json_extract(j.value,'$.fingerprint'))))
  OR (SELECT COUNT(*) FROM json_each(NEW.payload_json,'$.entries') WHERE json_extract(value,'$.kind')='generate')<>NEW.after_high_water-NEW.before_high_water
  OR EXISTS(SELECT 1 FROM opening_world_runs old,json_each(old.payload_json,'$.entries') o,json_each(NEW.payload_json,'$.entries') n WHERE old.run_key=NEW.run_key AND old.batch_index BETWEEN 0 AND 255 AND (json_extract(o.value,'$.playerId')=json_extract(n.value,'$.playerId') OR json_extract(o.value,'$.slotKey')=json_extract(n.value,'$.slotKey')))
  OR (NEW.draft_id IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM player_generation_drafts d WHERE d.id=NEW.draft_id AND d.status='committed' AND d.world_generation=NEW.world_generation AND d.season_number=0 AND d.count=NEW.after_high_water-NEW.before_high_water)
   OR (SELECT COUNT(*) FROM generated_players p WHERE p.batch_id=NEW.draft_id AND p.world_generation=NEW.world_generation AND p.id>NEW.before_high_water AND p.id<=NEW.after_high_water)<>NEW.after_high_water-NEW.before_high_water))
 ) THEN RAISE(ABORT,'invalid opening batch receipt') END;
END;

CREATE TRIGGER opening_world_run_no_update BEFORE UPDATE ON opening_world_runs BEGIN SELECT RAISE(ABORT,'immutable opening journal'); END;

CREATE TRIGGER opening_world_run_no_delete BEFORE DELETE ON opening_world_runs BEGIN SELECT RAISE(ABORT,'immutable opening journal'); END;

CREATE TRIGGER opening_world_block_clock BEFORE UPDATE ON world_state
WHEN EXISTS(SELECT 1 FROM opening_world_staging)
 AND (NEW.generation IS NOT OLD.generation OR NEW.revision IS NOT OLD.revision OR NEW.season_number IS NOT OLD.season_number OR NEW.day IS NOT OLD.day OR NEW.phase IS NOT OLD.phase)
 AND NOT (NEW.generation=OLD.generation AND NEW.season_number=0 AND NEW.day=0 AND NEW.phase='unstarted'
  AND NEW.revision=OLD.revision+1 AND NEW.revision=(SELECT COUNT(*) FROM player_signed_contracts WHERE world_generation=OLD.generation)
  AND EXISTS(SELECT 1 FROM admin_operations a JOIN opening_world_staging root ON root.world_generation=a.generation
   JOIN player_signed_contracts c ON c.player_id=json_extract(a.outcome_json,'$.contract.playerId') AND c.world_generation=a.generation
   WHERE a.command='sign-opening-slot-v1' AND a.expected_revision=OLD.revision AND a.resulting_revision=NEW.revision
    AND json_extract(a.outcome_json,'$.openingRunKey')=root.run_key AND c.club_key=json_extract(a.outcome_json,'$.contract.clubKey')
    AND c.duration_seasons=json_extract(a.outcome_json,'$.contract.durationSeasons') AND c.annual_salary_cc=json_extract(a.outcome_json,'$.contract.annualSalaryArc')))
BEGIN SELECT RAISE(ABORT,'opening world staging lock'); END;

CREATE TRIGGER opening_world_block_other_generation BEFORE INSERT ON generated_players
WHEN EXISTS(SELECT 1 FROM opening_world_staging)
 AND NOT EXISTS(
  SELECT 1 FROM player_generation_drafts d JOIN opening_world_runs r ON r.run_key=json_extract(d.options_json,'$.runKey') AND r.batch_index=-1
   JOIN world_state w ON w.generation=r.world_generation AND w.id=1
  WHERE d.id=NEW.batch_id AND d.status='committed' AND d.world_generation=r.world_generation AND NEW.world_generation=r.world_generation
   AND d.season_number=0 AND NEW.entry_season=0 AND json_extract(d.options_json,'$.mode')='opening-world-internal'
   AND json_extract(d.options_json,'$.index')=(SELECT COUNT(*) FROM opening_world_runs b WHERE b.run_key=r.run_key AND b.batch_index BETWEEN 0 AND 255)
   AND json_extract(d.options_json,'$.index') BETWEEN 0 AND 255
   AND NOT EXISTS(SELECT 1 FROM opening_world_runs b WHERE b.draft_id=d.id)
 )
BEGIN SELECT RAISE(ABORT,'opening world staging lock'); END;

CREATE TRIGGER opening_world_block_player_update BEFORE UPDATE ON generated_players
WHEN EXISTS(SELECT 1 FROM opening_world_staging)
BEGIN SELECT RAISE(ABORT,'opening world staging lock'); END;

CREATE TRIGGER opening_world_block_player_delete BEFORE DELETE ON generated_players
WHEN EXISTS(SELECT 1 FROM opening_world_staging)
BEGIN SELECT RAISE(ABORT,'opening world staging lock'); END;

CREATE TRIGGER opening_world_block_contract_insert BEFORE INSERT ON player_signed_contracts
WHEN EXISTS(SELECT 1 FROM opening_world_staging)
 AND NOT EXISTS(
  SELECT 1 FROM opening_world_staging root JOIN opening_world_contract_slots s ON s.run_key=root.run_key
   JOIN world_state w ON w.id=1 AND w.generation=root.world_generation
   JOIN admin_operations a ON a.generation=w.generation AND a.command='sign-opening-slot-v1' AND a.expected_revision=w.revision AND a.resulting_revision=w.revision+1
  WHERE (SELECT COUNT(*) FROM opening_world_runs b WHERE b.run_key=root.run_key AND b.batch_index BETWEEN 0 AND 255)=256
   AND NEW.world_generation=root.world_generation AND s.player_id=NEW.player_id AND s.club_key=NEW.club_key AND s.duration_seasons=NEW.duration_seasons
   AND NEW.start_tick=0 AND NEW.signed_mandate_id IS NULL AND NEW.signing_key='initial:'||NEW.world_generation||':'||NEW.player_id
   AND NOT EXISTS(SELECT 1 FROM club_license_state l WHERE l.club_key=NEW.club_key AND l.account_id IS NOT NULL)
   AND w.revision=(SELECT COUNT(*) FROM player_signed_contracts WHERE world_generation=w.generation)
   AND json_extract(a.outcome_json,'$.openingRunKey')=root.run_key AND json_extract(a.outcome_json,'$.contract.playerId')=NEW.player_id
   AND json_extract(a.outcome_json,'$.contract.clubKey')=NEW.club_key AND json_extract(a.outcome_json,'$.contract.durationSeasons')=NEW.duration_seasons
   AND json_extract(a.outcome_json,'$.contract.annualSalaryArc')=NEW.annual_salary_cc)
BEGIN SELECT RAISE(ABORT,'opening world staging lock'); END;

CREATE TRIGGER opening_world_block_contract_update BEFORE UPDATE ON player_signed_contracts
WHEN EXISTS(SELECT 1 FROM opening_world_staging)
BEGIN SELECT RAISE(ABORT,'opening world staging lock'); END;

CREATE TRIGGER opening_world_publish_guard BEFORE INSERT ON opening_world_runs
WHEN NEW.batch_index=256
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM opening_world_staging root JOIN world_state w ON w.id=1 AND w.generation=root.world_generation
  JOIN admin_operations a ON a.generation=w.generation AND a.command='publish-opening-world-v1' AND a.expected_revision=w.revision AND a.resulting_revision=w.revision+1
  WHERE root.run_key=NEW.run_key AND root.world_generation=NEW.world_generation AND w.phase='unstarted' AND w.season_number=0 AND w.day=0 AND w.revision=6400
   AND a.request_hash=NEW.request_hash AND json_extract(a.outcome_json,'$.openingRunKey')=root.run_key
   AND json_extract(NEW.payload_json,'$.schema')='opening-publication-v1' AND json_extract(NEW.payload_json,'$.runKey')=root.run_key
   AND NEW.before_high_water=(SELECT after_high_water FROM opening_world_runs WHERE run_key=root.run_key AND batch_index=255)
   AND NEW.after_high_water=COALESCE((SELECT seq FROM sqlite_sequence WHERE name='generated_players'),0)
   AND (SELECT COUNT(*) FROM opening_world_runs b WHERE b.run_key=root.run_key AND b.batch_index BETWEEN 0 AND 255)=256
   AND (SELECT COUNT(*) FROM generated_players)=6400 AND NOT EXISTS(SELECT 1 FROM generated_players WHERE world_generation<>w.generation OR entry_season<>0)
   AND (SELECT COUNT(*) FROM player_signed_contracts)=6400 AND NOT EXISTS(SELECT 1 FROM player_agent_mandates)
   AND NOT EXISTS(SELECT 1 FROM opening_world_contract_slots s WHERE s.run_key=root.run_key AND NOT EXISTS(
     SELECT 1 FROM player_signed_contracts c WHERE c.player_id=s.player_id AND c.world_generation=s.world_generation AND c.club_key=s.club_key
       AND c.duration_seasons=s.duration_seasons AND c.start_tick=0 AND c.closed_tick IS NULL AND c.signed_mandate_id IS NULL))
   AND NOT EXISTS(SELECT 1 FROM club_license_state l JOIN json_each(root.payload_json,'$.contractClubs') c ON c.value=l.club_key WHERE l.account_id IS NOT NULL)
   AND EXISTS(SELECT 1 FROM economic_control c JOIN economic_policy_versions p ON p.version=c.active_version WHERE c.id=1 AND c.posting_enabled=1 AND json_extract(p.rules_json,'$.genesisGeneration')=w.generation))
 THEN RAISE(ABORT,'opening publication incomplete') END;
END;

CREATE TRIGGER opening_world_block_index_delete BEFORE DELETE ON player_market_values
WHEN EXISTS(SELECT 1 FROM opening_world_staging)
BEGIN SELECT RAISE(ABORT,'opening world staging lock'); END;

CREATE TRIGGER opening_world_block_index_update BEFORE UPDATE ON player_market_values
WHEN EXISTS(SELECT 1 FROM opening_world_staging)
 AND NOT (OLD.config_version IS NULL AND OLD.market_value_cc IS NULL AND OLD.input_revision=0
  AND NEW.player_id IS OLD.player_id AND NEW.input_revision=0 AND NEW.config_version IS NOT NULL
  AND EXISTS(SELECT 1 FROM generated_players p JOIN player_generation_drafts d ON d.id=p.batch_id
   JOIN opening_world_runs r ON r.run_key=json_extract(d.options_json,'$.runKey') AND r.batch_index=-1
   JOIN world_state w ON w.generation=r.world_generation AND w.id=1
   WHERE p.id=OLD.player_id AND p.world_generation=r.world_generation AND d.status='committed'
    AND d.world_generation=r.world_generation AND json_extract(d.options_json,'$.mode')='opening-world-internal'
    AND json_extract(d.options_json,'$.index')=(SELECT COUNT(*) FROM opening_world_runs b WHERE b.run_key=r.run_key AND b.batch_index BETWEEN 0 AND 255)
    AND NOT EXISTS(SELECT 1 FROM opening_world_runs b WHERE b.draft_id=d.id)))
BEGIN SELECT RAISE(ABORT,'opening world staging lock'); END;

CREATE TRIGGER season_admin_event_no_retroactive_update
BEFORE UPDATE ON season_admin_events
WHEN OLD.status='completed' OR NEW.season_number<>OLD.season_number
 OR NEW.event_id<>OLD.event_id OR NEW.kind<>OLD.kind OR NEW.scope<>OLD.scope
 OR NEW.created_at<>OLD.created_at
BEGIN SELECT RAISE(ABORT,'administrative event identity or completed event is immutable'); END;

CREATE TRIGGER season_admin_event_no_delete_completed
BEFORE DELETE ON season_admin_events
WHEN OLD.status='completed' AND NOT EXISTS (
 SELECT 1 FROM world_state w JOIN seasons s ON s.season_number=OLD.season_number
 WHERE w.id=1 AND w.phase='unstarted' AND w.season_number=0 AND w.day=0
 AND w.revision=0 AND w.generation<>s.generation
)
BEGIN SELECT RAISE(ABORT,'completed event cannot be deleted outside generation reset'); END;

CREATE TRIGGER reward_calendar_insert_guard BEFORE INSERT ON season_admin_events
WHEN NEW.kind='settle-rewards' AND NOT (
 NEW.event_id='rewards:'||NEW.scheduled_day AND NEW.scope='rewards-'||NEW.scheduled_day
 AND NEW.scheduled_day IN (28,56) AND NEW.event_order=7000 AND NEW.status='scheduled'
 AND EXISTS(SELECT 1 FROM world_state w WHERE w.id=1 AND w.season_number=NEW.season_number
  AND w.day=0 AND w.phase='preparing'
  AND EXISTS(SELECT 1 FROM economic_holds h WHERE h.id='reward-budget:'||w.generation||':'||w.season_number||':draft-5'
   AND h.account_id='reserve' AND h.purpose='REWARD_BUDGET')))
BEGIN SELECT RAISE(ABORT,'reward milestone enrollment invalid'); END;

CREATE TRIGGER reward_calendar_fixed BEFORE UPDATE ON season_admin_events
WHEN OLD.kind='settle-rewards' AND (NEW.scheduled_day<>OLD.scheduled_day OR NEW.event_order<>OLD.event_order)
BEGIN SELECT RAISE(ABORT,'reward milestone cannot move'); END;

CREATE TRIGGER reward_calendar_no_delete BEFORE DELETE ON season_admin_events
WHEN OLD.kind='settle-rewards' AND NOT EXISTS (
 SELECT 1 FROM world_state w JOIN seasons s ON s.season_number=OLD.season_number
 WHERE w.id=1 AND w.phase='unstarted' AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.generation<>s.generation)
BEGIN SELECT RAISE(ABORT,'reward milestone cannot be deleted'); END;

CREATE TRIGGER payroll_run_insert_guard BEFORE INSERT ON payroll_runs
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM payroll_runs r WHERE r.id=NEW.id OR
 (r.generation=NEW.generation AND r.club_key=NEW.club_key AND
 (r.season*56+r.day>=NEW.season*56+NEW.day OR NOT EXISTS(SELECT 1 FROM payroll_run_milestones x WHERE x.kind='completed' AND x.run_id=r.id))))
 OR EXISTS(SELECT 1 FROM payroll_allocation_paid a JOIN payroll_runs r ON r.id=a.run_id WHERE r.generation=NEW.generation AND r.club_key=NEW.club_key AND a.reversed<>0)
 OR NOT EXISTS(SELECT 1 FROM world_state w WHERE w.id=1 AND w.generation=NEW.generation
 AND w.season_number=NEW.season AND w.day=NEW.day AND w.revision=NEW.world_revision AND w.phase='active')
 THEN RAISE(ABORT,'invalid payroll run') END;
END;

CREATE TRIGGER payroll_allocation_insert_guard BEFORE INSERT ON payroll_allocations
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM payroll_allocations a WHERE a.id=NEW.id OR (a.run_id=NEW.run_id AND a.claim_id=NEW.claim_id))
 OR EXISTS(SELECT 1 FROM payroll_run_milestones WHERE kind='sealed' AND run_id=NEW.run_id)
 OR NOT EXISTS(SELECT 1 FROM payroll_runs r JOIN payroll_claim_outstanding c ON c.id=NEW.claim_id
 JOIN payroll_runs original ON original.id=c.run_id WHERE r.id=NEW.run_id
 AND r.generation=original.generation AND r.club_key=original.club_key
 AND original.season*56+original.day<=r.season*56+r.day
 AND c.outstanding_cc>0 AND NEW.planned_cc<=c.outstanding_cc)
 THEN RAISE(ABORT,'invalid payroll allocation') END;
END;

CREATE TRIGGER payroll_receipt_insert_guard BEFORE INSERT ON payroll_payment_receipts
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM payroll_payment_receipts WHERE transaction_id=NEW.transaction_id)
 OR NOT EXISTS(SELECT 1 FROM payroll_allocations a JOIN payroll_runs r ON r.id=a.run_id
 JOIN payroll_claims c ON c.id=a.claim_id JOIN payroll_allocation_paid p ON p.id=a.id
 JOIN payroll_run_milestones s ON s.run_id=r.id AND s.kind='sealed' JOIN economic_transactions t ON t.id=NEW.transaction_id
 JOIN economic_entries debit ON debit.transaction_id=t.id AND debit.account_id='club:'||r.club_key
 JOIN economic_entries credit ON credit.transaction_id=t.id AND credit.account_id=c.recipient_id
 WHERE a.id=NEW.allocation_id AND t.source_id=a.id AND t.generation=r.generation AND t.season=r.season AND t.day=r.day
 AND t.config_version=r.policy_version AND t.actor_kind='system' AND t.actor_id='payroll-settlement-v1'
 AND t.purpose=CASE WHEN c.mandate_id IS NULL THEN 'PAYROLL_AI' ELSE 'PAYROLL_HUMAN' END
 AND credit.amount_cc>0 AND debit.amount_cc=-credit.amount_cc
 AND p.reversed=0 AND p.paid_cc+credit.amount_cc<=a.planned_cc
 AND EXISTS(SELECT 1 FROM world_state w WHERE w.id=1 AND w.generation=r.generation AND w.season_number=r.season AND w.day=r.day AND w.revision=r.world_revision AND w.phase='active')
 AND NOT EXISTS(SELECT 1 FROM economic_transactions v WHERE v.reversal_of=t.id)
 AND NOT EXISTS(SELECT 1 FROM payroll_run_milestones x WHERE x.kind='completed' AND x.run_id=r.id))
 THEN RAISE(ABORT,'invalid payroll receipt') END;
END;

CREATE TRIGGER payroll_completion_insert_guard BEFORE INSERT ON payroll_run_milestones WHEN NEW.kind='completed'
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM payroll_run_milestones WHERE kind='completed' AND run_id=NEW.run_id)
 OR NOT EXISTS(SELECT 1 FROM payroll_run_milestones WHERE kind='sealed' AND run_id=NEW.run_id)
 OR NOT EXISTS(SELECT 1 FROM payroll_runs r JOIN world_state w ON w.id=1 AND w.generation=r.generation AND w.season_number=r.season AND w.day=r.day AND w.revision=r.world_revision AND w.phase='active' WHERE r.id=NEW.run_id)
 OR EXISTS(SELECT 1 FROM payroll_allocation_paid p WHERE p.run_id=NEW.run_id AND (p.paid_cc<>p.planned_cc OR p.reversed<>0))
 OR EXISTS(SELECT 1 FROM payroll_runs r JOIN economic_transactions t ON t.generation=r.generation AND t.season=r.season AND t.day=r.day
 JOIN economic_entries e ON e.transaction_id=t.id AND e.account_id='club:'||r.club_key AND e.amount_cc<0
 WHERE r.id=NEW.run_id AND t.purpose IN ('PAYROLL_AI','PAYROLL_HUMAN') AND NOT EXISTS(SELECT 1 FROM payroll_payment_receipts p WHERE p.transaction_id=t.id))
 THEN RAISE(ABORT,'incomplete payroll receipts') END;
END;

CREATE TRIGGER payroll_runs_no_update BEFORE UPDATE ON payroll_runs BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_runs_no_delete BEFORE DELETE ON payroll_runs BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_claims_no_update BEFORE UPDATE ON payroll_claims BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_claims_no_delete BEFORE DELETE ON payroll_claims BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_allocations_no_update BEFORE UPDATE ON payroll_allocations BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_allocations_no_delete BEFORE DELETE ON payroll_allocations BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_payment_receipts_no_update BEFORE UPDATE ON payroll_payment_receipts BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_payment_receipts_no_delete BEFORE DELETE ON payroll_payment_receipts BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_run_milestones_no_update BEFORE UPDATE ON payroll_run_milestones BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER payroll_run_milestones_no_delete BEFORE DELETE ON payroll_run_milestones BEGIN SELECT RAISE(ABORT,'immutable payroll evidence'); END;

CREATE TRIGGER economic_genesis_policy_pin BEFORE UPDATE OF active_version ON economic_control
WHEN OLD.active_version<>NEW.active_version AND
 (EXISTS(SELECT 1 FROM economic_genesis_status) OR EXISTS(SELECT 1 FROM economic_policy_versions WHERE version=NEW.active_version AND json_extract(rules_json,'$.genesisProtocol')=1))
BEGIN SELECT RAISE(ABORT,'economic genesis policy pinned'); END;

CREATE TRIGGER economic_genesis_post_guard BEFORE INSERT ON economic_transactions
WHEN EXISTS(SELECT 1 FROM economic_genesis_status)
BEGIN
 SELECT CASE WHEN NEW.purpose='ISSUE_RESERVE' OR
 (NEW.purpose='REVERSAL' AND EXISTS(SELECT 1 FROM economic_transactions t WHERE t.id=NEW.reversal_of AND t.purpose IN ('GENESIS_RESERVE','CLUB_OPENING')))
 OR (EXISTS(SELECT 1 FROM economic_genesis_status WHERE completed=0) AND (
 NEW.purpose NOT IN ('GENESIS_RESERVE','CLUB_OPENING') OR NEW.actor_kind<>'system' OR NEW.actor_id<>'economic-genesis-v1'
 OR NEW.request_key<>NEW.business_key OR NEW.generation IS NOT NULL OR NEW.hold_id IS NOT NULL
 OR (NEW.purpose='GENESIS_RESERVE' AND (NEW.business_key<>'economic-genesis:reserve' OR NEW.source_id<>'economic-genesis'))
 OR (NEW.purpose='CLUB_OPENING' AND (NEW.business_key<>'economic-genesis:club:'||NEW.source_id OR NOT EXISTS(SELECT 1 FROM economic_transactions WHERE purpose='GENESIS_RESERVE')))
 )) OR (EXISTS(SELECT 1 FROM economic_genesis_status WHERE completed=1) AND NEW.purpose IN ('GENESIS_RESERVE','CLUB_OPENING'))
 OR (NEW.purpose='REWARD' AND NOT EXISTS(SELECT 1 FROM economic_holds h WHERE h.id=NEW.hold_id AND h.purpose='REWARD_BUDGET' AND h.id='reward-budget:'||NEW.generation||':'||NEW.season||':'||(SELECT reward_version FROM economic_genesis_status)))
 THEN RAISE(ABORT,'economic genesis or reward guard') END;
END;

CREATE TRIGGER economic_genesis_reward_release_guard BEFORE INSERT ON economic_hold_releases
WHEN EXISTS(SELECT 1 FROM economic_genesis_status) AND EXISTS(SELECT 1 FROM economic_holds WHERE id=NEW.hold_id AND purpose='REWARD_BUDGET')
AND (NEW.transaction_id IS NULL OR NOT EXISTS(SELECT 1 FROM economic_transactions WHERE id=NEW.transaction_id AND purpose='REWARD' AND hold_id=NEW.hold_id))
BEGIN SELECT RAISE(ABORT,'economic reward budget release forbidden'); END;

CREATE TRIGGER economic_genesis_season_guard BEFORE UPDATE OF season_number,phase ON world_state
WHEN EXISTS(SELECT 1 FROM economic_genesis_status)
 AND NEW.phase IN ('preparing','active') AND (OLD.phase<>NEW.phase OR OLD.season_number<>NEW.season_number)
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM economic_genesis_status g JOIN economic_open_holds h
 ON h.id='reward-budget:'||NEW.generation||':'||NEW.season_number||':'||g.reward_version
 WHERE g.completed=1 AND g.posting_enabled=1 AND g.generation=NEW.generation AND h.remaining_cc=g.annual_rewards_cc)
 THEN RAISE(ABORT,'economic annual funding required') END;
END;

CREATE TRIGGER player_lifecycle_season_two BEFORE UPDATE OF season_number ON world_state
WHEN OLD.generation=NEW.generation AND OLD.season_number=1 AND OLD.phase='closed' AND OLD.day=56
 AND NEW.season_number=2 AND NEW.phase='preparing' AND NEW.day=0
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM seasons WHERE season_number=2 AND generation=OLD.generation)
  OR EXISTS(SELECT 1 FROM generated_players p WHERE p.entry_season<=1
   AND json_extract(p.payload_json,'$.career_status')='active'
   AND (json_type(p.payload_json,'$.age') IS NOT 'integer'
    OR json_extract(p.payload_json,'$.age') NOT BETWEEN 16 AND 39
    OR json_type(p.payload_json,'$.retirement_age') IS NOT 'integer'
    OR json_extract(p.payload_json,'$.retirement_age') NOT BETWEEN 33 AND 40
    OR json_extract(p.payload_json,'$.age')>=json_extract(p.payload_json,'$.retirement_age')))
  THEN RAISE(ABORT,'invalid player lifecycle source') END;
 -- Retirements take precedence over coincident expiry; no future wage entitlement.
 UPDATE player_signed_contracts SET closed_tick=MIN(56,scheduled_end_tick),
  close_reason=CASE WHEN EXISTS(SELECT 1 FROM generated_players p WHERE p.id=player_signed_contracts.player_id
   AND p.entry_season<=1 AND json_extract(p.payload_json,'$.career_status')='active'
   AND json_extract(p.payload_json,'$.age')+1>=json_extract(p.payload_json,'$.retirement_age'))
   THEN 'retirement' ELSE 'expiry' END
 WHERE world_generation=OLD.generation AND closed_tick IS NULL AND start_tick<56
  AND (scheduled_end_tick<=56 OR EXISTS(SELECT 1 FROM generated_players p WHERE p.id=player_signed_contracts.player_id
   AND p.entry_season<=1 AND json_extract(p.payload_json,'$.career_status')='active'
   AND json_extract(p.payload_json,'$.age')+1>=json_extract(p.payload_json,'$.retirement_age')));
 UPDATE player_agent_mandates SET end_tick=56
 WHERE world_generation=OLD.generation AND end_tick IS NULL AND start_tick<=56
  AND EXISTS(SELECT 1 FROM generated_players p WHERE p.id=player_agent_mandates.player_id
   AND p.entry_season<=1 AND json_extract(p.payload_json,'$.career_status')='active'
   AND json_extract(p.payload_json,'$.age')+1>=json_extract(p.payload_json,'$.retirement_age'));
 UPDATE generated_players SET payload_json=json_set(payload_json,
  '$.age',json_extract(payload_json,'$.age')+1,
  '$.career_status',CASE WHEN json_extract(payload_json,'$.age')+1>=json_extract(payload_json,'$.retirement_age')
   THEN 'retired' ELSE 'active' END)
 WHERE entry_season<=1 AND json_extract(payload_json,'$.career_status')='active';
 -- #763's existing trigger invalidates only the derived valuation index.
END;

CREATE TRIGGER economic_genesis_control_guard BEFORE INSERT ON economic_control
WHEN EXISTS(SELECT 1 FROM economic_policy_versions p WHERE p.version=NEW.active_version AND json_extract(p.rules_json,'$.genesisProtocol')=1)
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM economic_transactions) OR EXISTS(SELECT 1 FROM economic_holds)
 OR NOT EXISTS(SELECT 1 FROM economic_policy_versions p JOIN world_state w ON w.id=1
 WHERE p.version=NEW.active_version AND w.phase='unstarted' AND w.season_number=0 AND w.day=0 AND w.revision=0
 AND json_extract(p.rules_json,'$.genesisGeneration')=w.generation
 AND json_type(p.rules_json,'$.rewardVersion')='text' AND length(json_extract(p.rules_json,'$.rewardVersion'))>0
 AND json_type(p.rules_json,'$.annualRewardsArc')='integer' AND json_extract(p.rules_json,'$.annualRewardsArc')>0
 AND json_type(p.rules_json,'$.freeReserveArc')='integer' AND json_extract(p.rules_json,'$.freeReserveArc')>=0
 AND (SELECT COUNT(*) FROM json_each(p.club_opening_json))=320
 AND (SELECT COUNT(DISTINCT key) FROM json_each(p.club_opening_json))=320
 AND (SELECT COUNT(*) FROM economic_accounts WHERE kind='CLUB_TREASURY')=320
 AND NOT EXISTS(SELECT 1 FROM json_each(p.club_opening_json) j WHERE j.type<>'integer' OR j.value NOT BETWEEN 0 AND 1000000000000
 OR (j.value=0 AND j.key NOT IN (
   'BR-33','BR-34','BR-35','BR-36','BR-37','BR-38','BR-39','BR-40',
   'DE-33','DE-34','DE-35','DE-36','DE-37','DE-38','DE-39','DE-40',
   'ENG-33','ENG-34','ENG-35','ENG-36','ENG-37','ENG-38','ENG-39','ENG-40',
   'ES-33','ES-34','ES-35','ES-36','ES-37','ES-38','ES-39','ES-40',
   'FR-33','FR-34','FR-35','FR-36','FR-37','FR-38','FR-39','FR-40',
   'IT-33','IT-34','IT-35','IT-36','IT-37','IT-38','IT-39','IT-40',
   'NL-33','NL-34','NL-35','NL-36','NL-37','NL-38','NL-39','NL-40',
   'PT-33','PT-34','PT-35','PT-36','PT-37','PT-38','PT-39','PT-40'
 ))
 OR NOT EXISTS(SELECT 1 FROM economic_accounts a WHERE a.kind='CLUB_TREASURY' AND a.owner_id=j.key))
 AND (SELECT SUM(value) FROM json_each(p.club_opening_json))+json_extract(p.rules_json,'$.annualRewardsArc')+json_extract(p.rules_json,'$.freeReserveArc')=p.genesis_reserve_cc
 AND EXISTS(SELECT 1 FROM economic_accounts WHERE id='reserve') AND EXISTS(SELECT 1 FROM economic_accounts WHERE id='issuance'))
 THEN RAISE(ABORT,'economic invalid genesis root') END;
END;

CREATE TRIGGER economic_genesis_hold_guard BEFORE INSERT ON economic_holds
WHEN EXISTS(SELECT 1 FROM economic_genesis_status)
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM economic_genesis_status WHERE completed=0) AND
 (NEW.purpose<>'REWARD_BUDGET' OR NOT EXISTS(SELECT 1 FROM economic_genesis_status g JOIN economic_policy_versions p ON p.version=g.version
 JOIN world_state w ON w.id=1 WHERE g.funded_clubs=g.expected_funded_clubs AND w.phase='unstarted' AND w.generation=g.generation
 AND NEW.id='reward-budget:'||g.generation||':1:'||g.reward_version
 AND (SELECT COUNT(*) FROM economic_transactions)=1+g.expected_funded_clubs
 AND (SELECT balance_cc FROM economic_balances WHERE id='reserve')=g.free_reserve_cc+g.annual_rewards_cc
 AND (SELECT balance_cc FROM economic_balances WHERE id='issuance')=-p.genesis_reserve_cc
 AND NOT EXISTS(SELECT 1 FROM json_each(p.club_opening_json) j WHERE NOT EXISTS(SELECT 1 FROM economic_balances b WHERE b.id='club:'||j.key AND b.balance_cc=j.value))
 AND NOT EXISTS(SELECT 1 FROM economic_balances WHERE kind='USER_WALLET' AND balance_cc<>0)))
 THEN RAISE(ABORT,'economic genesis incomplete') END;
 SELECT CASE WHEN NEW.purpose='REWARD_BUDGET' AND NOT EXISTS(
 SELECT 1 FROM economic_genesis_status g JOIN world_state w ON w.id=1
 WHERE w.generation=g.generation AND NEW.config_version=g.version AND NEW.account_id='reserve'
 AND NEW.source_id=NEW.id AND NEW.actor_id='reward-settlement-v1' AND NEW.amount_cc=g.annual_rewards_cc
 AND w.phase IN ('unstarted','closed') AND NEW.id='reward-budget:'||w.generation||':'||(w.season_number+1)||':'||g.reward_version
 AND (w.season_number=0 OR EXISTS(SELECT 1 FROM economic_open_holds h WHERE h.id='reward-budget:'||w.generation||':'||w.season_number||':'||g.reward_version AND h.remaining_cc=0)))
 THEN RAISE(ABORT,'economic invalid annual reward hold') END;
END;

CREATE TRIGGER record_player_retirement_season AFTER UPDATE OF payload_json ON generated_players
WHEN json_extract(OLD.payload_json,'$.career_status')='active'
 AND json_extract(NEW.payload_json,'$.career_status')='retired'
 AND EXISTS(SELECT 1 FROM world_state WHERE id=1 AND phase='closed' AND day=56 AND season_number>0)
BEGIN
 INSERT INTO player_retirement_seasons(generation,player_id,last_active_season)
 SELECT generation,NEW.id,season_number FROM world_state WHERE id=1;
END;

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

CREATE TRIGGER payroll_claim_insert_guard BEFORE INSERT ON payroll_claims
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM payroll_claims c WHERE c.id=NEW.id OR
 (c.contract_id=NEW.contract_id AND c.from_tick<NEW.to_tick AND NEW.from_tick<c.to_tick))
 OR EXISTS(SELECT 1 FROM payroll_run_milestones WHERE kind='sealed' AND run_id=NEW.run_id)
 OR NOT EXISTS(SELECT 1 FROM payroll_runs r JOIN player_signed_contracts c ON c.id=NEW.contract_id
 WHERE r.id=NEW.run_id AND c.world_generation=r.generation AND c.club_key=r.club_key
 AND NEW.from_tick>=MAX(c.start_tick,(r.season-1)*56+r.day-28)
 AND NEW.to_tick<=MIN(COALESCE(c.closed_tick,c.scheduled_end_tick),(r.season-1)*56+r.day)
 AND NEW.annual_salary_cc=COALESCE((SELECT annual_salary_cc FROM player_contract_promotion_boundaries WHERE contract_id=c.id AND effective_season<=r.season),c.annual_salary_cc)
 AND NEW.due_cc=(NEW.annual_salary_cc*(NEW.to_tick-MAX(c.start_tick,(r.season-1)*56)))/56
 -(NEW.annual_salary_cc*(NEW.from_tick-MAX(c.start_tick,(r.season-1)*56)))/56
 AND ((NEW.mandate_id IS NULL AND NEW.recipient_id='reserve' AND NOT EXISTS(
 SELECT 1 FROM player_agent_mandates m WHERE m.player_id=c.player_id AND m.world_generation=r.generation
 AND m.start_tick<NEW.to_tick AND COALESCE(m.end_tick,NEW.to_tick)>NEW.from_tick AND COALESCE(m.end_tick,NEW.to_tick)>m.start_tick))
 OR EXISTS(SELECT 1 FROM player_agent_mandates m WHERE m.id=NEW.mandate_id
 AND m.player_id=c.player_id AND m.world_generation=r.generation
 AND m.start_tick<=NEW.from_tick AND COALESCE(m.end_tick,NEW.to_tick)>=NEW.to_tick
 AND NEW.recipient_id='user:'||m.account_id)))
 THEN RAISE(ABORT,'invalid payroll claim') END;
END;

CREATE TRIGGER payroll_seal_insert_guard BEFORE INSERT ON payroll_run_milestones WHEN NEW.kind='sealed'
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM payroll_run_milestones WHERE kind='sealed' AND run_id=NEW.run_id)
 OR NOT EXISTS(SELECT 1 FROM payroll_runs r JOIN world_state w ON w.id=1 AND w.generation=r.generation AND w.season_number=r.season AND w.day=r.day AND w.revision=r.world_revision AND w.phase='active' WHERE r.id=NEW.run_id)
 OR EXISTS(SELECT 1 FROM payroll_runs r JOIN player_signed_contracts c ON c.world_generation=r.generation AND c.club_key=r.club_key
 WHERE r.id=NEW.run_id AND MAX(c.start_tick,(r.season-1)*56+r.day-28)<MIN(COALESCE(c.closed_tick,c.scheduled_end_tick),(r.season-1)*56+r.day)
 AND COALESCE((SELECT SUM(p.due_cc) FROM payroll_claims p WHERE p.run_id=r.id AND p.contract_id=c.id),0)<>
 (COALESCE((SELECT annual_salary_cc FROM player_contract_promotion_boundaries WHERE contract_id=c.id AND effective_season<=r.season),c.annual_salary_cc)*(MIN(COALESCE(c.closed_tick,c.scheduled_end_tick),(r.season-1)*56+r.day)-MAX(c.start_tick,(r.season-1)*56)))/56
 -(COALESCE((SELECT annual_salary_cc FROM player_contract_promotion_boundaries WHERE contract_id=c.id AND effective_season<=r.season),c.annual_salary_cc)*(MAX(c.start_tick,(r.season-1)*56+r.day-28)-MAX(c.start_tick,(r.season-1)*56)))/56)
 OR EXISTS(SELECT 1 FROM payroll_runs r JOIN payroll_runs original ON original.generation=r.generation AND original.club_key=r.club_key
 JOIN payroll_claim_outstanding c ON c.run_id=original.id
 WHERE r.id=NEW.run_id AND original.season*56+original.day<=r.season*56+r.day
 AND c.outstanding_cc>0 AND NOT EXISTS(SELECT 1 FROM payroll_allocations a WHERE a.run_id=r.id AND a.claim_id=c.id))
 THEN RAISE(ABORT,'incomplete payroll allocation') END;
END;
