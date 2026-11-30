-- #855 Draft/HOLD: accepted appointments are bound to a verified invitation.
-- No expiry or commercial lifecycle policy is activated.
CREATE TABLE club_coach_invitations (
 id TEXT PRIMARY KEY NOT NULL,
 club_key TEXT NOT NULL REFERENCES club_license_state(club_key) ON DELETE RESTRICT,
 president_id TEXT NOT NULL,
 candidate_id TEXT NOT NULL,
 license_version INTEGER NOT NULL CHECK(typeof(license_version)='integer' AND license_version>0),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
 state TEXT NOT NULL CHECK(state IN ('pending','accepted','declined','cancelled','invalidated')),
 resolved_at INTEGER,
 CHECK(president_id<>candidate_id),
 CHECK((state='pending' AND resolved_at IS NULL) OR
 (state<>'pending' AND typeof(resolved_at)='integer' AND resolved_at>=created_at))
);
CREATE UNIQUE INDEX club_coach_one_pending_invite ON club_coach_invitations(club_key) WHERE state='pending';
CREATE INDEX club_coach_invite_candidate ON club_coach_invitations(candidate_id,state);
CREATE TRIGGER club_coach_invitation_insert_guard BEFORE INSERT ON club_coach_invitations BEGIN
 SELECT CASE WHEN NEW.state<>'pending' OR EXISTS(SELECT 1 FROM club_coach_invitations WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM club_coach_invitations WHERE club_key=NEW.club_key AND state='pending')
 OR NOT EXISTS(SELECT 1 FROM club_license_state l JOIN player_accounts p ON p.id=l.account_id
 JOIN player_accounts c ON c.id=NEW.candidate_id
 WHERE l.club_key=NEW.club_key AND l.account_id=NEW.president_id AND l.version=NEW.license_version
 AND p.status='active' AND p.email_verified_at IS NOT NULL AND c.status='active' AND c.email_verified_at IS NOT NULL)
 OR EXISTS(SELECT 1 FROM club_coach_terms t WHERE t.ended_at IS NULL AND (t.club_key=NEW.club_key OR t.account_id=NEW.candidate_id))
 OR EXISTS(SELECT 1 FROM club_license_state l WHERE l.account_id=NEW.candidate_id)
 THEN RAISE(ABORT,'invalid_coach_invitation') END;
END;
CREATE TRIGGER club_coach_invitation_resolve_guard BEFORE UPDATE ON club_coach_invitations BEGIN
 SELECT CASE WHEN OLD.state<>'pending' OR NEW.state='pending'
 OR NEW.id IS NOT OLD.id OR NEW.club_key IS NOT OLD.club_key
 OR NEW.president_id IS NOT OLD.president_id OR NEW.candidate_id IS NOT OLD.candidate_id
 OR NEW.license_version IS NOT OLD.license_version OR NEW.created_at IS NOT OLD.created_at
 THEN RAISE(ABORT,'immutable_coach_invitation') END;
END;
CREATE TRIGGER club_coach_invitation_no_delete BEFORE DELETE ON club_coach_invitations BEGIN
 SELECT RAISE(ABORT,'immutable_coach_invitation');
END;
-- A direct term insert cannot bypass accepted consent.
CREATE TRIGGER club_coach_term_requires_invitation BEFORE INSERT ON club_coach_terms BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM club_coach_invitations i WHERE i.id=NEW.id AND i.state='accepted'
  AND i.club_key=NEW.club_key AND i.candidate_id=NEW.account_id AND i.president_id=NEW.appointed_by
  AND i.license_version=NEW.license_version AND i.resolved_at=NEW.accepted_at
 ) THEN RAISE(ABORT,'coach_invitation_required') END;
END;
-- Consent and actual appointment commit or roll back together. Migration 0048
-- rechecks the live license, eligibility and both uniqueness invariants here.
CREATE TRIGGER club_coach_invitation_accept AFTER UPDATE OF state ON club_coach_invitations
 WHEN NEW.state='accepted' BEGIN
 INSERT INTO club_coach_terms(id,club_key,account_id,appointed_by,license_version,accepted_at)
 VALUES(NEW.id,NEW.club_key,NEW.candidate_id,NEW.president_id,NEW.license_version,NEW.resolved_at);
END;
-- An invitation cannot survive a change of the authorizing license/version.
CREATE TRIGGER club_coach_invalidate_stale_invites AFTER UPDATE ON club_license_state BEGIN
 UPDATE club_coach_invitations SET state='invalidated',resolved_at=MAX(created_at,NEW.updated_at)
 WHERE club_key=NEW.club_key AND state='pending'
 AND (president_id IS NOT NEW.account_id OR license_version<>NEW.version);
END;
