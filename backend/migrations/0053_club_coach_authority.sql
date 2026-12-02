-- #855 V2 foundation. Inert schema: no assignments, compensation, or activity backfill.
-- Existing incompatible license ownership aborts instead of silently revoking rights.
CREATE UNIQUE INDEX club_license_one_account ON club_license_state(account_id) WHERE account_id IS NOT NULL;

CREATE TABLE account_game_activity (
 account_id TEXT PRIMARY KEY NOT NULL REFERENCES player_accounts(id) ON DELETE CASCADE,
 last_access_at INTEGER NOT NULL CHECK(typeof(last_access_at)='integer' AND last_access_at>0)
);
CREATE TRIGGER account_game_activity_monotonic BEFORE UPDATE ON account_game_activity
WHEN NEW.account_id IS NOT OLD.account_id OR NEW.last_access_at<OLD.last_access_at
BEGIN SELECT RAISE(ABORT,'invalid game activity update'); END;

CREATE TABLE club_coach_invitations (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 club_key TEXT NOT NULL CHECK(length(club_key) BETWEEN 4 AND 6),
 inviter_id TEXT NOT NULL,
 candidate_id TEXT NOT NULL,
 license_version INTEGER NOT NULL CHECK(typeof(license_version)='integer' AND license_version>0),
 generation TEXT NOT NULL CHECK(length(generation)=36),
 kind TEXT NOT NULL CHECK(kind IN ('appointment','replacement','renewal','amendment')),
 expected_contract_id TEXT,
 expected_contract_version INTEGER CHECK(expected_contract_version IS NULL OR (typeof(expected_contract_version)='integer' AND expected_contract_version>0)),
 initial_seasons INTEGER NOT NULL CHECK(typeof(initial_seasons)='integer' AND initial_seasons BETWEEN 1 AND 3),
 annual_salary_base INTEGER NOT NULL CHECK(typeof(annual_salary_base)='integer' AND annual_salary_base BETWEEN 0 AND 1000000000000),
 auto_renew INTEGER NOT NULL CHECK(auto_renew IN (0,1)),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
 expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at=created_at+604800),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','cancelled','expired')),
 resolved_at INTEGER CHECK(resolved_at IS NULL OR (typeof(resolved_at)='integer' AND resolved_at>=created_at)),
 CHECK(inviter_id<>candidate_id),
 CHECK((kind='appointment')=(expected_contract_id IS NULL)),
 CHECK((expected_contract_id IS NULL)=(expected_contract_version IS NULL)),
 CHECK((status='pending')=(resolved_at IS NULL)),
 CHECK(status<>'accepted' OR resolved_at<expires_at),
 CHECK(status<>'expired' OR resolved_at>=expires_at)
);
CREATE UNIQUE INDEX club_coach_invitation_pending ON club_coach_invitations(club_key) WHERE status='pending';
CREATE INDEX club_coach_invitation_candidate ON club_coach_invitations(candidate_id,status);
CREATE TRIGGER club_coach_invitation_insert_guard BEFORE INSERT ON club_coach_invitations
WHEN NEW.status<>'pending' OR NOT EXISTS(
 SELECT 1 FROM club_license_state l JOIN player_accounts a ON a.id=l.account_id
 JOIN player_accounts c ON c.id=NEW.candidate_id
 WHERE l.club_key=NEW.club_key AND l.account_id=NEW.inviter_id AND l.version=NEW.license_version
 AND a.status='active' AND a.email_verified_at IS NOT NULL
 AND c.status='active' AND c.email_verified_at IS NOT NULL
)
BEGIN SELECT RAISE(ABORT,'invalid coach invitation'); END;
CREATE TRIGGER club_coach_invitation_resolve_only BEFORE UPDATE ON club_coach_invitations
WHEN OLD.status<>'pending' OR NEW.status='pending'
 OR NEW.id IS NOT OLD.id OR NEW.club_key IS NOT OLD.club_key
 OR NEW.inviter_id IS NOT OLD.inviter_id OR NEW.candidate_id IS NOT OLD.candidate_id
 OR NEW.license_version IS NOT OLD.license_version OR NEW.generation IS NOT OLD.generation
 OR NEW.kind IS NOT OLD.kind OR NEW.expected_contract_id IS NOT OLD.expected_contract_id
 OR NEW.expected_contract_version IS NOT OLD.expected_contract_version
 OR NEW.initial_seasons IS NOT OLD.initial_seasons OR NEW.annual_salary_base IS NOT OLD.annual_salary_base
 OR NEW.auto_renew IS NOT OLD.auto_renew OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at
BEGIN SELECT RAISE(ABORT,'immutable coach invitation'); END;
CREATE TRIGGER club_coach_invitation_accept_guard BEFORE UPDATE ON club_coach_invitations
WHEN NEW.status='accepted' AND NOT EXISTS(
 SELECT 1 FROM club_license_state l JOIN player_accounts a ON a.id=l.account_id
 JOIN player_accounts c ON c.id=NEW.candidate_id
 WHERE l.club_key=NEW.club_key AND l.account_id=NEW.inviter_id AND l.version=NEW.license_version
 AND a.status='active' AND a.email_verified_at IS NOT NULL
 AND c.status='active' AND c.email_verified_at IS NOT NULL
)
BEGIN SELECT RAISE(ABORT,'stale coach invitation'); END;
CREATE TRIGGER club_coach_invitation_no_delete BEFORE DELETE ON club_coach_invitations
BEGIN SELECT RAISE(ABORT,'immutable coach invitation'); END;

CREATE TABLE club_coach_contracts (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 club_key TEXT NOT NULL CHECK(length(club_key) BETWEEN 4 AND 6),
 coach_id TEXT NOT NULL,
 invitation_id TEXT NOT NULL UNIQUE REFERENCES club_coach_invitations(id),
 generation TEXT NOT NULL CHECK(length(generation)=36),
 signed_at INTEGER NOT NULL CHECK(typeof(signed_at)='integer' AND signed_at>0),
 start_season INTEGER NOT NULL CHECK(typeof(start_season)='integer' AND start_season>=1),
 start_day INTEGER NOT NULL CHECK(typeof(start_day)='integer' AND start_day BETWEEN 1 AND 56),
 first_payday_tick INTEGER NOT NULL CHECK(typeof(first_payday_tick)='integer' AND first_payday_tick>=28 AND first_payday_tick%28=0),
 initial_seasons INTEGER NOT NULL CHECK(typeof(initial_seasons)='integer' AND initial_seasons BETWEEN 1 AND 3),
 end_season INTEGER NOT NULL CHECK(typeof(end_season)='integer' AND end_season>=start_season+initial_seasons-1),
 annual_salary_base INTEGER NOT NULL CHECK(typeof(annual_salary_base)='integer' AND annual_salary_base BETWEEN 0 AND 1000000000000),
 auto_renew INTEGER NOT NULL CHECK(auto_renew IN (0,1)),
 renewal_disabled_at INTEGER CHECK(renewal_disabled_at IS NULL OR (typeof(renewal_disabled_at)='integer' AND renewal_disabled_at>=signed_at)),
 renewal_disabled_reason TEXT CHECK(renewal_disabled_reason IN ('president','coach','inactivity')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version>=1),
 closed_at INTEGER CHECK(closed_at IS NULL OR (typeof(closed_at)='integer' AND closed_at>=signed_at)),
 close_reason TEXT CHECK(close_reason IN ('resigned','dismissed','replaced','expired','license_acquired','new_contract')),
 -- Either the first calendar payday on/after appointment, or the next payday
 -- when an appointment on Day 28/56 follows an already sealed cutoff.
 CHECK(first_payday_tick=(start_season-1)*56+((start_day+27)/28)*28
  OR (start_day IN (28,56) AND first_payday_tick=(start_season-1)*56+start_day+28)),
 CHECK((closed_at IS NULL)=(close_reason IS NULL)),
 CHECK((renewal_disabled_at IS NULL)=(renewal_disabled_reason IS NULL)),
 CHECK(auto_renew=1 OR renewal_disabled_at IS NULL)
);
CREATE UNIQUE INDEX club_coach_one_open_club ON club_coach_contracts(club_key) WHERE closed_at IS NULL;
CREATE UNIQUE INDEX club_coach_one_open_account ON club_coach_contracts(coach_id) WHERE closed_at IS NULL;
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
-- A same-club Coach must be explicitly released before acquiring its license;
-- the future atomic command supplies consent, settlement and the historical receipt.
CREATE TRIGGER club_license_coach_insert_guard BEFORE INSERT ON club_license_state
WHEN NEW.account_id IS NOT NULL AND EXISTS(
 SELECT 1 FROM club_coach_contracts c WHERE c.coach_id=NEW.account_id AND c.closed_at IS NULL)
BEGIN SELECT RAISE(ABORT,'account has coach contract'); END;
CREATE TRIGGER club_license_coach_update_guard BEFORE UPDATE OF account_id ON club_license_state
WHEN NEW.account_id IS NOT NULL AND EXISTS(
 SELECT 1 FROM club_coach_contracts c WHERE c.coach_id=NEW.account_id AND c.closed_at IS NULL)
BEGIN SELECT RAISE(ABORT,'account has coach contract'); END;
-- Contract extensions require a source-bound annual renewal event; ordinary
-- changes must never restore a disabled clause or alter agreed compensation.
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
CREATE TRIGGER club_coach_account_delete_guard BEFORE DELETE ON player_accounts
WHEN EXISTS(SELECT 1 FROM club_coach_contracts c WHERE c.coach_id=OLD.id AND c.closed_at IS NULL)
 OR EXISTS(SELECT 1 FROM club_coach_invitations i WHERE i.status='pending' AND (i.candidate_id=OLD.id OR i.inviter_id=OLD.id))
BEGIN SELECT RAISE(ABORT,'resolve active coach rights before deletion'); END;

CREATE TABLE club_coach_events (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id) BETWEEN 1 AND 160),
 business_key TEXT NOT NULL UNIQUE CHECK(length(business_key) BETWEEN 1 AND 240),
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64 AND request_hash NOT GLOB '*[^0-9a-f]*'),
 club_key TEXT NOT NULL CHECK(length(club_key) BETWEEN 4 AND 6),
 contract_id TEXT REFERENCES club_coach_contracts(id),
 invitation_id TEXT REFERENCES club_coach_invitations(id),
 actor_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('invited','accepted','declined','cancelled','expired','resigned','dismissed','replaced','license_acquired','contract_expired','renewed','amended','renewal_disabled','inactive','reactivated','authority_changed','payday_sealed')),
 generation TEXT NOT NULL CHECK(length(generation)=36),
 season INTEGER NOT NULL CHECK(typeof(season)='integer' AND season>=0),
 day INTEGER NOT NULL CHECK(typeof(day)='integer' AND day BETWEEN 0 AND 56),
 occurred_at INTEGER NOT NULL CHECK(typeof(occurred_at)='integer' AND occurred_at>0),
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json) AND json_type(payload_json)='object' AND length(CAST(payload_json AS BLOB))<=4096)
);
CREATE INDEX club_coach_events_club ON club_coach_events(club_key,occurred_at,id);
CREATE TRIGGER club_coach_events_no_update BEFORE UPDATE ON club_coach_events BEGIN SELECT RAISE(ABORT,'immutable coach event'); END;
CREATE TRIGGER club_coach_events_no_delete BEFORE DELETE ON club_coach_events BEGIN SELECT RAISE(ABORT,'immutable coach event'); END;

CREATE TABLE club_coach_settlements (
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
 transaction_id TEXT UNIQUE REFERENCES economic_transactions(id),
 occurred_at INTEGER NOT NULL CHECK(typeof(occurred_at)='integer' AND occurred_at>0),
 CHECK((amount_base=0)=(transaction_id IS NULL)),
 CHECK((kind='payday')=(activity_cutoff_at IS NOT NULL)),
 CHECK((kind='payday')=(inactive IS NOT NULL)),
 CHECK(kind<>'payday' OR (season>=1 AND day IN (28,56))),
 CHECK(event_id IS NOT NULL)
);
CREATE UNIQUE INDEX club_coach_payday_once ON club_coach_settlements(contract_id,generation,season,day) WHERE kind='payday';
CREATE UNIQUE INDEX club_coach_termination_once ON club_coach_settlements(contract_id) WHERE kind IN ('resignation','dismissal');
CREATE TRIGGER club_coach_settlements_no_update BEFORE UPDATE ON club_coach_settlements BEGIN SELECT RAISE(ABORT,'immutable coach settlement'); END;
CREATE TRIGGER club_coach_settlements_no_delete BEFORE DELETE ON club_coach_settlements BEGIN SELECT RAISE(ABORT,'immutable coach settlement'); END;

-- #855: seal one immutable obligation before any money is posted. The caller
-- must establish active membership and the shared reward/payroll funding proof.
CREATE UNIQUE INDEX club_coach_payday_seal_once
 ON club_coach_events(contract_id,generation,season,day) WHERE kind='payday_sealed';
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
-- The actual new ledger purpose will be enabled only with the compatible
-- #894 codec/migration. This read proof accepts no mislabeled player payroll.
-- For positive receipts require exact balanced envelope and no reversal;
-- the existing global ledger audit independently checks materialized entries.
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

CREATE UNIQUE INDEX club_coach_boundary_event_once
 ON club_coach_events(contract_id,generation,season) WHERE kind IN ('renewed','contract_expired');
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

-- #855: a termination receipt identifies the actual destination. For a
-- resignation it is the club ledger treasury ID, not a fictitious account.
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

-- Consent to a new salary is distinct from a new contract. Original duration,
-- end season and irreversible opt-out remain unchanged.
CREATE UNIQUE INDEX club_coach_amendment_event_once ON club_coach_events(invitation_id) WHERE kind='amended';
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

-- SQLite/D1 compiles all BEFORE INSERT trigger bodies even for other event
-- kinds. Keep the consent and unpaid-seal checks in independent triggers so
-- the expression tree remains below D1's depth limit. Both checks are
-- mandatory on every amended event; neither can be bypassed.
CREATE TRIGGER club_coach_amendment_payday_guard BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended' AND EXISTS(SELECT 1 FROM club_coach_events s WHERE s.contract_id=NEW.contract_id AND s.kind='payday_sealed'
 AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays v WHERE v.event_id=s.id))
BEGIN SELECT RAISE(ABORT,'invalid coach amendment evidence'); END;


-- Keep the same-day proofs independent of the consent and unpaid-seal
-- predicates so D1 does not compile one oversized SQL expression.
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

-- A successor may start next season only from an accepted renewal invitation
-- for the same Coach after the previous contract's genuine natural expiry.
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
