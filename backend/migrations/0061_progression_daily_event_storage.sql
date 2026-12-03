-- D12-F4: additive private admission evidence. No backfill or official scheduler.
-- Isolated destination processing and reconciliation only; no official hook.
CREATE TABLE progression_generation_pins (
 generation TEXT PRIMARY KEY NOT NULL CHECK(length(generation)=36),
 ruleset_version TEXT NOT NULL CHECK(length(ruleset_version) BETWEEN 1 AND 128),
 draw_key_version TEXT NOT NULL CHECK(length(draw_key_version) BETWEEN 1 AND 128),
 key_check TEXT NOT NULL CHECK(length(key_check)=64 AND key_check NOT GLOB '*[^0-9a-f]*'),
 ruleset_hash TEXT NOT NULL CHECK(length(ruleset_hash)=64 AND ruleset_hash NOT GLOB '*[^0-9a-f]*')
);
CREATE TRIGGER progression_generation_pin_guard BEFORE INSERT ON progression_generation_pins
WHEN NOT EXISTS(SELECT 1 FROM world_state WHERE id=1 AND generation=NEW.generation)
 OR EXISTS(SELECT 1 FROM player_progression_state h WHERE h.ruleset_version<>NEW.ruleset_version
 OR h.draw_key_version<>NEW.draw_key_version OR h.key_check<>NEW.key_check OR h.ruleset_hash<>NEW.ruleset_hash)
BEGIN SELECT RAISE(ABORT,'invalid progression generation pin'); END;
CREATE TRIGGER progression_generation_pin_no_update BEFORE UPDATE ON progression_generation_pins
BEGIN SELECT RAISE(ABORT,'immutable progression pin'); END;
CREATE TRIGGER progression_generation_pin_no_delete BEFORE DELETE ON progression_generation_pins
BEGIN SELECT RAISE(ABORT,'immutable progression pin'); END;
CREATE TRIGGER progression_initialization_pin_guard BEFORE INSERT ON player_progression_state
WHEN EXISTS(SELECT 1 FROM progression_generation_pins g WHERE g.generation=NEW.baseline_world_generation
 AND (g.ruleset_version<>NEW.ruleset_version OR g.draw_key_version<>NEW.draw_key_version
 OR g.key_check<>NEW.key_check OR g.ruleset_hash<>NEW.ruleset_hash))
BEGIN SELECT RAISE(ABORT,'progression generation pin mismatch'); END;
CREATE TABLE progression_daily_events (
 event_id TEXT PRIMARY KEY NOT NULL,
 generation TEXT NOT NULL REFERENCES progression_generation_pins(generation) ON DELETE RESTRICT,
 season INTEGER NOT NULL CHECK(typeof(season)='integer' AND season>=1),
 day INTEGER NOT NULL CHECK(typeof(day)='integer' AND day BETWEEN 1 AND 56),
 source_revision INTEGER NOT NULL CHECK(typeof(source_revision)='integer' AND source_revision BETWEEN 0 AND 9007199254740990),
 scope_hash TEXT NOT NULL CHECK(length(scope_hash)=64 AND scope_hash NOT GLOB '*[^0-9a-f]*'),
 expected_count INTEGER NOT NULL CHECK(typeof(expected_count)='integer' AND expected_count>=0),
 source_snapshot_json TEXT NOT NULL CHECK(json_valid(source_snapshot_json)),
 source_participants_hash TEXT NOT NULL,
 source_rules_hash TEXT NOT NULL,
 phase TEXT NOT NULL DEFAULT 'Pending' CHECK(phase IN ('Pending','Frozen','Processing','Reconciliation','Completed')),
 manifest_root TEXT CHECK(manifest_root IS NULL OR (length(manifest_root)=64 AND manifest_root NOT GLOB '*[^0-9a-f]*')),
 receipt_root TEXT CHECK(receipt_root IS NULL OR (length(receipt_root)=64 AND receipt_root NOT GLOB '*[^0-9a-f]*')),
 completed_at_ms INTEGER CHECK(completed_at_ms IS NULL OR (typeof(completed_at_ms)='integer' AND completed_at_ms>0)),
 CHECK((phase='Completed')=(receipt_root IS NOT NULL)),
 CHECK((phase='Completed')=(completed_at_ms IS NOT NULL)),
 CHECK(event_id=json_array('progression-daily-v1',generation,season,day)),
 CHECK((phase='Pending')=(manifest_root IS NULL)),
 UNIQUE(generation,season,day)
);
CREATE TRIGGER progression_daily_event_insert_guard BEFORE INSERT ON progression_daily_events
WHEN NEW.phase<>'Pending' OR NOT EXISTS(SELECT 1 FROM world_state w WHERE w.id=1
 AND w.generation=NEW.generation AND w.revision=NEW.source_revision AND w.season_number=NEW.season
 AND w.day+1=NEW.day AND ((w.day=0 AND w.phase='preparing') OR (w.day>=1 AND w.phase='active')))
 OR NOT EXISTS(SELECT 1 FROM seasons s WHERE s.season_number=NEW.season AND s.generation=NEW.generation
 AND s.snapshot_json=NEW.source_snapshot_json AND s.participants_hash=NEW.source_participants_hash AND s.rules_hash=NEW.source_rules_hash)
 OR EXISTS(SELECT 1 FROM opening_world_staging)
 OR EXISTS(SELECT 1 FROM progression_daily_events e WHERE e.generation=NEW.generation AND e.phase<>'Completed')
 OR NEW.expected_count<>(SELECT COUNT(*) FROM generated_players p WHERE p.entry_season<=NEW.season AND json_extract(p.payload_json,'$.career_status')='active')
BEGIN SELECT RAISE(ABORT,'invalid daily event source'); END;
CREATE TABLE progression_daily_manifest (
 event_id TEXT NOT NULL REFERENCES progression_daily_events(event_id) ON DELETE RESTRICT,
 player_id INTEGER NOT NULL REFERENCES player_progression_state(player_id) ON DELETE RESTRICT,
 frozen_payload_json TEXT NOT NULL CHECK(json_valid(frozen_payload_json)),
 frozen_xp_json TEXT NOT NULL CHECK(json_valid(frozen_xp_json) AND json_type(frozen_xp_json)='array'),
 origin_generation TEXT NOT NULL CHECK(length(origin_generation)=36),
 entry_season INTEGER NOT NULL CHECK(typeof(entry_season)='integer' AND entry_season>=0),
 prior_sequence INTEGER NOT NULL CHECK(typeof(prior_sequence)='integer' AND prior_sequence>=0),
 contract_id INTEGER,
 club_key TEXT,
 training_club TEXT,
 affiliation_episode TEXT CHECK(affiliation_episode IS NULL OR (json_valid(affiliation_episode) AND json_array_length(affiliation_episode)=3)),
 training_revision INTEGER,
 training_config_json TEXT CHECK(training_config_json IS NULL OR json_valid(training_config_json)),
 training_input_json TEXT CHECK(training_input_json IS NULL OR json_valid(training_input_json)),
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64 AND request_hash NOT GLOB '*[^0-9a-f]*'),
 before_hash TEXT NOT NULL CHECK(length(before_hash)=64 AND before_hash NOT GLOB '*[^0-9a-f]*'),
 after_hash TEXT NOT NULL CHECK(length(after_hash)=64 AND after_hash NOT GLOB '*[^0-9a-f]*'),
 history_hash TEXT NOT NULL CHECK(length(history_hash)=64 AND history_hash NOT GLOB '*[^0-9a-f]*'),
 derived_hash TEXT NOT NULL CHECK(length(derived_hash)=64 AND derived_hash NOT GLOB '*[^0-9a-f]*'),
 change_count INTEGER NOT NULL CHECK(typeof(change_count)='integer' AND change_count BETWEEN 0 AND 20),
 training_freeze_hash TEXT CHECK(training_freeze_hash IS NULL OR (length(training_freeze_hash)=64 AND training_freeze_hash NOT GLOB '*[^0-9a-f]*')),
 CHECK((contract_id IS NULL)=(club_key IS NULL)),
 CHECK(training_club IS NULL OR training_club=club_key),
 CHECK((training_club IS NULL)=(training_input_json IS NULL)),
 CHECK((training_club IS NULL)=(affiliation_episode IS NULL)),
 CHECK((training_revision IS NULL)=(training_config_json IS NULL)),
 CHECK(training_club IS NOT NULL OR training_revision IS NULL),
 CHECK((training_club IS NULL)=(training_freeze_hash IS NULL)),
 PRIMARY KEY(event_id,player_id)
);
CREATE TRIGGER progression_daily_manifest_insert_guard BEFORE INSERT ON progression_daily_manifest
WHEN NOT EXISTS(SELECT 1 FROM progression_daily_events e JOIN world_state w ON w.id=1
 JOIN generated_players p ON p.id=NEW.player_id JOIN player_progression_state h ON h.player_id=p.id
 JOIN progression_generation_pins g ON g.generation=e.generation
 JOIN player_progression_baselines b ON b.player_id=p.id
 WHERE e.event_id=NEW.event_id AND e.phase='Pending' AND w.generation=e.generation
 AND w.revision=e.source_revision AND w.season_number=e.season AND w.day+1=e.day
 AND p.entry_season<=e.season AND json_extract(p.payload_json,'$.career_status')='active'
 AND p.payload_json=NEW.frozen_payload_json AND p.world_generation=NEW.origin_generation AND p.entry_season=NEW.entry_season AND h.ruleset_hash=g.ruleset_hash
 AND h.key_check=g.key_check AND h.draw_key_version=g.draw_key_version AND h.ruleset_version=g.ruleset_version)
 OR NEW.player_id<=COALESCE((SELECT MAX(player_id) FROM progression_daily_manifest WHERE event_id=NEW.event_id),0)
 OR (SELECT COUNT(*) FROM progression_daily_manifest WHERE event_id=NEW.event_id)>=(SELECT expected_count FROM progression_daily_events WHERE event_id=NEW.event_id)
BEGIN SELECT RAISE(ABORT,'invalid daily manifest member'); END;
CREATE TRIGGER progression_daily_manifest_no_update BEFORE UPDATE ON progression_daily_manifest
BEGIN SELECT RAISE(ABORT,'immutable daily manifest'); END;
CREATE TRIGGER progression_daily_manifest_no_delete BEFORE DELETE ON progression_daily_manifest
BEGIN SELECT RAISE(ABORT,'immutable daily manifest'); END;
CREATE TRIGGER progression_daily_event_no_delete BEFORE DELETE ON progression_daily_events
BEGIN SELECT RAISE(ABORT,'immutable daily event'); END;
-- Stored member evidence must still match all canonical source rows at seal.
-- The NEXT relation uses the same destination tick as effective-player-contracts.mjs.
-- Match the same episode rule as training-authority.ts: a contiguous
-- same-club renewal on expiry preserves the original episode.
CREATE VIEW progression_contract_episodes AS
 WITH previous AS (
 SELECT c.id,c.player_id,c.world_generation,c.club_key,c.start_tick,
 LAG(c.club_key) OVER chain AS prior_club,
 LAG(COALESCE(c.closed_tick,c.scheduled_end_tick)) OVER chain AS prior_end,
 LAG(c.close_reason) OVER chain AS prior_reason
 FROM player_signed_contracts c
 WINDOW chain AS (PARTITION BY c.world_generation,c.player_id ORDER BY c.start_tick,c.id)
 )
 SELECT id,player_id,world_generation,club_key,
 MAX(CASE WHEN prior_club=club_key AND prior_end=start_tick AND prior_reason='expiry' THEN NULL ELSE id END)
 OVER(PARTITION BY world_generation,player_id ORDER BY start_tick,id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS episode_id
 FROM previous;
CREATE VIEW progression_stale_daily_scope AS
 SELECT d.event_id FROM progression_daily_events d
 WHERE NOT EXISTS(SELECT 1 FROM seasons s WHERE s.season_number=d.season AND s.generation=d.generation
 AND s.snapshot_json=d.source_snapshot_json AND s.participants_hash=d.source_participants_hash AND s.rules_hash=d.source_rules_hash)
 OR EXISTS(SELECT 1 FROM opening_world_staging);
-- D1 limits compound SELECT to five terms and expression depth to 100.
-- Separate the six checks into ordinary views; each individual query is
-- independently bounded and does not expand a compound SELECT.
CREATE VIEW progression_stale_daily_payload AS
SELECT m.event_id,m.player_id FROM progression_daily_manifest m
 JOIN generated_players p ON p.id=m.player_id
 WHERE p.payload_json<>m.frozen_payload_json OR p.world_generation<>m.origin_generation OR p.entry_season<>m.entry_season
 OR json_extract(p.payload_json,'$.career_status') IS NOT 'active';
CREATE VIEW progression_stale_daily_scope_sequence AS
 SELECT m.event_id,m.player_id FROM progression_daily_manifest m
 WHERE EXISTS(SELECT 1 FROM progression_stale_daily_scope s WHERE s.event_id=m.event_id)
 OR m.prior_sequence<>(SELECT COALESCE(MAX(r.event_sequence),0) FROM player_progression_event_receipts r WHERE r.player_id=m.player_id);
CREATE VIEW progression_stale_daily_xp AS
 SELECT m.event_id,m.player_id FROM progression_daily_manifest m
 WHERE (SELECT COUNT(*) FROM player_attribute_xp_state x WHERE x.player_id=m.player_id)<>json_array_length(m.frozen_xp_json)
 OR (SELECT COUNT(DISTINCT json_extract(j.value,'$.attribute')) FROM json_each(m.frozen_xp_json) j)<>json_array_length(m.frozen_xp_json)
 OR EXISTS(SELECT 1 FROM json_each(m.frozen_xp_json) j LEFT JOIN player_attribute_xp_state x
 ON x.player_id=m.player_id AND x.attribute_id=json_extract(j.value,'$.attribute')
 WHERE x.attribute_id IS NULL OR x.residual_units IS NOT json_extract(j.value,'$.residual')
 OR x.threshold_units IS NOT json_extract(j.value,'$.threshold') OR x.threshold_sequence IS NOT json_extract(j.value,'$.sequence'));
CREATE VIEW progression_stale_daily_contract AS
 SELECT m.event_id,m.player_id FROM progression_daily_manifest m JOIN progression_daily_events e ON e.event_id=m.event_id
 WHERE (SELECT COUNT(*) FROM player_signed_contracts t WHERE t.player_id=m.player_id AND t.world_generation=e.generation
 AND t.start_tick<=(e.season-1)*56+e.day-1 AND t.scheduled_end_tick>(e.season-1)*56+e.day-1
 AND (t.closed_tick IS NULL OR t.closed_tick>(e.season-1)*56+e.day-1))<>(m.contract_id IS NOT NULL)
 OR (m.contract_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM player_signed_contracts t
 WHERE t.id=m.contract_id AND t.player_id=m.player_id AND t.world_generation=e.generation AND t.club_key=m.club_key
 AND t.start_tick<=(e.season-1)*56+e.day-1 AND t.scheduled_end_tick>(e.season-1)*56+e.day-1
 AND (t.closed_tick IS NULL OR t.closed_tick>(e.season-1)*56+e.day-1)));
CREATE VIEW progression_stale_daily_episode AS
 SELECT m.event_id,m.player_id FROM progression_daily_manifest m JOIN progression_daily_events e ON e.event_id=m.event_id
 WHERE m.training_club IS NOT NULL AND NOT EXISTS(SELECT 1 FROM progression_contract_episodes t
 WHERE t.id=m.contract_id AND t.player_id=m.player_id AND t.world_generation=e.generation AND t.club_key=m.training_club
 AND json_array(e.generation,m.training_club,t.episode_id)=m.affiliation_episode);
CREATE VIEW progression_stale_daily_config AS
 SELECT m.event_id,m.player_id FROM progression_daily_manifest m JOIN progression_daily_events e ON e.event_id=m.event_id
 WHERE m.training_club IS NOT NULL AND ((e.phase='Pending' AND (SELECT MAX(revision) FROM club_training_revisions r
 WHERE r.generation=e.generation AND r.club_key=m.training_club) IS NOT m.training_revision)
 OR (m.training_revision IS NOT NULL AND NOT EXISTS(SELECT 1 FROM club_training_revisions r
 WHERE r.generation=e.generation AND r.club_key=m.training_club AND r.revision=m.training_revision AND r.config_json=m.training_config_json)));
-- Convenience observation only. The mutating guards below check the
-- component views separately to keep their query trees shallow.
CREATE VIEW progression_stale_daily_members AS
 SELECT m.event_id,m.player_id FROM progression_daily_manifest m
 WHERE CASE
 WHEN EXISTS(SELECT 1 FROM progression_stale_daily_payload x WHERE x.event_id=m.event_id AND x.player_id=m.player_id) THEN 1
 WHEN EXISTS(SELECT 1 FROM progression_stale_daily_scope_sequence x WHERE x.event_id=m.event_id AND x.player_id=m.player_id) THEN 1
 WHEN EXISTS(SELECT 1 FROM progression_stale_daily_xp x WHERE x.event_id=m.event_id AND x.player_id=m.player_id) THEN 1
 WHEN EXISTS(SELECT 1 FROM progression_stale_daily_contract x WHERE x.event_id=m.event_id AND x.player_id=m.player_id) THEN 1
 WHEN EXISTS(SELECT 1 FROM progression_stale_daily_episode x WHERE x.event_id=m.event_id AND x.player_id=m.player_id) THEN 1
 WHEN EXISTS(SELECT 1 FROM progression_stale_daily_config x WHERE x.event_id=m.event_id AND x.player_id=m.player_id) THEN 1
 ELSE 0 END=1;
-- While an isolated freeze is being assembled, reject conflicting training
-- saves/reconciliations rather than partially freeze two config revisions.
-- Once Frozen, normal append-only revisions may be saved for later days.
CREATE TRIGGER progression_pending_training_cutoff BEFORE INSERT ON club_training_revisions
WHEN EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=NEW.generation AND d.phase='Pending'
 AND (d.day BETWEEN 8 AND 31 OR d.day BETWEEN 34 AND 54))
BEGIN SELECT RAISE(ABORT,'daily training cutoff pending; retry after freeze'); END;
-- Exact per-member receipt coverage, not just a global count.
CREATE VIEW progression_missing_daily_receipts AS
 SELECT m.event_id,m.player_id FROM progression_daily_manifest m
 JOIN progression_daily_events d ON d.event_id=m.event_id
 LEFT JOIN player_progression_event_receipts r ON r.event_id=m.event_id AND r.player_id=m.player_id
 WHERE r.player_id IS NULL OR r.request_hash<>m.request_hash OR r.before_hash<>m.before_hash
 OR r.after_hash<>m.after_hash OR r.change_count<>m.change_count OR r.event_sequence<>m.prior_sequence+1
 OR r.world_generation<>d.generation OR r.world_revision<>d.source_revision OR r.season<>d.season OR r.day<>d.day
 OR r.change_count<>(SELECT COUNT(*) FROM player_attribute_progression_history h WHERE h.event_id=m.event_id AND h.player_id=m.player_id);
CREATE TABLE progression_daily_reconciliation_evidence (
 event_id TEXT NOT NULL,
 player_id INTEGER NOT NULL,
 proof_sequence INTEGER NOT NULL CHECK(typeof(proof_sequence)='integer' AND proof_sequence>=1),
 observed_payload_json TEXT NOT NULL CHECK(json_valid(observed_payload_json)),
 observed_xp_json TEXT NOT NULL CHECK(json_valid(observed_xp_json) AND json_type(observed_xp_json)='array'),
 observed_history_json TEXT NOT NULL CHECK(json_valid(observed_history_json) AND json_type(observed_history_json)='array'),
 state_hash TEXT NOT NULL CHECK(length(state_hash)=64 AND state_hash NOT GLOB '*[^0-9a-f]*'),
 history_hash TEXT NOT NULL CHECK(length(history_hash)=64 AND history_hash NOT GLOB '*[^0-9a-f]*'),
 derived_hash TEXT NOT NULL CHECK(length(derived_hash)=64 AND derived_hash NOT GLOB '*[^0-9a-f]*'),
 committed_at_ms INTEGER NOT NULL CHECK(typeof(committed_at_ms)='integer' AND committed_at_ms>0),
 index_revision INTEGER NOT NULL CHECK(typeof(index_revision)='integer' AND index_revision>=0),
 index_version TEXT NOT NULL,
 index_value INTEGER,
 PRIMARY KEY(event_id,player_id,proof_sequence),
 FOREIGN KEY(event_id,player_id) REFERENCES progression_daily_manifest(event_id,player_id) ON DELETE RESTRICT
);
-- Preserve every prior observation. Only the latest proof is considered
-- at the barrier, and a superseding proof can change derived index facts only.
CREATE VIEW progression_daily_reconciliation AS
 SELECT q.* FROM progression_daily_reconciliation_evidence q
 WHERE q.proof_sequence=(SELECT MAX(p.proof_sequence) FROM progression_daily_reconciliation_evidence p
 WHERE p.event_id=q.event_id AND p.player_id=q.player_id);
-- Compare observations to authoritative rows, including exact set equality.
CREATE VIEW progression_stale_daily_reconciliation AS
 SELECT o.event_id,o.player_id FROM progression_daily_reconciliation o
 JOIN progression_daily_manifest m ON m.event_id=o.event_id AND m.player_id=o.player_id
 JOIN generated_players p ON p.id=o.player_id
 LEFT JOIN player_market_values v ON v.player_id=o.player_id
 LEFT JOIN player_progression_event_receipts r ON r.event_id=o.event_id AND r.player_id=o.player_id
 WHERE p.payload_json<>o.observed_payload_json OR o.state_hash<>m.after_hash OR o.history_hash<>m.history_hash OR o.derived_hash<>m.derived_hash
 OR r.committed_at_ms IS NOT o.committed_at_ms OR r.request_hash IS NOT m.request_hash
 OR v.input_revision IS NOT o.index_revision OR v.config_version IS NOT o.index_version OR v.market_value_cc IS NOT o.index_value
 OR (SELECT COUNT(*) FROM player_attribute_xp_state x WHERE x.player_id=o.player_id)<>json_array_length(o.observed_xp_json)
 OR (SELECT COUNT(DISTINCT json_extract(j.value,'$.attribute')) FROM json_each(o.observed_xp_json) j)<>json_array_length(o.observed_xp_json)
 OR EXISTS(SELECT 1 FROM json_each(o.observed_xp_json) j LEFT JOIN player_attribute_xp_state x
 ON x.player_id=o.player_id AND x.attribute_id=json_extract(j.value,'$.attribute')
 WHERE x.attribute_id IS NULL OR x.residual_units IS NOT json_extract(j.value,'$.residual')
 OR x.threshold_units IS NOT json_extract(j.value,'$.threshold') OR x.threshold_sequence IS NOT json_extract(j.value,'$.sequence'))
 OR m.change_count<>json_array_length(o.observed_history_json)
 OR (SELECT COUNT(DISTINCT json_extract(j.value,'$[0]')) FROM json_each(o.observed_history_json) j)<>json_array_length(o.observed_history_json)
 OR EXISTS(SELECT 1 FROM json_each(o.observed_history_json) j LEFT JOIN player_attribute_progression_history h
 ON h.player_id=o.player_id AND h.event_id=o.event_id AND h.attribute_id=json_extract(j.value,'$[0]')
 WHERE h.attribute_id IS NULL OR h.before_value IS NOT json_extract(j.value,'$[1]')
 OR h.after_value IS NOT json_extract(j.value,'$[2]') OR h.source_mask IS NOT json_extract(j.value,'$[3]'));
CREATE TRIGGER progression_daily_reconciliation_insert_guard AFTER INSERT ON progression_daily_reconciliation_evidence
WHEN NOT EXISTS(SELECT 1 FROM progression_daily_events d JOIN world_state w ON w.id=1
 WHERE d.event_id=NEW.event_id AND (d.phase='Reconciliation' OR (d.phase='Completed' AND NEW.proof_sequence>1)) AND w.generation=d.generation
 AND w.revision=d.source_revision AND w.season_number=d.season AND w.day+1=d.day)
 OR NEW.proof_sequence<>COALESCE((SELECT MAX(p.proof_sequence)+1 FROM progression_daily_reconciliation_evidence p WHERE p.event_id=NEW.event_id AND p.player_id=NEW.player_id AND p.proof_sequence<>NEW.proof_sequence),1)
 OR (NEW.proof_sequence>1 AND NOT EXISTS(SELECT 1 FROM progression_daily_reconciliation_evidence p
 WHERE p.event_id=NEW.event_id AND p.player_id=NEW.player_id AND p.proof_sequence=NEW.proof_sequence-1
 AND p.observed_payload_json=NEW.observed_payload_json AND p.observed_xp_json=NEW.observed_xp_json AND p.observed_history_json=NEW.observed_history_json
 AND p.state_hash=NEW.state_hash AND p.history_hash=NEW.history_hash AND p.derived_hash=NEW.derived_hash AND p.committed_at_ms=NEW.committed_at_ms))
 OR EXISTS(SELECT 1 FROM progression_missing_daily_receipts x WHERE x.event_id=NEW.event_id AND x.player_id=NEW.player_id)
 OR EXISTS(SELECT 1 FROM progression_stale_daily_reconciliation x WHERE x.event_id=NEW.event_id AND x.player_id=NEW.player_id)
BEGIN SELECT RAISE(ABORT,'invalid daily reconciliation evidence'); END;
CREATE TRIGGER progression_daily_reconciliation_no_update BEFORE UPDATE ON progression_daily_reconciliation_evidence
BEGIN SELECT RAISE(ABORT,'immutable daily reconciliation'); END;
CREATE TRIGGER progression_daily_reconciliation_no_delete BEFORE DELETE ON progression_daily_reconciliation_evidence
BEGIN SELECT RAISE(ABORT,'immutable daily reconciliation'); END;
-- A sealed candidate enters isolated processing after exact source checks.
-- Completion independently requires all receipts and still-current observations.
CREATE TRIGGER progression_daily_event_update_guard BEFORE UPDATE ON progression_daily_events
WHEN NOT ((OLD.phase='Pending' AND NEW.phase='Frozen')
 OR (OLD.phase='Frozen' AND NEW.phase='Processing' AND NEW.manifest_root=OLD.manifest_root)
 OR (OLD.phase='Processing' AND NEW.phase='Reconciliation' AND NEW.manifest_root=OLD.manifest_root)
 OR (OLD.phase='Reconciliation' AND NEW.phase='Completed' AND NEW.manifest_root=OLD.manifest_root))
 OR NEW.event_id<>OLD.event_id OR NEW.generation<>OLD.generation OR NEW.season<>OLD.season
 OR NEW.day<>OLD.day OR NEW.source_revision<>OLD.source_revision OR NEW.scope_hash<>OLD.scope_hash
 OR NEW.expected_count<>OLD.expected_count OR NEW.source_snapshot_json<>OLD.source_snapshot_json
 OR NEW.source_participants_hash<>OLD.source_participants_hash OR NEW.source_rules_hash<>OLD.source_rules_hash
 OR EXISTS(SELECT 1 FROM progression_stale_daily_scope s WHERE s.event_id=OLD.event_id)
 OR NOT EXISTS(SELECT 1 FROM world_state w WHERE w.id=1 AND w.generation=OLD.generation
 AND w.revision=OLD.source_revision AND w.season_number=OLD.season AND w.day+1=OLD.day)
 OR OLD.expected_count<>(SELECT COUNT(*) FROM progression_daily_manifest m WHERE m.event_id=OLD.event_id)
 OR OLD.expected_count<>(SELECT COUNT(*) FROM generated_players p WHERE p.entry_season<=OLD.season AND json_extract(p.payload_json,'$.career_status')='active')

 OR (OLD.phase IN ('Processing','Reconciliation') AND (
 EXISTS(SELECT 1 FROM progression_missing_daily_receipts x WHERE x.event_id=OLD.event_id)
 OR OLD.expected_count<>(SELECT COUNT(*) FROM player_progression_event_receipts r WHERE r.event_id=OLD.event_id)))
 OR (NEW.phase='Completed' AND (
 OLD.expected_count<>(SELECT COUNT(*) FROM progression_daily_reconciliation o WHERE o.event_id=OLD.event_id)
 OR EXISTS(SELECT 1 FROM progression_stale_daily_reconciliation x WHERE x.event_id=OLD.event_id)))
BEGIN SELECT RAISE(ABORT,'invalid daily manifest seal'); END;
CREATE TRIGGER progression_daily_freeze_evidence_guard BEFORE UPDATE ON progression_daily_events
WHEN OLD.phase IN ('Pending','Frozen')
BEGIN
 SELECT RAISE(ABORT,'invalid daily manifest seal') WHERE EXISTS(SELECT 1 FROM progression_stale_daily_payload x WHERE x.event_id=OLD.event_id);
 SELECT RAISE(ABORT,'invalid daily manifest seal') WHERE EXISTS(SELECT 1 FROM progression_stale_daily_scope_sequence x WHERE x.event_id=OLD.event_id);
 SELECT RAISE(ABORT,'invalid daily manifest seal') WHERE EXISTS(SELECT 1 FROM progression_stale_daily_xp x WHERE x.event_id=OLD.event_id);
 SELECT RAISE(ABORT,'invalid daily manifest seal') WHERE EXISTS(SELECT 1 FROM progression_stale_daily_contract x WHERE x.event_id=OLD.event_id);
 SELECT RAISE(ABORT,'invalid daily manifest seal') WHERE EXISTS(SELECT 1 FROM progression_stale_daily_episode x WHERE x.event_id=OLD.event_id);
 SELECT RAISE(ABORT,'invalid daily manifest seal') WHERE EXISTS(SELECT 1 FROM progression_stale_daily_config x WHERE x.event_id=OLD.event_id);
END;
-- Extend the existing single receipt guard rather than add a second XP writer.
-- Preserve the legacy isolated current-day path only when there is no open F4 event.
DROP TRIGGER progression_receipt_insert_guard;
CREATE TRIGGER progression_receipt_insert_guard BEFORE INSERT ON player_progression_event_receipts
BEGIN
 SELECT RAISE(ABORT,'invalid progression receipt boundary') WHERE NOT EXISTS(
 SELECT 1 FROM world_state w JOIN player_progression_state h ON h.player_id=NEW.player_id
 WHERE w.id=1 AND w.generation=NEW.world_generation AND w.revision=NEW.world_revision
 AND w.season_number=NEW.season AND h.ruleset_version=NEW.ruleset_version);
 SELECT RAISE(ABORT,'invalid progression receipt boundary') WHERE NOT EXISTS(
 SELECT 1 FROM world_state w WHERE w.id=1 AND (
 (w.day=NEW.day AND w.phase='active' AND NOT EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=w.generation AND d.phase<>'Completed'))
 OR (w.day+1=NEW.day AND ((w.day=0 AND w.phase='preparing') OR w.phase='active')
 AND EXISTS(SELECT 1 FROM progression_daily_events d JOIN progression_daily_manifest m ON m.event_id=d.event_id
 JOIN progression_generation_pins g ON g.generation=d.generation
 JOIN player_progression_state h ON h.player_id=m.player_id
 WHERE d.event_id=NEW.event_id AND d.phase='Processing' AND d.generation=w.generation
 AND d.source_revision=w.revision AND m.player_id=NEW.player_id AND m.prior_sequence=NEW.event_sequence-1
 AND m.request_hash=NEW.request_hash AND m.before_hash=NEW.before_hash AND m.after_hash=NEW.after_hash AND m.change_count=NEW.change_count
 AND h.key_check=g.key_check AND h.ruleset_hash=g.ruleset_hash AND h.draw_key_version=g.draw_key_version))));
 SELECT RAISE(ABORT,'invalid progression receipt boundary')
 WHERE EXISTS(SELECT 1 FROM progression_stale_daily_payload x WHERE x.event_id=NEW.event_id AND x.player_id=NEW.player_id);
 SELECT RAISE(ABORT,'invalid progression receipt boundary')
 WHERE EXISTS(SELECT 1 FROM progression_stale_daily_scope_sequence x WHERE x.event_id=NEW.event_id AND x.player_id=NEW.player_id);
 SELECT RAISE(ABORT,'invalid progression receipt boundary')
 WHERE EXISTS(SELECT 1 FROM progression_stale_daily_xp x WHERE x.event_id=NEW.event_id AND x.player_id=NEW.player_id);
 SELECT RAISE(ABORT,'invalid progression receipt boundary')
 WHERE EXISTS(SELECT 1 FROM progression_stale_daily_contract x WHERE x.event_id=NEW.event_id AND x.player_id=NEW.player_id);
 SELECT RAISE(ABORT,'invalid progression receipt boundary')
 WHERE EXISTS(SELECT 1 FROM progression_stale_daily_episode x WHERE x.event_id=NEW.event_id AND x.player_id=NEW.player_id);
 SELECT RAISE(ABORT,'invalid progression receipt boundary')
 WHERE EXISTS(SELECT 1 FROM progression_stale_daily_config x WHERE x.event_id=NEW.event_id AND x.player_id=NEW.player_id);
 SELECT RAISE(ABORT,'invalid progression receipt boundary')
 WHERE NEW.event_sequence<>(SELECT COALESCE(MAX(event_sequence),0)+1 FROM player_progression_event_receipts WHERE player_id=NEW.player_id);
 SELECT RAISE(ABORT,'invalid progression receipt boundary')
 WHERE EXISTS(SELECT 1 FROM player_progression_event_receipts r WHERE r.player_id=NEW.player_id
 AND (r.world_generation<>NEW.world_generation OR r.season>NEW.season OR (r.season=NEW.season AND r.day>=NEW.day)));
END;
-- Isolated event clock fence, no automatic advance or official planner hook.
CREATE TRIGGER progression_incomplete_clock_fence BEFORE UPDATE ON world_state
WHEN EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=OLD.generation AND d.phase IN ('Pending','Frozen','Processing','Reconciliation'))
 AND (NEW.generation<>OLD.generation OR NEW.revision<>OLD.revision OR NEW.season_number<>OLD.season_number OR NEW.day<>OLD.day OR NEW.phase<>OLD.phase)
BEGIN SELECT RAISE(ABORT,'incomplete isolated progression event'); END;
-- A completed event may release only its own destination clock transition
-- while its evidence is still current. Earlier completed days are history.
CREATE TRIGGER progression_completed_clock_fence BEFORE UPDATE ON world_state
WHEN EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=OLD.generation
 AND d.source_revision=OLD.revision AND d.season=OLD.season_number AND d.day=OLD.day+1 AND d.phase='Completed'
 AND (NEW.generation<>OLD.generation OR NEW.season_number<>OLD.season_number OR NEW.day<>d.day
 OR NEW.phase<>'active' OR NEW.revision<>OLD.revision+1
 OR EXISTS(SELECT 1 FROM progression_stale_daily_scope s WHERE s.event_id=d.event_id)
 OR EXISTS(SELECT 1 FROM progression_missing_daily_receipts x WHERE x.event_id=d.event_id)
 OR EXISTS(SELECT 1 FROM progression_stale_daily_reconciliation x WHERE x.event_id=d.event_id)))
 AND (NEW.generation<>OLD.generation OR NEW.revision<>OLD.revision OR NEW.season_number<>OLD.season_number OR NEW.day<>OLD.day OR NEW.phase<>OLD.phase)
BEGIN SELECT RAISE(ABORT,'invalid isolated completed progression clock transition'); END;
-- F4 training evidence is the immutable per-member input joined to the same
-- receipt, not an additional grant or a fabricated F3 current-roster session.
CREATE VIEW progression_destination_training_receipts AS
 SELECT m.player_id,m.event_id,m.training_club AS club_key,m.training_freeze_hash AS freeze_hash,r.committed_at_ms
 FROM progression_daily_manifest m JOIN player_progression_event_receipts r
 ON r.player_id=m.player_id AND r.event_id=m.event_id AND r.request_hash=m.request_hash
 WHERE m.training_club IS NOT NULL;
-- Never permit the legacy generation-changing reset to strand private state.
-- Full isolated backup/restore verification is separate; no destructive path.
CREATE TRIGGER progression_legacy_reset_fence BEFORE UPDATE OF generation ON world_state
WHEN NEW.generation<>OLD.generation AND (
 EXISTS(SELECT 1 FROM player_progression_state) OR EXISTS(SELECT 1 FROM player_progression_event_receipts)
 OR EXISTS(SELECT 1 FROM club_training_revisions) OR EXISTS(SELECT 1 FROM progression_generation_pins)
 OR EXISTS(SELECT 1 FROM progression_daily_events))
BEGIN SELECT RAISE(ABORT,'private progression reset requires coherent restore'); END;
