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
 initial_seasons INTEGER NOT NULL CHECK(typeof(initial_seasons)='integer' AND initial_seasons BETWEEN 1 AND 3),
 end_season INTEGER NOT NULL CHECK(typeof(end_season)='integer' AND end_season>=start_season+initial_seasons-1),
 annual_salary_base INTEGER NOT NULL CHECK(typeof(annual_salary_base)='integer' AND annual_salary_base BETWEEN 0 AND 1000000000000),
 auto_renew INTEGER NOT NULL CHECK(auto_renew IN (0,1)),
 renewal_disabled_at INTEGER CHECK(renewal_disabled_at IS NULL OR (typeof(renewal_disabled_at)='integer' AND renewal_disabled_at>=signed_at)),
 renewal_disabled_reason TEXT CHECK(renewal_disabled_reason IN ('president','coach','inactivity')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(version)='integer' AND version>=1),
 closed_at INTEGER CHECK(closed_at IS NULL OR (typeof(closed_at)='integer' AND closed_at>=signed_at)),
 close_reason TEXT CHECK(close_reason IN ('resigned','dismissed','replaced','expired','license_acquired','new_contract')),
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
-- Initial milestone supports close and irreversible renewal opt-out only.
-- Extension/amendment writers and their receipt guards will be added together.
CREATE TRIGGER club_coach_contract_update_guard BEFORE UPDATE ON club_coach_contracts
WHEN OLD.closed_at IS NOT NULL OR NEW.version<>OLD.version+1
 OR NEW.id IS NOT OLD.id OR NEW.club_key IS NOT OLD.club_key OR NEW.coach_id IS NOT OLD.coach_id
 OR NEW.invitation_id IS NOT OLD.invitation_id OR NEW.generation IS NOT OLD.generation
 OR NEW.signed_at IS NOT OLD.signed_at OR NEW.start_season IS NOT OLD.start_season
 OR NEW.start_day IS NOT OLD.start_day OR NEW.initial_seasons IS NOT OLD.initial_seasons
 OR NEW.end_season IS NOT OLD.end_season OR NEW.annual_salary_base IS NOT OLD.annual_salary_base
 OR NEW.auto_renew IS NOT OLD.auto_renew
 OR (OLD.renewal_disabled_at IS NOT NULL AND
 (NEW.renewal_disabled_at IS NOT OLD.renewal_disabled_at OR NEW.renewal_disabled_reason IS NOT OLD.renewal_disabled_reason))
 OR (NEW.closed_at IS NULL AND NEW.renewal_disabled_at IS OLD.renewal_disabled_at)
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
 kind TEXT NOT NULL CHECK(kind IN ('invited','accepted','declined','cancelled','expired','resigned','dismissed','replaced','license_acquired','contract_expired','renewed','amended','renewal_disabled','inactive','reactivated','authority_changed')),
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
 CHECK(kind='payday' OR event_id IS NOT NULL)
);
CREATE UNIQUE INDEX club_coach_payday_once ON club_coach_settlements(contract_id,generation,season,day) WHERE kind='payday';
CREATE UNIQUE INDEX club_coach_termination_once ON club_coach_settlements(contract_id) WHERE kind IN ('resignation','dismissal');
CREATE TRIGGER club_coach_settlements_no_update BEFORE UPDATE ON club_coach_settlements BEGIN SELECT RAISE(ABORT,'immutable coach settlement'); END;
CREATE TRIGGER club_coach_settlements_no_delete BEFORE DELETE ON club_coach_settlements BEGIN SELECT RAISE(ABORT,'immutable coach settlement'); END;
