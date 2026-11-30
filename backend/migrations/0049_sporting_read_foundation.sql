-- #841: additive evidence foundation. No remote activation or automatic backfill.
-- Legacy Season 1 manifest and season_two_approvals are preserved unchanged.
CREATE TABLE season_membership_approvals (
 generation TEXT NOT NULL CHECK(length(generation)=36),
 target_season INTEGER NOT NULL CHECK(typeof(target_season)='integer' AND target_season>=3),
 source_archive_hash TEXT NOT NULL CHECK(length(source_archive_hash)=64 AND source_archive_hash NOT GLOB '*[^0-9a-f]*'),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64 AND snapshot_hash NOT GLOB '*[^0-9a-f]*'),
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json) AND json_type(snapshot_json)='object'
  AND json_extract(snapshot_json,'$.season') IS target_season
  AND json_extract(snapshot_json,'$.sourceSeason') IS target_season-1
  AND json_extract(snapshot_json,'$.sourceArchiveHash') IS source_archive_hash),
 approved_by TEXT NOT NULL REFERENCES admin_accounts(id),
 approved_at INTEGER NOT NULL CHECK(approved_at>0),
 PRIMARY KEY(generation,target_season)
);
-- Necessary database guard, not a substitute for independently verifying the
-- previous season and owner-approved qualification manifest in the writer.
CREATE TRIGGER season_membership_approval_source BEFORE INSERT ON season_membership_approvals
WHEN NOT EXISTS (
 SELECT 1 FROM world_state w JOIN season_archives a
 ON a.generation=w.generation AND a.season_number=w.season_number
 JOIN season_archive_summaries s ON s.season_number=a.season_number
 AND s.generation=a.generation AND s.archive_hash=a.archive_hash
 JOIN season_admin_events e ON e.season_number=a.season_number
 AND e.event_id='season:close' AND e.kind='close-season' AND e.status='completed'
 AND e.receipt_hash=a.archive_hash
 WHERE w.id=1 AND w.generation=NEW.generation AND w.season_number=NEW.target_season-1
 AND w.phase='closed' AND w.day=56 AND a.archive_hash=NEW.source_archive_hash
)
BEGIN SELECT RAISE(ABORT,'season approval source not closed'); END;
CREATE TRIGGER season_membership_approval_immutable BEFORE UPDATE ON season_membership_approvals
BEGIN SELECT RAISE(ABORT,'season approval immutable'); END;
CREATE TRIGGER season_membership_approval_reset_only BEFORE DELETE ON season_membership_approvals
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'season approval reset only'); END;

-- Derived navigation index ONLY: no duplicate scores, ratings or player totals.
-- Future writes populate it in the same transaction as the immutable receipt.
-- Existing receipts are intentionally not backfilled by this migration; the
-- bounded reconciliation helper must establish per-receipt coverage first.
CREATE TABLE player_match_receipt_lookup (
 generation TEXT NOT NULL CHECK(length(generation)=36),
 player_id INTEGER NOT NULL CHECK(typeof(player_id)='integer' AND player_id>0),
 season_number INTEGER NOT NULL CHECK(typeof(season_number)='integer' AND season_number>0),
 day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 56),
 public_match_id INTEGER NOT NULL REFERENCES match_lineup_result_receipts(public_match_id) ON DELETE CASCADE,
 competition_id TEXT NOT NULL,
 PRIMARY KEY(generation,player_id,season_number,day,public_match_id)
);
CREATE INDEX match_lineup_receipts_by_generation_id ON match_lineup_result_receipts(generation,public_match_id);
CREATE INDEX player_match_receipt_lookup_by_match ON player_match_receipt_lookup(public_match_id);
CREATE INDEX player_match_receipt_lookup_by_competition
 ON player_match_receipt_lookup(generation,player_id,competition_id,season_number,day,public_match_id);
CREATE TRIGGER player_match_receipt_lookup_source BEFORE INSERT ON player_match_receipt_lookup
WHEN NOT EXISTS (
 SELECT 1 FROM match_lineup_result_receipts r, json_each(r.receipt_json,'$.result.home.appearances') p
 WHERE r.public_match_id=NEW.public_match_id AND r.generation=NEW.generation
 AND r.season_number=NEW.season_number AND r.day=NEW.day
 AND json_extract(r.receipt_json,'$.fixture.competitionId')=NEW.competition_id
 AND json_extract(r.receipt_json,'$.result.home.kind')='real_xi'
 AND json_extract(p.value,'$.playerId') IS NEW.player_id
 UNION ALL
 SELECT 1 FROM match_lineup_result_receipts r, json_each(r.receipt_json,'$.result.away.appearances') p
 WHERE r.public_match_id=NEW.public_match_id AND r.generation=NEW.generation
 AND r.season_number=NEW.season_number AND r.day=NEW.day
 AND json_extract(r.receipt_json,'$.fixture.competitionId')=NEW.competition_id
 AND json_extract(r.receipt_json,'$.result.away.kind')='real_xi'
 AND json_extract(p.value,'$.playerId') IS NEW.player_id
)
BEGIN SELECT RAISE(ABORT,'lookup must match frozen appearance'); END;
CREATE TRIGGER player_match_receipt_lookup_immutable BEFORE UPDATE ON player_match_receipt_lookup
BEGIN SELECT RAISE(ABORT,'lookup immutable'); END;
CREATE TRIGGER player_match_receipt_lookup_reset_only BEFORE DELETE ON player_match_receipt_lookup
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'lookup reset only'); END;
-- A receipt with zero recorded appearances also needs an explicit coverage marker.
-- This is index completeness evidence, NEVER sporting publication authority.
CREATE TABLE player_match_receipt_lookup_coverage (
 public_match_id INTEGER PRIMARY KEY REFERENCES match_lineup_result_receipts(public_match_id) ON DELETE CASCADE,
 generation TEXT NOT NULL CHECK(length(generation)=36),
 season_number INTEGER NOT NULL CHECK(typeof(season_number)='integer' AND season_number>0),
 receipt_hash TEXT NOT NULL CHECK(length(receipt_hash)=64 AND receipt_hash NOT GLOB '*[^0-9a-f]*')
);
CREATE INDEX player_match_receipt_lookup_coverage_by_season
 ON player_match_receipt_lookup_coverage(generation,season_number,public_match_id);
CREATE TRIGGER player_match_receipt_lookup_coverage_source
 BEFORE INSERT ON player_match_receipt_lookup_coverage
WHEN NOT EXISTS (
 SELECT 1 FROM match_lineup_result_receipts r WHERE r.public_match_id=NEW.public_match_id
 AND r.generation=NEW.generation AND r.season_number=NEW.season_number AND r.receipt_hash=NEW.receipt_hash
 AND (SELECT COUNT(*) FROM player_match_receipt_lookup l WHERE l.public_match_id=r.public_match_id)=
  (CASE WHEN json_extract(r.receipt_json,'$.result.home.kind')='real_xi'
   THEN COALESCE(json_array_length(r.receipt_json,'$.result.home.appearances'),0) ELSE 0 END
   + CASE WHEN json_extract(r.receipt_json,'$.result.away.kind')='real_xi'
   THEN COALESCE(json_array_length(r.receipt_json,'$.result.away.appearances'),0) ELSE 0 END)
)
BEGIN SELECT RAISE(ABORT,'incomplete receipt lookup'); END;
CREATE TRIGGER player_match_receipt_lookup_coverage_immutable
 BEFORE UPDATE ON player_match_receipt_lookup_coverage
BEGIN SELECT RAISE(ABORT,'lookup coverage immutable'); END;
CREATE TRIGGER player_match_receipt_lookup_coverage_reset_only
 BEFORE DELETE ON player_match_receipt_lookup_coverage
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'lookup coverage reset only'); END;
CREATE TRIGGER index_frozen_player_appearances AFTER INSERT ON match_lineup_result_receipts
BEGIN
 INSERT INTO player_match_receipt_lookup(generation,player_id,season_number,day,public_match_id,competition_id)
 SELECT NEW.generation,json_extract(p.value,'$.playerId'),NEW.season_number,NEW.day,NEW.public_match_id,
 json_extract(NEW.receipt_json,'$.fixture.competitionId')
 FROM json_each(NEW.receipt_json,'$.result.home.appearances') p
 WHERE json_extract(NEW.receipt_json,'$.result.home.kind')='real_xi'
 UNION ALL
 SELECT NEW.generation,json_extract(p.value,'$.playerId'),NEW.season_number,NEW.day,NEW.public_match_id,
 json_extract(NEW.receipt_json,'$.fixture.competitionId')
 FROM json_each(NEW.receipt_json,'$.result.away.appearances') p
 WHERE json_extract(NEW.receipt_json,'$.result.away.kind')='real_xi';
 INSERT INTO player_match_receipt_lookup_coverage(public_match_id,generation,season_number,receipt_hash)
 VALUES(NEW.public_match_id,NEW.generation,NEW.season_number,NEW.receipt_hash);
END;

-- Independent qualification attestation, written ONLY by the verified owner
-- approval transaction. It links the exact replay-verified archive/summary
-- and approval request to the immutable next-season membership.
CREATE TABLE season_membership_approval_proofs (
 generation TEXT NOT NULL,
 target_season INTEGER NOT NULL,
 source_summary_hash TEXT NOT NULL CHECK(length(source_summary_hash)=64 AND source_summary_hash NOT GLOB '*[^0-9a-f]*'),
 operation_id TEXT NOT NULL UNIQUE REFERENCES admin_operations(id),
 PRIMARY KEY(generation,target_season),
 FOREIGN KEY(generation,target_season) REFERENCES season_membership_approvals(generation,target_season) ON DELETE CASCADE
);
CREATE TRIGGER season_membership_proof_source BEFORE INSERT ON season_membership_approval_proofs
WHEN NOT EXISTS (
 SELECT 1 FROM season_membership_approvals a
 JOIN season_archive_summaries s ON s.generation=a.generation AND s.season_number=a.target_season-1
  AND s.archive_hash=a.source_archive_hash AND s.summary_hash=NEW.source_summary_hash
 JOIN admin_operations o ON o.id=NEW.operation_id AND o.generation=a.generation
  AND o.account_id=a.approved_by AND o.created_at=a.approved_at AND o.command='approve-qualified-season-v1'
 JOIN world_state w ON w.id=1 AND w.generation=a.generation AND w.season_number=a.target_season-1
  AND w.phase='closed' AND w.day=56 AND w.revision=o.resulting_revision
 WHERE a.generation=NEW.generation AND a.target_season=NEW.target_season
 AND o.resulting_revision=o.expected_revision+1
)
BEGIN SELECT RAISE(ABORT,'qualification proof requires guarded approval'); END;
CREATE TRIGGER season_membership_proof_immutable BEFORE UPDATE ON season_membership_approval_proofs
BEGIN SELECT RAISE(ABORT,'qualification proof immutable'); END;
CREATE TRIGGER season_membership_proof_reset_only BEFORE DELETE ON season_membership_approval_proofs
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'qualification proof reset only'); END;

-- A closed-season fast-read seal is produced only from an independently
-- replayed, closed archive with COMPLETE derived receipt coverage. No stats
-- or results are copied. Legacy seasons remain on the verified replay path
-- until explicitly reconciled and attested.
CREATE TABLE season_player_read_seals (
 generation TEXT NOT NULL CHECK(length(generation)=36),
 season_number INTEGER NOT NULL CHECK(typeof(season_number)='integer' AND season_number>0),
 archive_hash TEXT NOT NULL CHECK(length(archive_hash)=64 AND archive_hash NOT GLOB '*[^0-9a-f]*'),
 summary_hash TEXT NOT NULL CHECK(length(summary_hash)=64 AND summary_hash NOT GLOB '*[^0-9a-f]*'),
 verified_revision INTEGER NOT NULL CHECK(typeof(verified_revision)='integer' AND verified_revision>=0),
 PRIMARY KEY(generation,season_number),
 FOREIGN KEY(generation,season_number) REFERENCES seasons(generation,season_number) ON DELETE RESTRICT
);
CREATE TRIGGER season_player_read_seal_source BEFORE INSERT ON season_player_read_seals
WHEN NOT EXISTS (
 SELECT 1 FROM world_state w JOIN season_archives a
  ON a.generation=w.generation AND a.season_number=NEW.season_number
 JOIN season_archive_summaries s ON s.season_number=a.season_number
  AND s.generation=a.generation AND s.archive_hash=a.archive_hash
 JOIN season_admin_events e ON e.season_number=a.season_number AND e.event_id='season:close'
  AND e.kind='close-season' AND e.status='completed' AND e.receipt_hash=a.archive_hash
 WHERE w.id=1 AND w.generation=NEW.generation AND w.revision=NEW.verified_revision
 AND (a.season_number<w.season_number OR
      (a.season_number=w.season_number AND w.phase='closed' AND w.day=56))
 AND a.archive_hash=NEW.archive_hash AND s.summary_hash=NEW.summary_hash
 AND a.results_count=4082 AND a.days_count=56 AND a.ties_count=54
 AND (SELECT COUNT(*) FROM match_lineup_result_receipts r WHERE r.generation=a.generation AND r.season_number=a.season_number)=a.results_count
 AND (SELECT COUNT(*) FROM player_match_receipt_lookup_coverage c WHERE c.generation=a.generation AND c.season_number=a.season_number)=a.results_count
)
BEGIN SELECT RAISE(ABORT,'closed read seal requires complete verified source'); END;
CREATE TRIGGER season_player_read_seal_immutable BEFORE UPDATE ON season_player_read_seals
BEGIN SELECT RAISE(ABORT,'closed read seal immutable'); END;
CREATE TRIGGER season_player_read_seal_reset_only BEFORE DELETE ON season_player_read_seals
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'closed read seal reset only'); END;
CREATE TRIGGER sealed_season_no_additional_receipts BEFORE INSERT ON match_lineup_result_receipts
WHEN EXISTS(SELECT 1 FROM season_player_read_seals s WHERE s.generation=NEW.generation AND s.season_number=NEW.season_number)
BEGIN SELECT RAISE(ABORT,'sealed season cannot gain additional receipts'); END;

-- Exact career boundary for future lifecycle retirement writes. This does
-- not age, retire, renew, pay or otherwise modify a player.
CREATE TABLE player_retirement_seasons (
 generation TEXT NOT NULL CHECK(length(generation)=36),
 player_id INTEGER NOT NULL REFERENCES generated_players(id) ON DELETE RESTRICT,
 last_active_season INTEGER NOT NULL CHECK(typeof(last_active_season)='integer' AND last_active_season>0),
 PRIMARY KEY(generation,player_id)
);
CREATE TRIGGER record_player_retirement_season AFTER UPDATE OF payload_json ON generated_players
WHEN json_extract(OLD.payload_json,'$.career_status')='active'
 AND json_extract(NEW.payload_json,'$.career_status')='retired'
 AND EXISTS(SELECT 1 FROM world_state WHERE id=1 AND phase='closed' AND day=56 AND season_number>0)
BEGIN
 INSERT INTO player_retirement_seasons(generation,player_id,last_active_season)
 SELECT generation,NEW.id,season_number FROM world_state WHERE id=1;
END;
CREATE TRIGGER player_retirement_season_immutable BEFORE UPDATE ON player_retirement_seasons
BEGIN SELECT RAISE(ABORT,'recorded retirement immutable'); END;
CREATE TRIGGER player_retirement_season_reset_only BEFORE DELETE ON player_retirement_seasons
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'recorded retirement reset only'); END;

-- Active read attestation: the existing guarded day/calendar writer publishes
-- the exact verified prefix, with full appearance-index coverage, in its
-- existing transaction. No fixture or score is generated here.
CREATE TABLE season_player_read_prefixes (
 generation TEXT NOT NULL CHECK(length(generation)=36),
 season_number INTEGER NOT NULL CHECK(typeof(season_number)='integer' AND season_number>0),
 through_day INTEGER NOT NULL CHECK(typeof(through_day)='integer' AND through_day BETWEEN 1 AND 56),
 calendar_hash TEXT NOT NULL CHECK(length(calendar_hash)=64 AND calendar_hash NOT GLOB '*[^0-9a-f]*'),
 days_hash TEXT NOT NULL CHECK(length(days_hash)=64 AND days_hash NOT GLOB '*[^0-9a-f]*'),
 results_count INTEGER NOT NULL CHECK(typeof(results_count)='integer' AND results_count BETWEEN 0 AND 4082),
 verified_revision INTEGER NOT NULL CHECK(typeof(verified_revision)='integer' AND verified_revision>0),
 operation_id TEXT NOT NULL UNIQUE REFERENCES admin_operations(id),
 PRIMARY KEY(generation,season_number,through_day),
 FOREIGN KEY(generation,season_number) REFERENCES seasons(generation,season_number) ON DELETE RESTRICT
);
CREATE TRIGGER season_player_read_prefix_source BEFORE INSERT ON season_player_read_prefixes
WHEN NOT EXISTS (
 SELECT 1 FROM world_state w JOIN season_calendars c ON c.season_number=w.season_number
 JOIN admin_operations o ON o.id=NEW.operation_id AND o.generation=w.generation
  AND o.resulting_revision=w.revision AND o.expected_revision=o.resulting_revision-1
  AND o.command IN ('publish-international-calendar-v1','advance-season-v1','start-season-v1')
 WHERE w.id=1 AND w.generation=NEW.generation AND w.season_number=NEW.season_number
 AND w.phase='active' AND w.day=NEW.through_day AND w.revision=NEW.verified_revision
 AND c.calendar_hash=NEW.calendar_hash
 AND json_extract(o.outcome_json,'$.world.generation')=w.generation
 AND json_extract(o.outcome_json,'$.world.seasonNumber')=w.season_number
 AND json_extract(o.outcome_json,'$.world.revision')=w.revision
 AND json_extract(o.outcome_json,'$.world.phase')='active'
 AND json_extract(o.outcome_json,'$.world.day')=w.day
 AND (SELECT COUNT(*) FROM season_lineup_day_outcomes d WHERE d.generation=w.generation
  AND d.season_number=w.season_number AND d.calendar_hash=c.calendar_hash AND d.day<=w.day)=w.day
 AND (SELECT COUNT(*) FROM season_lineup_day_outcomes d WHERE d.generation=w.generation
  AND d.season_number=w.season_number)=w.day
 AND (SELECT COALESCE(SUM(json_array_length(d.outcome_json,'$.results')),0) FROM season_lineup_day_outcomes d
  WHERE d.generation=w.generation AND d.season_number=w.season_number)=NEW.results_count
 AND (SELECT COUNT(*) FROM match_lineup_result_receipts r WHERE r.generation=w.generation
  AND r.season_number=w.season_number AND r.day<=w.day)=NEW.results_count
 AND (SELECT COUNT(*) FROM match_lineup_result_receipts r WHERE r.generation=w.generation
  AND r.season_number=w.season_number)=NEW.results_count
 AND (SELECT COUNT(*) FROM player_match_receipt_lookup_coverage v WHERE v.generation=w.generation
  AND v.season_number=w.season_number)=NEW.results_count
)
BEGIN SELECT RAISE(ABORT,'active read prefix requires verified complete publication'); END;
CREATE TRIGGER season_player_read_prefix_immutable BEFORE UPDATE ON season_player_read_prefixes
BEGIN SELECT RAISE(ABORT,'active read prefix immutable'); END;
CREATE TRIGGER season_player_read_prefix_reset_only BEFORE DELETE ON season_player_read_prefixes
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'active read prefix reset only'); END;
CREATE TRIGGER attested_prefix_no_late_receipts BEFORE INSERT ON match_lineup_result_receipts
WHEN EXISTS(SELECT 1 FROM season_player_read_prefixes s WHERE s.generation=NEW.generation
 AND s.season_number=NEW.season_number AND s.through_day>=NEW.day)
BEGIN SELECT RAISE(ABORT,'attested day cannot gain additional receipts'); END;

-- Compact club History/Records projection. Derived exactly once from the
-- independently replayed archive (never an alternative sporting authority).
CREATE TABLE season_club_read_projections (
 generation TEXT NOT NULL CHECK(length(generation)=36),
 season_number INTEGER NOT NULL CHECK(season_number>0),
 club_id TEXT NOT NULL CHECK(substr(club_id,1,instr(club_id,'-')-1) IN ('IT','ENG','ES','DE','FR','PT','NL','BR')
  AND CAST(substr(club_id,instr(club_id,'-')+1) AS INTEGER) BETWEEN 1 AND 40
  AND CAST(CAST(substr(club_id,instr(club_id,'-')+1) AS INTEGER) AS TEXT)=substr(club_id,instr(club_id,'-')+1)),
 archive_hash TEXT NOT NULL CHECK(length(archive_hash)=64 AND archive_hash NOT GLOB '*[^0-9a-f]*'),
 summary_hash TEXT NOT NULL CHECK(length(summary_hash)=64 AND summary_hash NOT GLOB '*[^0-9a-f]*'),
 projection_hash TEXT NOT NULL CHECK(length(projection_hash)=64 AND projection_hash NOT GLOB '*[^0-9a-f]*'),
 projection_json TEXT NOT NULL CHECK(json_valid(projection_json) AND json_type(projection_json)='object'
  AND json_extract(projection_json,'$.season')=season_number AND json_type(projection_json,'$.memberships')='array'
  AND json_type(projection_json,'$.matches')='array' AND json_type(projection_json,'$.players') IN ('array','null')),
 verified_revision INTEGER NOT NULL CHECK(verified_revision>=0),
 PRIMARY KEY(generation,club_id,season_number),
 FOREIGN KEY(generation,season_number) REFERENCES seasons(generation,season_number) ON DELETE RESTRICT
);
CREATE INDEX season_club_read_by_season ON season_club_read_projections(generation,season_number);
CREATE TABLE season_club_read_seals (
 generation TEXT NOT NULL,season_number INTEGER NOT NULL,archive_hash TEXT NOT NULL,
 summary_hash TEXT NOT NULL,verified_revision INTEGER NOT NULL,
 PRIMARY KEY(generation,season_number),
 FOREIGN KEY(generation,season_number) REFERENCES seasons(generation,season_number) ON DELETE RESTRICT
);
CREATE TRIGGER season_club_projection_source BEFORE INSERT ON season_club_read_projections
WHEN EXISTS(SELECT 1 FROM season_club_read_seals s WHERE s.generation=NEW.generation AND s.season_number=NEW.season_number)
 OR NOT EXISTS (
 SELECT 1 FROM world_state w JOIN season_archives a ON a.generation=w.generation AND a.season_number=NEW.season_number
 JOIN season_archive_summaries u ON u.season_number=a.season_number AND u.generation=a.generation AND u.archive_hash=a.archive_hash
 JOIN season_admin_events e ON e.season_number=a.season_number AND e.event_id='season:close' AND e.kind='close-season'
  AND e.status='completed' AND e.receipt_hash=a.archive_hash
 WHERE w.id=1 AND w.generation=NEW.generation AND w.revision=NEW.verified_revision
 AND (a.season_number<w.season_number OR (a.season_number=w.season_number AND w.phase='closed' AND w.day=56))
 AND a.archive_hash=NEW.archive_hash AND u.summary_hash=NEW.summary_hash
 AND a.results_count=4082 AND a.days_count=56 AND a.ties_count=54)
BEGIN SELECT RAISE(ABORT,'club projection requires unsealed closed archive'); END;
CREATE TRIGGER season_club_read_seal_source BEFORE INSERT ON season_club_read_seals
WHEN NOT EXISTS (SELECT 1 FROM world_state w WHERE w.id=1 AND w.generation=NEW.generation AND w.revision=NEW.verified_revision)
 OR (SELECT COUNT(*) FROM season_club_read_projections p WHERE p.generation=NEW.generation AND p.season_number=NEW.season_number)<>320
 OR (SELECT COUNT(*) FROM season_club_read_projections p WHERE p.generation=NEW.generation AND p.season_number=NEW.season_number
  AND p.archive_hash=NEW.archive_hash AND p.summary_hash=NEW.summary_hash AND p.verified_revision=NEW.verified_revision)<>320
BEGIN SELECT RAISE(ABORT,'club read seal requires complete archive projections'); END;
CREATE TRIGGER season_club_read_projections_immutable BEFORE UPDATE ON season_club_read_projections
BEGIN SELECT RAISE(ABORT,'club archive read immutable'); END;
CREATE TRIGGER season_club_read_projections_reset_only BEFORE DELETE ON season_club_read_projections
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'club archive read reset only'); END;
CREATE TRIGGER season_club_read_seals_immutable BEFORE UPDATE ON season_club_read_seals
BEGIN SELECT RAISE(ABORT,'club archive read immutable'); END;
CREATE TRIGGER season_club_read_seals_reset_only BEFORE DELETE ON season_club_read_seals
WHEN NOT EXISTS (SELECT 1 FROM world_reset_permits p JOIN world_state w ON w.id=1
 WHERE p.generation=OLD.generation AND w.generation<>OLD.generation
 AND w.season_number=0 AND w.day=0 AND w.revision=0 AND w.phase='unstarted')
BEGIN SELECT RAISE(ABORT,'club archive read reset only'); END;
