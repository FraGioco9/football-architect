-- #855 Draft/HOLD. Duplicates abort migration, never silently revoke.
CREATE UNIQUE INDEX club_license_one_club_per_account ON club_license_state(account_id) WHERE account_id IS NOT NULL;
-- President derives from license. Distinct accepted Coaches have immutable intervals.
CREATE TABLE club_coach_terms (
 id TEXT PRIMARY KEY NOT NULL,
 club_key TEXT NOT NULL REFERENCES club_license_state(club_key) ON DELETE RESTRICT,
 account_id TEXT NOT NULL,
 appointed_by TEXT NOT NULL,
 license_version INTEGER NOT NULL CHECK(typeof(license_version)='integer' AND license_version>0),
 accepted_at INTEGER NOT NULL CHECK(typeof(accepted_at)='integer' AND accepted_at>0),
 ended_at INTEGER CHECK(ended_at IS NULL OR (typeof(ended_at)='integer' AND ended_at>=accepted_at)),
 CHECK(account_id<>appointed_by)
);
CREATE UNIQUE INDEX club_coach_one_per_club ON club_coach_terms(club_key) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX club_coach_one_club_per_account ON club_coach_terms(account_id) WHERE ended_at IS NULL;
CREATE TRIGGER club_coach_accept_guard BEFORE INSERT ON club_coach_terms BEGIN
 SELECT CASE WHEN NEW.ended_at IS NOT NULL OR EXISTS(SELECT 1 FROM club_coach_terms WHERE id=NEW.id) OR NOT EXISTS(
  SELECT 1 FROM club_license_state l JOIN player_accounts p ON p.id=l.account_id
  JOIN player_accounts c ON c.id=NEW.account_id
  WHERE l.club_key=NEW.club_key AND l.account_id=NEW.appointed_by AND l.version=NEW.license_version
  AND p.status='active' AND p.email_verified_at IS NOT NULL
  AND c.status='active' AND c.email_verified_at IS NOT NULL
 ) OR EXISTS(SELECT 1 FROM club_license_state l WHERE l.account_id=NEW.account_id)
 OR EXISTS(SELECT 1 FROM club_coach_terms t WHERE t.club_key=NEW.club_key AND (t.ended_at IS NULL OR t.ended_at>NEW.accepted_at))
 OR EXISTS(SELECT 1 FROM club_coach_terms t WHERE t.account_id=NEW.account_id AND (t.ended_at IS NULL OR t.ended_at>NEW.accepted_at))
 THEN RAISE(ABORT,'invalid_coach_term') END;
END;
CREATE TRIGGER club_coach_close_only BEFORE UPDATE ON club_coach_terms BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.club_key IS NOT OLD.club_key
 OR NEW.account_id IS NOT OLD.account_id OR NEW.appointed_by IS NOT OLD.appointed_by
 OR NEW.license_version IS NOT OLD.license_version OR NEW.accepted_at IS NOT OLD.accepted_at
 OR OLD.ended_at IS NOT NULL OR NEW.ended_at IS NULL
 THEN RAISE(ABORT,'immutable_coach_term') END;
END;
CREATE TRIGGER club_coach_no_delete BEFORE DELETE ON club_coach_terms BEGIN
 SELECT RAISE(ABORT,'immutable_coach_term');
END;
-- Both acquisition orders, including upserts. Block unresolved cession with
-- open Coach term rather than silently ending an existing assignment.
CREATE TRIGGER club_license_role_insert_guard BEFORE INSERT ON club_license_state BEGIN
 SELECT CASE WHEN NEW.account_id IS NOT NULL AND EXISTS(
  SELECT 1 FROM club_coach_terms t WHERE t.account_id=NEW.account_id AND t.ended_at IS NULL
 ) THEN RAISE(ABORT,'club_role_conflict') END;
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM club_coach_terms t JOIN club_license_state l ON l.club_key=t.club_key
  WHERE t.club_key=NEW.club_key AND t.ended_at IS NULL
  AND (NEW.account_id IS NOT l.account_id OR NEW.version<>l.version)
 ) THEN RAISE(ABORT,'coach_transition_requires_review') END;
END;
CREATE TRIGGER club_license_role_update_guard BEFORE UPDATE ON club_license_state BEGIN
 SELECT CASE WHEN NEW.club_key IS NOT OLD.club_key THEN RAISE(ABORT,'immutable_club_key') END;
 SELECT CASE WHEN NEW.account_id IS NOT NULL AND EXISTS(
  SELECT 1 FROM club_coach_terms t WHERE t.account_id=NEW.account_id AND t.ended_at IS NULL
 ) THEN RAISE(ABORT,'club_role_conflict') END;
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM club_coach_terms t WHERE t.club_key=OLD.club_key AND t.ended_at IS NULL
  AND (NEW.account_id IS NOT OLD.account_id OR NEW.version<>OLD.version)
 ) THEN RAISE(ABORT,'coach_transition_requires_review') END;
END;
CREATE TRIGGER club_coach_account_delete_guard BEFORE DELETE ON player_accounts BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM club_coach_terms t WHERE t.account_id=OLD.id AND t.ended_at IS NULL)
 THEN RAISE(ABORT,'coach_transition_requires_review') END;
END;
CREATE VIEW club_effective_human_roles AS
 WITH presidents AS (
  SELECT l.club_key,l.account_id,l.version FROM club_license_state l JOIN player_accounts a ON a.id=l.account_id
  WHERE a.status='active' AND a.email_verified_at IS NOT NULL
 ), coaches AS (
  SELECT t.club_key,t.account_id FROM club_coach_terms t
  JOIN presidents p ON p.club_key=t.club_key AND p.account_id=t.appointed_by AND p.version=t.license_version
  JOIN player_accounts a ON a.id=t.account_id WHERE t.ended_at IS NULL AND a.status='active' AND a.email_verified_at IS NOT NULL
 )
 SELECT club_key,account_id,'president' AS role,'license' AS source FROM presidents
 UNION ALL SELECT club_key,account_id,'coach','appointment' FROM coaches
 UNION ALL SELECT p.club_key,p.account_id,'coach','president_fallback' FROM presidents p
 WHERE NOT EXISTS(SELECT 1 FROM coaches c WHERE c.club_key=p.club_key);
