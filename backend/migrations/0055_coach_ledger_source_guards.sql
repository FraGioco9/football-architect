-- #855: source-bound Coach ledger routes. No generic HTTP writer is authorized.
-- Existing V1 codec, balance, policy, immutability and route checks are preserved.
-- The preceding migration cannot contain a positive Coach journal or receipt.
INSERT INTO economic_assertions(must_be_true)
SELECT 0 WHERE EXISTS(SELECT 1 FROM economic_transactions
 WHERE purpose IN ('COACH_PAYROLL','COACH_DISMISSAL','COACH_RESIGNATION'))
 OR EXISTS(SELECT 1 FROM club_coach_settlements WHERE amount_base>0);

DROP TRIGGER economic_genesis_post_guard;
DROP TRIGGER economic_transaction_no_delete;
DROP TRIGGER economic_transaction_no_update;
DROP TRIGGER economic_materialize_entries;
DROP TRIGGER economic_transaction_guard;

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
 (NEW.purpose IN ('COACH_PAYROLL','COACH_DISMISSAL') AND da.kind='CLUB_TREASURY' AND ca.kind='USER_WALLET') OR
 (NEW.purpose='COACH_RESIGNATION' AND da.kind='USER_WALLET' AND ca.kind='CLUB_TREASURY') OR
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

-- Exact receipt identity is a COMMIT-time obligation, not just a caller assertion.
CREATE UNIQUE INDEX club_coach_receipt_transaction_pair ON club_coach_settlements(id,transaction_id);
CREATE TABLE club_coach_journal_obligations (
 transaction_id TEXT PRIMARY KEY NOT NULL REFERENCES economic_transactions(id),
 receipt_id TEXT NOT NULL UNIQUE,
 FOREIGN KEY(receipt_id,transaction_id) REFERENCES club_coach_settlements(id,transaction_id)
 DEFERRABLE INITIALLY DEFERRED
);
CREATE TRIGGER club_coach_journal_obligation AFTER INSERT ON economic_transactions
WHEN NEW.purpose IN ('COACH_PAYROLL','COACH_DISMISSAL','COACH_RESIGNATION')
BEGIN
 INSERT INTO club_coach_journal_obligations VALUES(NEW.id,NEW.source_id);
END;
CREATE TRIGGER club_coach_journal_obligation_no_update BEFORE UPDATE ON club_coach_journal_obligations
BEGIN SELECT RAISE(ABORT,'immutable coach obligation'); END;
CREATE TRIGGER club_coach_journal_obligation_no_delete BEFORE DELETE ON club_coach_journal_obligations
BEGIN SELECT RAISE(ABORT,'immutable coach obligation'); END;
-- A receipt cannot later be invalidated by the generic historical reversal route.
CREATE TRIGGER club_coach_journal_no_reversal BEFORE INSERT ON economic_transactions
WHEN NEW.purpose='REVERSAL' AND EXISTS(
 SELECT 1 FROM economic_transactions t WHERE t.id=NEW.reversal_of
 AND t.purpose IN ('COACH_PAYROLL','COACH_DISMISSAL','COACH_RESIGNATION'))
BEGIN SELECT RAISE(ABORT,'coach journal reversal forbidden'); END;

CREATE TRIGGER club_coach_payday_journal_source BEFORE INSERT ON economic_transactions
WHEN NEW.purpose='COACH_PAYROLL'
BEGIN
 SELECT CASE WHEN NEW.hold_id IS NOT NULL OR NEW.actor_kind<>'system'
 OR NEW.actor_id<>'system:coach-payroll'
 OR NEW.business_key<>NEW.source_id||':post' OR NEW.request_key<>NEW.business_key
 OR NOT EXISTS(
  SELECT 1 FROM club_coach_events e JOIN club_coach_contracts c ON c.id=e.contract_id
  JOIN world_state w ON w.id=1 AND w.generation=e.generation
  WHERE e.id=NEW.source_id||':seal' AND e.kind='payday_sealed' AND e.actor_id=NEW.actor_id
  AND e.generation=NEW.generation AND e.season=NEW.season AND e.day=NEW.day
  AND c.generation=e.generation AND c.club_key=e.club_key AND c.closed_at IS NULL
  AND w.phase='active' AND w.season_number=e.season AND w.day=e.day
  AND NEW.source_id='coach-payday:'||e.generation||':'||e.season||':'||e.day||':'||c.id
  AND e.occurred_at<=NEW.occurred_at
  AND json_type(e.payload_json,'$.amountBase')='integer' AND json_extract(e.payload_json,'$.amountBase')>0
  AND EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j
   WHERE json_extract(j.value,'$.accountId')='club:'||c.club_key
   AND json_extract(j.value,'$.amountArc')=-json_extract(e.payload_json,'$.amountBase'))
  AND EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j
   WHERE json_extract(j.value,'$.accountId')='user:'||c.coach_id
   AND json_extract(j.value,'$.amountArc')=json_extract(e.payload_json,'$.amountBase'))
 ) THEN RAISE(ABORT,'coach journal source mismatch') END;
END;

-- The live event carries the authenticated actor and immutable contract version.
-- Replacement is consent by the candidate to a still-current President offer.
CREATE VIEW club_coach_termination_journal_sources AS
SELECT e.id,e.kind,e.actor_id,e.contract_id,e.club_key,e.generation,e.season,e.day,e.occurred_at,
 c.coach_id,c.version,c.first_payday_tick,c.end_season,c.annual_salary_base,w.phase,w.revision,
 json_extract(e.payload_json,'$.amountBase') AS amount_base,
 json_extract(e.payload_json,'$.nextUnsettledTick') AS next_tick,
 json_extract(e.payload_json,'$.paydayCutoff') AS cutoff
FROM club_coach_events e JOIN club_coach_contracts c ON c.id=e.contract_id
JOIN world_state w ON w.id=1 AND w.generation=c.generation
JOIN player_accounts a ON a.id=e.actor_id
WHERE e.kind IN ('resigned','dismissed','replaced')
 AND c.closed_at IS NULL AND e.club_key=c.club_key AND e.generation=c.generation
 AND e.season=w.season_number AND e.day=w.day
 AND w.phase IN ('unstarted','active','closed') AND e.occurred_at>=c.signed_at
 AND a.status='active' AND a.email_verified_at IS NOT NULL
 AND json_type(e.payload_json,'$.contractVersion')='integer'
 AND json_extract(e.payload_json,'$.contractVersion')=c.version
 AND json_type(e.payload_json,'$.amountBase')='integer' AND json_extract(e.payload_json,'$.amountBase')>=0
 AND json_type(e.payload_json,'$.nextUnsettledTick')='integer'
 AND ((e.kind='resigned' AND e.actor_id=c.coach_id AND e.invitation_id IS NULL)
 OR (e.kind='dismissed' AND e.invitation_id IS NULL AND EXISTS(
  SELECT 1 FROM club_license_state l WHERE l.club_key=c.club_key AND l.account_id=e.actor_id))
 OR (e.kind='replaced' AND EXISTS(
  SELECT 1 FROM club_coach_invitations i JOIN club_license_state l ON l.club_key=i.club_key
  JOIN player_accounts p ON p.id=i.inviter_id
  WHERE i.id=e.invitation_id AND i.kind='replacement' AND i.status='accepted'
  AND i.generation=c.generation AND i.club_key=c.club_key AND i.expected_contract_id=c.id
  AND i.expected_contract_version=c.version AND i.resolved_at=e.occurred_at
  AND e.actor_id=i.candidate_id AND i.candidate_id<>c.coach_id
  AND l.account_id=i.inviter_id AND l.version=i.license_version
  AND p.status='active' AND p.email_verified_at IS NOT NULL)));

CREATE TRIGGER club_coach_termination_journal_source BEFORE INSERT ON economic_transactions
WHEN NEW.purpose IN ('COACH_DISMISSAL','COACH_RESIGNATION')
BEGIN
 SELECT CASE WHEN NEW.actor_kind<>'user' OR NEW.hold_id IS NOT NULL
 OR NEW.business_key<>NEW.source_id||':post' OR NEW.request_key<>NEW.business_key
 OR NOT EXISTS(
  SELECT 1 FROM club_coach_termination_journal_sources s
  WHERE NEW.source_id='coach-termination:'||s.contract_id
  AND s.generation=NEW.generation AND s.season=NEW.season AND s.day=NEW.day
  AND s.occurred_at=NEW.occurred_at AND s.actor_id=NEW.actor_id
  AND ((NEW.purpose='COACH_DISMISSAL' AND s.kind IN ('dismissed','replaced'))
    OR (NEW.purpose='COACH_RESIGNATION' AND s.kind='resigned'))
  AND EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j
   WHERE json_extract(j.value,'$.accountId')=CASE WHEN s.kind='resigned' THEN 'user:'||s.coach_id ELSE 'club:'||s.club_key END
   AND json_extract(j.value,'$.amountArc')=-s.amount_base)
  AND EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j
   WHERE json_extract(j.value,'$.accountId')=CASE WHEN s.kind='resigned' THEN 'club:'||s.club_key ELSE 'user:'||s.coach_id END
   AND json_extract(j.value,'$.amountArc')=s.amount_base)
 ) THEN RAISE(ABORT,'coach termination source mismatch') END;
END;

-- Classify the actual club payday boundary, not the client clock.
CREATE VIEW club_coach_termination_cutoff_proof AS
SELECT s.* FROM club_coach_termination_journal_sources s
WHERE ((s.phase<>'active' OR s.day NOT IN (28,56)) AND s.cutoff IS NULL)
 OR (s.phase='active' AND s.day IN (28,56) AND s.cutoff='before'
  AND NOT EXISTS(SELECT 1 FROM payroll_runs r WHERE r.generation=s.generation AND r.season=s.season AND r.day=s.day AND r.club_key=s.club_key)
  AND NOT EXISTS(SELECT 1 FROM club_coach_events e WHERE e.generation=s.generation AND e.season=s.season AND e.day=s.day AND e.club_key=s.club_key AND e.kind='payday_sealed')
  AND NOT EXISTS(SELECT 1 FROM club_coach_settlements p JOIN club_coach_contracts c ON c.id=p.contract_id
    WHERE p.generation=s.generation AND p.season=s.season AND p.day=s.day AND c.club_key=s.club_key AND p.kind='payday'))
 OR (s.phase='active' AND s.day IN (28,56) AND s.cutoff='after'
  AND EXISTS(SELECT 1 FROM payroll_runs r
   JOIN payroll_run_milestones sealed ON sealed.run_id=r.id AND sealed.kind='sealed'
   JOIN payroll_run_milestones completed ON completed.run_id=r.id AND completed.kind='completed'
   WHERE r.generation=s.generation AND r.season=s.season AND r.day=s.day AND r.club_key=s.club_key
   AND (r.world_revision=s.revision OR (s.day=56 AND r.world_revision=s.revision-1 AND EXISTS(
    SELECT 1 FROM admin_operations a WHERE a.generation=s.generation AND a.command='archive-season-v2'
    AND a.expected_revision=r.world_revision AND a.resulting_revision=s.revision)))
   AND NOT EXISTS(SELECT 1 FROM payroll_allocation_paid p WHERE p.run_id=r.id AND (p.paid_cc<>p.planned_cc OR p.reversed<>0)))
  AND NOT EXISTS(SELECT 1 FROM club_coach_events e WHERE e.generation=s.generation AND e.season=s.season AND e.day=s.day
   AND e.club_key=s.club_key AND e.kind='payday_sealed'
   AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays v WHERE v.event_id=e.id))
  AND NOT EXISTS(SELECT 1 FROM club_coach_settlements p JOIN club_coach_contracts c ON c.id=p.contract_id
   WHERE p.generation=s.generation AND p.season=s.season AND p.day=s.day AND c.club_key=s.club_key AND p.kind='payday'
   AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays v WHERE v.id=p.id)));

-- Exact contiguous installment prefix, independent of the money route.
CREATE VIEW club_coach_termination_prefix_proof AS
WITH due AS (
 SELECT s.*,MIN(s.end_season*56,
  CASE WHEN s.season=0 THEN 0 ELSE ((s.season-1)*56+s.day)/28*28 END -
  CASE WHEN s.cutoff='before' THEN 28 ELSE 0 END) AS last_due
 FROM club_coach_termination_cutoff_proof s
), expected AS (
 SELECT d.*,CASE WHEN d.last_due<d.first_payday_tick THEN 0 ELSE (d.last_due-d.first_payday_tick)/28+1 END AS expected_count
 FROM due d
)
SELECT s.* FROM expected s
WHERE s.next_tick=s.first_payday_tick+28*s.expected_count
 AND (SELECT COUNT(*) FROM club_coach_settlements p WHERE p.contract_id=s.contract_id AND p.kind='payday')=s.expected_count
 AND (SELECT COUNT(*) FROM club_coach_verified_paydays p WHERE p.contract_id=s.contract_id AND p.generation=s.generation)=s.expected_count
 AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays p WHERE p.contract_id=s.contract_id AND p.generation=s.generation
  AND ((p.season-1)*56+p.day<s.first_payday_tick OR (p.season-1)*56+p.day>=s.next_tick))
 AND NOT EXISTS(SELECT 1 FROM club_coach_events e WHERE e.contract_id=s.contract_id AND e.kind='payday_sealed'
  AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays p WHERE p.event_id=e.id));

CREATE TRIGGER club_coach_termination_journal_cutoff BEFORE INSERT ON economic_transactions
WHEN NEW.purpose IN ('COACH_DISMISSAL','COACH_RESIGNATION')
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM club_coach_termination_prefix_proof s
  WHERE NEW.source_id='coach-termination:'||s.contract_id AND s.generation=NEW.generation
  AND s.season=NEW.season AND s.day=NEW.day AND s.occurred_at=NEW.occurred_at AND s.actor_id=NEW.actor_id
  AND ((NEW.purpose='COACH_DISMISSAL' AND s.kind IN ('dismissed','replaced'))
    OR (NEW.purpose='COACH_RESIGNATION' AND s.kind='resigned')))
 THEN RAISE(ABORT,'coach termination cutoff mismatch') END;
END;

CREATE TRIGGER club_coach_positive_receipt_verified AFTER INSERT ON club_coach_settlements
WHEN NEW.amount_base>0
BEGIN
 SELECT CASE WHEN NOT (
  (NEW.kind='payday' AND EXISTS(SELECT 1 FROM club_coach_verified_paydays v WHERE v.id=NEW.id AND v.transaction_id=NEW.transaction_id))
  OR (NEW.kind IN ('dismissal','resignation') AND EXISTS(SELECT 1 FROM club_coach_verified_terminations v WHERE v.id=NEW.id AND v.transaction_id=NEW.transaction_id))
 ) THEN RAISE(ABORT,'unverified coach receipt') END;
END;

-- Zero-amount settlements must not bypass source or cutoff proof. Positive
-- receipts also bind the *same* authenticated event as their journal.
CREATE TRIGGER club_coach_termination_receipt_source BEFORE INSERT ON club_coach_settlements
WHEN NEW.kind IN ('resignation','dismissal')
BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM club_coach_termination_prefix_proof s
  WHERE s.id=NEW.event_id AND s.contract_id=NEW.contract_id
  AND NEW.id='coach-termination:'||s.contract_id
  AND s.generation=NEW.generation AND s.season=NEW.season AND s.day=NEW.day
  AND s.occurred_at=NEW.occurred_at AND s.amount_base=NEW.amount_base
  AND ((NEW.kind='dismissal' AND s.kind IN ('dismissed','replaced'))
    OR (NEW.kind='resignation' AND s.kind='resigned'))
  AND (NEW.amount_base=0 OR EXISTS(SELECT 1 FROM economic_transactions t
    WHERE t.id=NEW.transaction_id AND t.actor_kind='user' AND t.actor_id=s.actor_id
    AND t.source_id=NEW.id))
 ) THEN RAISE(ABORT,'coach termination receipt source mismatch') END;
END;

CREATE TRIGGER club_coach_payday_receipt_source BEFORE INSERT ON club_coach_settlements
WHEN NEW.kind='payday'
BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM club_coach_events e JOIN club_coach_contracts c ON c.id=e.contract_id
  JOIN world_state w ON w.id=1 AND w.generation=e.generation
  WHERE e.id=NEW.event_id AND e.id=NEW.id||':seal' AND e.kind='payday_sealed'
  AND e.actor_id='system:coach-payroll' AND e.contract_id=NEW.contract_id
  AND NEW.id='coach-payday:'||e.generation||':'||e.season||':'||e.day||':'||c.id
  AND c.closed_at IS NULL AND c.generation=e.generation AND c.club_key=e.club_key
  AND w.phase='active' AND w.season_number=e.season AND w.day=e.day
  AND e.generation=NEW.generation AND e.season=NEW.season AND e.day=NEW.day
 ) THEN RAISE(ABORT,'coach payday receipt source mismatch') END;
END;

-- Settlement and actual closure cannot commit independently, including a
-- zero-compensation exit. The contract still closes *after* its receipt.
CREATE UNIQUE INDEX club_coach_closed_term_identity ON club_coach_contracts(id,closed_at,close_reason);
CREATE TABLE club_coach_exit_obligations (
 receipt_id TEXT PRIMARY KEY NOT NULL REFERENCES club_coach_settlements(id),
 contract_id TEXT NOT NULL UNIQUE,
 closed_at INTEGER NOT NULL,
 close_reason TEXT NOT NULL CHECK(close_reason IN ('dismissed','resigned','replaced')),
 FOREIGN KEY(contract_id,closed_at,close_reason)
 REFERENCES club_coach_contracts(id,closed_at,close_reason) DEFERRABLE INITIALLY DEFERRED
);
CREATE TRIGGER club_coach_exit_obligation AFTER INSERT ON club_coach_settlements
WHEN NEW.kind IN ('resignation','dismissal')
BEGIN
 INSERT INTO club_coach_exit_obligations
 SELECT NEW.id,NEW.contract_id,NEW.occurred_at,e.kind FROM club_coach_events e WHERE e.id=NEW.event_id;
END;
CREATE TRIGGER club_coach_exit_obligation_no_update BEFORE UPDATE ON club_coach_exit_obligations
BEGIN SELECT RAISE(ABORT,'immutable coach exit obligation'); END;
CREATE TRIGGER club_coach_exit_obligation_no_delete BEFORE DELETE ON club_coach_exit_obligations
BEGIN SELECT RAISE(ABORT,'immutable coach exit obligation'); END;
