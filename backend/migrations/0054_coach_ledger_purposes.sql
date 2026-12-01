-- #855: offline CHECK-only ledger graph candidate; NOT authorized for remote use.
-- Run within one FK-enforced transaction. Existing route guards remain closed.
PRAGMA defer_foreign_keys=ON;
DROP TRIGGER "club_coach_successor_insert_guard";
DROP TRIGGER "club_coach_amendment_after_receipt_guard";
DROP TRIGGER "club_coach_amendment_after_guard";
DROP TRIGGER "club_coach_amendment_before_seal_guard";
DROP TRIGGER "club_coach_amendment_before_guard";
DROP TRIGGER "club_coach_amendment_cutoff_marker_guard";
DROP TRIGGER "club_coach_amendment_payday_guard";
DROP TRIGGER "club_coach_amendment_event_guard";
DROP TRIGGER "club_coach_financial_close_guard";
DROP TRIGGER "club_coach_termination_receipt_guard";
DROP TRIGGER "club_coach_natural_expiry_guard";
DROP TRIGGER "club_coach_boundary_event_guard";
DROP TRIGGER "club_coach_payday_receipt_guard";
DROP TRIGGER "club_coach_payday_seal_guard";
DROP TRIGGER "club_coach_settlements_no_delete";
DROP TRIGGER "club_coach_settlements_no_update";
DROP TRIGGER "club_coach_events_no_delete";
DROP TRIGGER "club_coach_events_no_update";
DROP TRIGGER "club_coach_contract_no_delete";
DROP TRIGGER "club_coach_contract_update_guard";
DROP TRIGGER "club_coach_contract_insert_guard";
DROP TRIGGER "payroll_seal_insert_guard";
DROP TRIGGER "player_lifecycle_qualified_season";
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
DROP TRIGGER "payroll_runs_no_delete";
DROP TRIGGER "payroll_runs_no_update";
DROP TRIGGER "payroll_completion_insert_guard";
DROP TRIGGER "payroll_receipt_insert_guard";
DROP TRIGGER "payroll_allocation_insert_guard";
DROP TRIGGER "payroll_run_insert_guard";
DROP TRIGGER "opening_world_block_clock";
DROP TRIGGER "player_contract_generation_guard";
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
DROP TRIGGER "world_cannot_delete";
DROP VIEW "club_coach_verified_terminations";
DROP VIEW "club_coach_verified_paydays";
DROP VIEW "economic_genesis_status";
DROP VIEW "payroll_claim_outstanding";
DROP VIEW "payroll_allocation_paid";
DROP VIEW "economic_available_balances";
DROP VIEW "economic_balances";
DROP VIEW "economic_open_holds";
CREATE TABLE "__coach_probe_economic_transactions" (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 business_key TEXT NOT NULL UNIQUE CHECK(length(business_key) BETWEEN 1 AND 240),
 request_key TEXT NOT NULL CHECK(length(request_key) BETWEEN 1 AND 160),
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64),
 purpose TEXT NOT NULL CHECK(purpose IN ('GENESIS_RESERVE','ISSUE_RESERVE','RETIRE_RESERVE','CLUB_OPENING','REWARD','PAYROLL_HUMAN','PAYROLL_AI','YOUTH_PURCHASE','PRIMARY_MANDATE_PURCHASE','SPORTING_TRANSFER','CAPITAL_PURCHASE','ARC_ACQUISITION','MANDATE_TRADE','REVERSAL','COACH_PAYROLL','COACH_DISMISSAL','COACH_RESIGNATION')),
 actor_kind TEXT NOT NULL CHECK(actor_kind IN ('user','admin','system')),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 160),
 config_version TEXT NOT NULL REFERENCES economic_policy_versions(version),
 source_id TEXT NOT NULL CHECK(length(source_id) BETWEEN 1 AND 240),
 generation TEXT CHECK(generation IS NULL OR length(generation)=36),
 season INTEGER CHECK(season IS NULL OR (typeof(season)='integer' AND season>=0)),
 day INTEGER CHECK(day IS NULL OR (typeof(day)='integer' AND day BETWEEN 0 AND 56)),
 occurred_at INTEGER NOT NULL CHECK(typeof(occurred_at)='integer' AND occurred_at>0),
 reversal_of TEXT UNIQUE REFERENCES "__coach_probe_economic_transactions"(id),
 hold_id TEXT REFERENCES economic_holds(id),
 lines_json TEXT NOT NULL CHECK(json_valid(lines_json) AND json_type(lines_json)='array'),
 UNIQUE(actor_kind,actor_id,request_key),
 CHECK((generation IS NULL AND season IS NULL AND day IS NULL) OR (generation IS NOT NULL AND season IS NOT NULL AND day IS NOT NULL)),
 CHECK((purpose='REVERSAL')=(reversal_of IS NOT NULL))
);
INSERT INTO "__coach_probe_economic_transactions" ("id","business_key","request_key","request_hash","purpose","actor_kind","actor_id","config_version","source_id","generation","season","day","occurred_at","reversal_of","hold_id","lines_json") SELECT "id","business_key","request_key","request_hash","purpose","actor_kind","actor_id","config_version","source_id","generation","season","day","occurred_at","reversal_of","hold_id","lines_json" FROM "economic_transactions";
CREATE TABLE "__coach_probe_economic_entries" (
 transaction_id TEXT NOT NULL REFERENCES "__coach_probe_economic_transactions"(id),
 line_no INTEGER NOT NULL CHECK(typeof(line_no)='integer' AND line_no BETWEEN 0 AND 15),
 account_id TEXT NOT NULL REFERENCES economic_accounts(id),
 "amount_cc" INTEGER NOT NULL CHECK(typeof("amount_cc")='integer' AND "amount_cc" BETWEEN -1000000000000 AND 1000000000000 AND "amount_cc"<>0),
 PRIMARY KEY(transaction_id,line_no),
 UNIQUE(transaction_id,account_id)
) WITHOUT ROWID;
INSERT INTO "__coach_probe_economic_entries" ("transaction_id","line_no","account_id","amount_cc") SELECT "transaction_id","line_no","account_id","amount_cc" FROM "economic_entries";
CREATE TABLE "__coach_probe_economic_hold_releases" (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id) BETWEEN 1 AND 240),
 hold_id TEXT NOT NULL REFERENCES economic_holds(id),
 "amount_cc" INTEGER NOT NULL CHECK(typeof("amount_cc")='integer' AND "amount_cc" BETWEEN 1 AND 1000000000000),
 transaction_id TEXT UNIQUE REFERENCES "__coach_probe_economic_transactions"(id),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 160),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0)
);
INSERT INTO "__coach_probe_economic_hold_releases" ("id","hold_id","amount_cc","transaction_id","actor_id","created_at") SELECT "id","hold_id","amount_cc","transaction_id","actor_id","created_at" FROM "economic_hold_releases";
CREATE TABLE "__coach_probe_payroll_payment_receipts" (
 transaction_id TEXT PRIMARY KEY NOT NULL REFERENCES "__coach_probe_economic_transactions"(id),
 allocation_id TEXT NOT NULL REFERENCES payroll_allocations(id)
);
INSERT INTO "__coach_probe_payroll_payment_receipts" ("transaction_id","allocation_id") SELECT "transaction_id","allocation_id" FROM "payroll_payment_receipts";
CREATE TABLE "__coach_probe_club_coach_settlements" (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id) BETWEEN 1 AND 160),
 contract_id TEXT NOT NULL REFERENCES club_coach_contracts(id),
 event_id TEXT REFERENCES club_coach_events(id),
 kind TEXT NOT NULL CHECK(kind IN ('payday','resignation','dismissal')),
 generation TEXT NOT NULL CHECK(length(generation)=36),
 season INTEGER NOT NULL CHECK(typeof(season)='integer' AND season>=0),
 day INTEGER NOT NULL CHECK(typeof(day)='integer' AND day BETWEEN 0 AND 56),
 recipient_account_id TEXT NOT NULL,
 amount_base INTEGER NOT NULL CHECK(typeof(amount_base)='integer' AND amount_base BETWEEN 0 AND 1000000000000),
 activity_cutoff_at INTEGER CHECK(activity_cutoff_at IS NULL OR (typeof(activity_cutoff_at)='integer' AND activity_cutoff_at>0)),
 inactive INTEGER CHECK(inactive IN (0,1)),
 transaction_id TEXT UNIQUE REFERENCES "__coach_probe_economic_transactions"(id),
 occurred_at INTEGER NOT NULL CHECK(typeof(occurred_at)='integer' AND occurred_at>0),
 CHECK((amount_base=0)=(transaction_id IS NULL)),
 CHECK((kind='payday')=(activity_cutoff_at IS NOT NULL)),
 CHECK((kind='payday')=(inactive IS NOT NULL)),
 CHECK(kind<>'payday' OR (season>=1 AND day IN (28,56))),
 CHECK(event_id IS NOT NULL)
);
INSERT INTO "__coach_probe_club_coach_settlements" ("id","contract_id","event_id","kind","generation","season","day","recipient_account_id","amount_base","activity_cutoff_at","inactive","transaction_id","occurred_at") SELECT "id","contract_id","event_id","kind","generation","season","day","recipient_account_id","amount_base","activity_cutoff_at","inactive","transaction_id","occurred_at" FROM "club_coach_settlements";
DROP TABLE "club_coach_settlements";
DROP TABLE "payroll_payment_receipts";
DROP TABLE "economic_hold_releases";
DROP TABLE "economic_entries";
DROP TABLE "economic_transactions";
ALTER TABLE "__coach_probe_economic_transactions" RENAME TO "economic_transactions";
ALTER TABLE "__coach_probe_economic_entries" RENAME TO "economic_entries";
ALTER TABLE "__coach_probe_economic_hold_releases" RENAME TO "economic_hold_releases";
ALTER TABLE "__coach_probe_payroll_payment_receipts" RENAME TO "payroll_payment_receipts";
ALTER TABLE "__coach_probe_club_coach_settlements" RENAME TO "club_coach_settlements";
CREATE UNIQUE INDEX club_coach_payday_once ON club_coach_settlements(contract_id,generation,season,day) WHERE kind='payday';
CREATE UNIQUE INDEX club_coach_termination_once ON club_coach_settlements(contract_id) WHERE kind IN ('resignation','dismissal');
CREATE UNIQUE INDEX economic_club_opening_once ON economic_transactions(source_id) WHERE purpose='CLUB_OPENING';
CREATE INDEX economic_entries_account ON economic_entries(account_id,transaction_id);
CREATE UNIQUE INDEX economic_genesis_once ON economic_transactions(purpose) WHERE purpose='GENESIS_RESERVE';
CREATE INDEX economic_releases_hold ON economic_hold_releases(hold_id);
CREATE INDEX economic_transactions_time ON economic_transactions(occurred_at,id);
CREATE INDEX payroll_receipts_allocation ON payroll_payment_receipts(allocation_id);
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
CREATE VIEW club_coach_verified_paydays AS
 SELECT r.id,r.contract_id,r.generation,r.season,r.day,r.event_id,r.transaction_id
 FROM club_coach_settlements r JOIN club_coach_events e ON e.id=r.event_id
 JOIN club_coach_contracts c ON c.id=r.contract_id
 WHERE r.kind='payday' AND e.kind='payday_sealed' AND e.contract_id=c.id
 AND e.generation=r.generation AND e.season=r.season AND e.day=r.day
 AND r.recipient_account_id=c.coach_id AND r.activity_cutoff_at=e.occurred_at
 AND r.inactive=json_extract(e.payload_json,'$.inactive')
 AND r.amount_base=json_extract(e.payload_json,'$.amountBase')
 AND ((r.amount_base=0 AND r.transaction_id IS NULL) OR EXISTS(
  SELECT 1 FROM economic_transactions t WHERE t.id=r.transaction_id
  AND t.purpose='COACH_PAYROLL' AND t.source_id=r.id AND t.generation=r.generation
  AND t.season=r.season AND t.day=r.day AND t.occurred_at=r.occurred_at
  AND json_array_length(t.lines_json)=2
  AND EXISTS(SELECT 1 FROM json_each(t.lines_json) j
   WHERE json_extract(j.value,'$.accountId')='club:'||c.club_key
   AND COALESCE(json_extract(j.value,'$.amountCc'),json_extract(j.value,'$.amountArc'))=-r.amount_base)
  AND EXISTS(SELECT 1 FROM json_each(t.lines_json) j
   WHERE json_extract(j.value,'$.accountId')='user:'||c.coach_id
   AND COALESCE(json_extract(j.value,'$.amountCc'),json_extract(j.value,'$.amountArc'))=r.amount_base)
  AND NOT EXISTS(SELECT 1 FROM economic_transactions v WHERE v.reversal_of=t.id)
 ));
CREATE VIEW club_coach_verified_terminations AS
 SELECT r.id,r.contract_id,r.event_id,r.transaction_id
 FROM club_coach_settlements r JOIN club_coach_events e ON e.id=r.event_id
 JOIN club_coach_contracts c ON c.id=r.contract_id
 WHERE r.kind IN ('resignation','dismissal') AND e.contract_id=c.id AND e.club_key=c.club_key
 AND e.generation=r.generation AND c.generation=r.generation AND e.season=r.season AND e.day=r.day
 AND e.occurred_at=r.occurred_at AND json_type(e.payload_json,'$.amountBase')='integer'
 AND json_extract(e.payload_json,'$.amountBase')=r.amount_base
 AND ((r.kind='resignation' AND e.kind='resigned' AND r.recipient_account_id='club:'||c.club_key
  AND r.amount_base=c.annual_salary_base/2)
 OR (r.kind='dismissal' AND e.kind IN ('dismissed','replaced') AND r.recipient_account_id=c.coach_id))
 AND ((r.amount_base=0 AND r.transaction_id IS NULL) OR EXISTS(
  SELECT 1 FROM economic_transactions t WHERE t.id=r.transaction_id
  AND t.purpose=CASE r.kind WHEN 'resignation' THEN 'COACH_RESIGNATION' ELSE 'COACH_DISMISSAL' END
  AND t.source_id=r.id AND t.generation=r.generation AND t.season=r.season AND t.day=r.day AND t.occurred_at=r.occurred_at
  AND json_array_length(t.lines_json)=2
  AND EXISTS(SELECT 1 FROM json_each(t.lines_json) j
   WHERE json_extract(j.value,'$.accountId')=CASE r.kind WHEN 'resignation' THEN 'user:'||c.coach_id ELSE 'club:'||c.club_key END
   AND COALESCE(json_extract(j.value,'$.amountCc'),json_extract(j.value,'$.amountArc'))=-r.amount_base)
  AND EXISTS(SELECT 1 FROM json_each(t.lines_json) j
   WHERE json_extract(j.value,'$.accountId')=CASE r.kind WHEN 'resignation' THEN 'club:'||c.club_key ELSE 'user:'||c.coach_id END
   AND COALESCE(json_extract(j.value,'$.amountCc'),json_extract(j.value,'$.amountArc'))=r.amount_base)
  AND NOT EXISTS(SELECT 1 FROM economic_transactions v WHERE v.reversal_of=t.id)
 ));
CREATE TRIGGER world_cannot_delete BEFORE DELETE ON world_state
 BEGIN SELECT RAISE(ABORT,'world singleton cannot be deleted'); END;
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
CREATE TRIGGER player_contract_generation_guard BEFORE UPDATE OF generation ON world_state
WHEN OLD.generation<>NEW.generation AND
 (EXISTS(SELECT 1 FROM player_signed_contracts) OR EXISTS(SELECT 1 FROM player_agent_mandates))
 BEGIN SELECT RAISE(ABORT,'contract reset requires reviewed procedure'); END;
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
CREATE TRIGGER club_coach_contract_insert_guard BEFORE INSERT ON club_coach_contracts
WHEN NEW.closed_at IS NOT NULL OR NEW.version<>1 OR NEW.renewal_disabled_at IS NOT NULL
 OR NEW.end_season<>NEW.start_season+NEW.initial_seasons-1
 OR EXISTS(SELECT 1 FROM club_license_state l WHERE l.account_id=NEW.coach_id)
 OR NOT EXISTS(SELECT 1 FROM player_accounts a WHERE a.id=NEW.coach_id AND a.status='active' AND a.email_verified_at IS NOT NULL)
 OR NOT EXISTS(
 SELECT 1 FROM club_coach_invitations i JOIN club_license_state l ON l.club_key=i.club_key
 WHERE i.id=NEW.invitation_id AND i.status='accepted' AND i.kind IN ('appointment','replacement','renewal')
 AND i.club_key=NEW.club_key AND i.candidate_id=NEW.coach_id AND i.generation=NEW.generation
 AND i.resolved_at=NEW.signed_at AND i.initial_seasons=NEW.initial_seasons
 AND i.annual_salary_base=NEW.annual_salary_base AND i.auto_renew=NEW.auto_renew
 AND l.version=i.license_version AND l.account_id=i.inviter_id)
BEGIN SELECT RAISE(ABORT,'invalid coach contract'); END;
CREATE TRIGGER club_coach_contract_update_guard BEFORE UPDATE ON club_coach_contracts
WHEN OLD.closed_at IS NOT NULL OR NEW.version<>OLD.version+1
 OR NEW.id IS NOT OLD.id OR NEW.club_key IS NOT OLD.club_key OR NEW.coach_id IS NOT OLD.coach_id
 OR NEW.invitation_id IS NOT OLD.invitation_id OR NEW.generation IS NOT OLD.generation
 OR NEW.signed_at IS NOT OLD.signed_at OR NEW.start_season IS NOT OLD.start_season
 OR NEW.start_day IS NOT OLD.start_day OR NEW.first_payday_tick IS NOT OLD.first_payday_tick OR NEW.initial_seasons IS NOT OLD.initial_seasons
 OR (NEW.annual_salary_base IS NOT OLD.annual_salary_base AND NOT (
  NEW.closed_at IS NULL AND NEW.end_season=OLD.end_season
  AND NEW.renewal_disabled_at IS OLD.renewal_disabled_at AND NEW.renewal_disabled_reason IS OLD.renewal_disabled_reason
  AND EXISTS(SELECT 1 FROM club_coach_events e WHERE e.contract_id=OLD.id AND e.kind='amended'
   AND e.generation=OLD.generation AND json_extract(e.payload_json,'$.previousVersion')=OLD.version
   AND json_extract(e.payload_json,'$.previousSalaryBase')=OLD.annual_salary_base
   AND json_extract(e.payload_json,'$.annualSalaryBase')=NEW.annual_salary_base)
 ))
 OR (NEW.end_season IS NOT OLD.end_season AND NOT (
  NEW.end_season=OLD.end_season+1 AND OLD.auto_renew=1 AND OLD.renewal_disabled_at IS NULL
  AND NEW.renewal_disabled_at IS NULL AND NEW.closed_at IS NULL
  AND EXISTS(SELECT 1 FROM club_coach_events e WHERE e.contract_id=OLD.id
   AND e.kind='renewed' AND e.generation=OLD.generation AND e.season=OLD.end_season AND e.day=56
   AND json_extract(e.payload_json,'$.previousVersion')=OLD.version
   AND json_extract(e.payload_json,'$.endSeason')=NEW.end_season)
 ))
 OR NEW.auto_renew IS NOT OLD.auto_renew
 OR (OLD.renewal_disabled_at IS NOT NULL AND
 (NEW.renewal_disabled_at IS NOT OLD.renewal_disabled_at OR NEW.renewal_disabled_reason IS NOT OLD.renewal_disabled_reason))
 OR (NEW.closed_at IS NULL AND NEW.renewal_disabled_at IS OLD.renewal_disabled_at AND NEW.end_season=OLD.end_season AND NEW.annual_salary_base=OLD.annual_salary_base)
BEGIN SELECT RAISE(ABORT,'invalid coach contract transition'); END;
CREATE TRIGGER club_coach_contract_no_delete BEFORE DELETE ON club_coach_contracts
BEGIN SELECT RAISE(ABORT,'immutable coach contract'); END;
CREATE TRIGGER club_coach_events_no_update BEFORE UPDATE ON club_coach_events BEGIN SELECT RAISE(ABORT,'immutable coach event'); END;
CREATE TRIGGER club_coach_events_no_delete BEFORE DELETE ON club_coach_events BEGIN SELECT RAISE(ABORT,'immutable coach event'); END;
CREATE TRIGGER club_coach_settlements_no_update BEFORE UPDATE ON club_coach_settlements BEGIN SELECT RAISE(ABORT,'immutable coach settlement'); END;
CREATE TRIGGER club_coach_settlements_no_delete BEFORE DELETE ON club_coach_settlements BEGIN SELECT RAISE(ABORT,'immutable coach settlement'); END;
CREATE TRIGGER club_coach_payday_seal_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='payday_sealed'
BEGIN
 SELECT CASE WHEN NEW.contract_id IS NULL OR NEW.invitation_id IS NOT NULL
 OR NEW.season<1 OR NEW.day NOT IN (28,56)
 OR NOT EXISTS(
  SELECT 1 FROM club_coach_contracts c JOIN account_game_activity g ON g.account_id=c.coach_id
  JOIN world_state w ON w.id=1 AND w.generation=c.generation
  WHERE c.id=NEW.contract_id AND c.club_key=NEW.club_key AND c.generation=NEW.generation
  AND c.closed_at IS NULL AND NEW.season<=c.end_season
  AND (NEW.season-1)*56+NEW.day>=c.first_payday_tick
  AND w.season_number=NEW.season AND w.day=NEW.day AND w.phase='active'
  AND NEW.occurred_at>=g.last_access_at AND g.last_access_at>=c.signed_at
  AND json_type(NEW.payload_json,'$.contractVersion')='integer'
  AND json_extract(NEW.payload_json,'$.contractVersion')=c.version
  AND json_type(NEW.payload_json,'$.lastAccessAt')='integer'
  AND json_extract(NEW.payload_json,'$.lastAccessAt')=g.last_access_at
  AND json_type(NEW.payload_json,'$.inactive')='integer'
  AND json_extract(NEW.payload_json,'$.inactive')=(NEW.occurred_at-g.last_access_at>=604800)
  AND json_type(NEW.payload_json,'$.amountBase')='integer'
  AND json_extract(NEW.payload_json,'$.amountBase')=
   (CASE NEW.day WHEN 28 THEN c.annual_salary_base/2 ELSE c.annual_salary_base-c.annual_salary_base/2 END)/
   (CASE WHEN NEW.occurred_at-g.last_access_at>=604800 THEN 4 ELSE 1 END)
 )
 THEN RAISE(ABORT,'invalid coach payday seal') END;
END;
CREATE TRIGGER club_coach_payday_receipt_guard BEFORE INSERT ON club_coach_settlements
WHEN NEW.kind='payday'
BEGIN
 SELECT CASE WHEN NOT EXISTS(
 SELECT 1 FROM club_coach_events e JOIN club_coach_contracts c ON c.id=e.contract_id
 WHERE e.id=NEW.event_id AND e.kind='payday_sealed' AND e.contract_id=NEW.contract_id
 AND e.generation=NEW.generation AND e.season=NEW.season AND e.day=NEW.day
 AND NEW.recipient_account_id=c.coach_id AND NEW.activity_cutoff_at=e.occurred_at
 AND NEW.occurred_at>=e.occurred_at
 AND NEW.inactive=json_extract(e.payload_json,'$.inactive')
 AND NEW.amount_base=json_extract(e.payload_json,'$.amountBase'))
 THEN RAISE(ABORT,'coach payday receipt does not match seal') END;
END;
CREATE TRIGGER club_coach_boundary_event_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind IN ('renewed','contract_expired')
BEGIN
 SELECT CASE WHEN NEW.day<>56 OR NEW.contract_id IS NULL OR NOT EXISTS(
 SELECT 1 FROM club_coach_contracts c JOIN account_game_activity g ON g.account_id=c.coach_id
 JOIN world_state w ON w.id=1 AND w.generation=c.generation
 WHERE c.id=NEW.contract_id AND c.club_key=NEW.club_key AND c.generation=NEW.generation
 AND c.closed_at IS NULL AND c.end_season=NEW.season
 AND w.season_number=NEW.season AND w.day=56 AND w.phase='active'
 AND NEW.occurred_at>=g.last_access_at AND g.last_access_at>=c.signed_at
 AND json_extract(NEW.payload_json,'$.previousVersion')=c.version
 AND (c.first_payday_tick>NEW.season*56 OR EXISTS(
  SELECT 1 FROM club_coach_verified_paydays p WHERE p.contract_id=c.id AND p.generation=c.generation
   AND p.season=NEW.season AND p.day=56))
 AND ((NEW.kind='renewed' AND c.auto_renew=1 AND c.renewal_disabled_at IS NULL
  AND NEW.occurred_at-g.last_access_at<604800 AND json_extract(NEW.payload_json,'$.endSeason')=c.end_season+1)
 OR (NEW.kind='contract_expired' AND (c.auto_renew=0 OR c.renewal_disabled_at IS NOT NULL
  OR NEW.occurred_at-g.last_access_at>=604800) AND json_extract(NEW.payload_json,'$.endSeason')=c.end_season))
 ) THEN RAISE(ABORT,'invalid coach season boundary') END;
END;
CREATE TRIGGER club_coach_natural_expiry_guard BEFORE UPDATE ON club_coach_contracts
WHEN NEW.close_reason='expired' AND NOT EXISTS(
 SELECT 1 FROM club_coach_events e WHERE e.contract_id=OLD.id AND e.kind='contract_expired'
 AND e.generation=OLD.generation AND e.season=OLD.end_season AND e.day=56
 AND e.occurred_at=NEW.closed_at AND json_extract(e.payload_json,'$.previousVersion')=OLD.version)
BEGIN SELECT RAISE(ABORT,'missing coach expiry evidence'); END;
CREATE TRIGGER club_coach_termination_receipt_guard AFTER INSERT ON club_coach_settlements
WHEN NEW.kind IN ('resignation','dismissal')
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM club_coach_verified_terminations WHERE id=NEW.id)
 OR NOT EXISTS(SELECT 1 FROM club_coach_contracts c JOIN club_coach_events e ON e.id=NEW.event_id
 WHERE c.id=NEW.contract_id AND c.closed_at IS NULL
 AND json_extract(e.payload_json,'$.contractVersion')=c.version
 AND json_type(e.payload_json,'$.nextUnsettledTick')='integer'
 AND json_extract(e.payload_json,'$.nextUnsettledTick')=
 c.first_payday_tick+28*(SELECT COUNT(*) FROM club_coach_verified_paydays p WHERE p.contract_id=c.id AND p.generation=c.generation)
 AND NOT EXISTS(SELECT 1 FROM club_coach_events s WHERE s.contract_id=c.id AND s.kind='payday_sealed'
  AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays v WHERE v.event_id=s.id))
 AND (NEW.kind='resignation' OR NEW.amount_base=
  (CASE WHEN json_extract(e.payload_json,'$.nextUnsettledTick')>c.end_season*56 THEN 0
   ELSE (c.end_season-((json_extract(e.payload_json,'$.nextUnsettledTick')-1)/56+1))*c.annual_salary_base+
    CASE WHEN json_extract(e.payload_json,'$.nextUnsettledTick')%56=0 THEN c.annual_salary_base-c.annual_salary_base/2 ELSE c.annual_salary_base END END)))
 THEN RAISE(ABORT,'invalid coach termination receipt') END;
END;
CREATE TRIGGER club_coach_financial_close_guard BEFORE UPDATE ON club_coach_contracts
WHEN NEW.close_reason IN ('resigned','dismissed','replaced') AND NOT EXISTS(
 SELECT 1 FROM club_coach_verified_terminations v JOIN club_coach_events e ON e.id=v.event_id
 WHERE v.contract_id=OLD.id AND e.kind=NEW.close_reason AND e.occurred_at=NEW.closed_at
 AND json_extract(e.payload_json,'$.contractVersion')=OLD.version)
BEGIN SELECT RAISE(ABORT,'missing coach termination settlement'); END;
CREATE TRIGGER club_coach_amendment_event_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended' AND NOT EXISTS(
 SELECT 1 FROM club_coach_contracts c JOIN club_coach_invitations i ON i.id=NEW.invitation_id
 JOIN club_license_state l ON l.club_key=c.club_key
 JOIN world_state w ON w.id=1 AND w.generation=c.generation
 WHERE c.id=NEW.contract_id AND c.closed_at IS NULL AND i.kind='amendment' AND i.status='accepted'
 AND i.expected_contract_id=c.id AND i.expected_contract_version=c.version AND i.club_key=c.club_key
 AND i.generation=c.generation AND NEW.generation=c.generation AND NEW.club_key=c.club_key
 AND i.candidate_id=c.coach_id AND NEW.actor_id=c.coach_id AND i.resolved_at=NEW.occurred_at
 AND l.account_id=i.inviter_id AND l.version=i.license_version
 AND i.initial_seasons=c.initial_seasons AND i.auto_renew=c.auto_renew
 AND i.annual_salary_base<>c.annual_salary_base
 AND json_extract(NEW.payload_json,'$.previousVersion')=c.version
 AND json_extract(NEW.payload_json,'$.previousSalaryBase')=c.annual_salary_base
 AND json_extract(NEW.payload_json,'$.annualSalaryBase')=i.annual_salary_base
 AND w.season_number=NEW.season AND w.day=NEW.day AND w.phase IN ('unstarted','active')
)
BEGIN SELECT RAISE(ABORT,'invalid coach amendment evidence'); END;
CREATE TRIGGER club_coach_amendment_payday_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended' AND EXISTS(SELECT 1 FROM club_coach_events s WHERE s.contract_id=NEW.contract_id AND s.kind='payday_sealed'
 AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays v WHERE v.event_id=s.id))
BEGIN SELECT RAISE(ABORT,'invalid coach amendment evidence'); END;
CREATE TRIGGER club_coach_amendment_cutoff_marker_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended' AND NEW.day IN (28,56)
 AND json_extract(NEW.payload_json,'$.paydayCutoff') IS NOT 'before'
 AND json_extract(NEW.payload_json,'$.paydayCutoff') IS NOT 'after'
BEGIN SELECT RAISE(ABORT,'invalid coach amendment cutoff'); END;
CREATE TRIGGER club_coach_amendment_before_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended' AND NEW.day IN (28,56) AND json_extract(NEW.payload_json,'$.paydayCutoff')='before'
 AND EXISTS(SELECT 1 FROM payroll_runs r WHERE r.generation=NEW.generation AND r.season=NEW.season AND r.day=NEW.day AND r.club_key=NEW.club_key)
BEGIN SELECT RAISE(ABORT,'invalid coach amendment cutoff'); END;
CREATE TRIGGER club_coach_amendment_before_seal_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended' AND NEW.day IN (28,56) AND json_extract(NEW.payload_json,'$.paydayCutoff')='before'
 AND EXISTS(SELECT 1 FROM club_coach_events e WHERE e.kind='payday_sealed' AND e.generation=NEW.generation
 AND e.season=NEW.season AND e.day=NEW.day AND e.club_key=NEW.club_key)
BEGIN SELECT RAISE(ABORT,'invalid coach amendment cutoff'); END;
CREATE TRIGGER club_coach_amendment_after_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended' AND NEW.day IN (28,56) AND json_extract(NEW.payload_json,'$.paydayCutoff')='after'
 AND NOT EXISTS(SELECT 1 FROM payroll_runs r JOIN payroll_run_milestones s ON s.run_id=r.id AND s.kind='sealed'
 JOIN payroll_run_milestones d ON d.run_id=r.id AND d.kind='completed'
 WHERE r.generation=NEW.generation AND r.season=NEW.season AND r.day=NEW.day AND r.club_key=NEW.club_key)
BEGIN SELECT RAISE(ABORT,'invalid coach amendment cutoff'); END;
CREATE TRIGGER club_coach_amendment_after_receipt_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended' AND NEW.day IN (28,56) AND json_extract(NEW.payload_json,'$.paydayCutoff')='after'
 AND EXISTS(SELECT 1 FROM club_coach_contracts c WHERE c.id=NEW.contract_id AND c.first_payday_tick<=(NEW.season-1)*56+NEW.day AND c.end_season>=NEW.season)
 AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays p WHERE p.contract_id=NEW.contract_id AND p.generation=NEW.generation AND p.season=NEW.season AND p.day=NEW.day)
BEGIN SELECT RAISE(ABORT,'invalid coach amendment cutoff'); END;
CREATE TRIGGER club_coach_successor_insert_guard BEFORE INSERT ON club_coach_contracts
WHEN EXISTS(SELECT 1 FROM club_coach_invitations i WHERE i.id=NEW.invitation_id AND i.kind='renewal')
 AND NOT EXISTS(
 SELECT 1 FROM club_coach_invitations i JOIN club_coach_contracts prior ON prior.id=i.expected_contract_id
 JOIN world_state w ON w.id=1 AND w.generation=NEW.generation
 WHERE i.id=NEW.invitation_id AND i.status='accepted' AND prior.close_reason='expired'
 AND prior.closed_at=NEW.signed_at AND prior.club_key=NEW.club_key AND prior.coach_id=NEW.coach_id
 AND prior.generation=NEW.generation AND prior.version IN (i.expected_contract_version+1,i.expected_contract_version+2)
 AND w.phase='active' AND w.day=56 AND w.season_number=prior.end_season
 AND NEW.start_season=prior.end_season+1 AND NEW.start_day=1 AND NEW.first_payday_tick=prior.end_season*56+28
 )
BEGIN SELECT RAISE(ABORT,'invalid coach successor'); END;
