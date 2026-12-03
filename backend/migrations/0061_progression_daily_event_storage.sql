-- D12-F4: additive private admission evidence. No backfill or official scheduler.
-- This checkpoint deliberately cannot enter Processing/Completed; the native
-- destination writer and independently verified reconciliation are subsequent gates.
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
 phase TEXT NOT NULL DEFAULT 'Pending' CHECK(phase IN ('Pending','Frozen','Processing','Reconciliation','Completed')),
 manifest_root TEXT CHECK(manifest_root IS NULL OR (length(manifest_root)=64 AND manifest_root NOT GLOB '*[^0-9a-f]*')),
 CHECK(event_id=json_array('progression-daily-v1',generation,season,day)),
 CHECK((phase='Pending')=(manifest_root IS NULL)),
 UNIQUE(generation,season,day)
);
CREATE TRIGGER progression_daily_event_insert_guard BEFORE INSERT ON progression_daily_events
WHEN NEW.phase<>'Pending' OR NOT EXISTS(SELECT 1 FROM world_state w WHERE w.id=1
 AND w.generation=NEW.generation AND w.revision=NEW.source_revision AND w.season_number=NEW.season
 AND w.day+1=NEW.day AND ((w.day=0 AND w.phase='preparing') OR (w.day>=1 AND w.phase='active')))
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
CREATE VIEW progression_stale_daily_members AS
 SELECT m.event_id,m.player_id FROM progression_daily_manifest m
 JOIN progression_daily_events e ON e.event_id=m.event_id
 JOIN generated_players p ON p.id=m.player_id
 WHERE p.payload_json<>m.frozen_payload_json OR p.world_generation<>m.origin_generation OR p.entry_season<>m.entry_season
 OR json_extract(p.payload_json,'$.career_status') IS NOT 'active'
 OR m.prior_sequence<>(SELECT COALESCE(MAX(r.event_sequence),0) FROM player_progression_event_receipts r WHERE r.player_id=m.player_id)
 OR (SELECT COUNT(*) FROM player_attribute_xp_state x WHERE x.player_id=m.player_id)<>json_array_length(m.frozen_xp_json)
 OR (SELECT COUNT(DISTINCT json_extract(j.value,'$.attribute')) FROM json_each(m.frozen_xp_json) j)<>json_array_length(m.frozen_xp_json)
 OR EXISTS(SELECT 1 FROM json_each(m.frozen_xp_json) j LEFT JOIN player_attribute_xp_state x
 ON x.player_id=m.player_id AND x.attribute_id=json_extract(j.value,'$.attribute')
 WHERE x.attribute_id IS NULL OR x.residual_units IS NOT json_extract(j.value,'$.residual')
 OR x.threshold_units IS NOT json_extract(j.value,'$.threshold') OR x.threshold_sequence IS NOT json_extract(j.value,'$.sequence'))
 OR (SELECT COUNT(*) FROM player_signed_contracts t WHERE t.player_id=m.player_id AND t.world_generation=e.generation
 AND t.start_tick<=(e.season-1)*56+e.day-1 AND t.scheduled_end_tick>(e.season-1)*56+e.day-1
 AND (t.closed_tick IS NULL OR t.closed_tick>(e.season-1)*56+e.day-1))<>(m.contract_id IS NOT NULL)
 OR (m.contract_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM player_signed_contracts t
 WHERE t.id=m.contract_id AND t.player_id=m.player_id AND t.world_generation=e.generation AND t.club_key=m.club_key
 AND t.start_tick<=(e.season-1)*56+e.day-1 AND t.scheduled_end_tick>(e.season-1)*56+e.day-1
 AND (t.closed_tick IS NULL OR t.closed_tick>(e.season-1)*56+e.day-1)))
 OR (m.training_club IS NOT NULL AND ((SELECT MAX(revision) FROM club_training_revisions r
 WHERE r.generation=e.generation AND r.club_key=m.training_club) IS NOT m.training_revision
 OR (m.training_revision IS NOT NULL AND NOT EXISTS(SELECT 1 FROM club_training_revisions r
 WHERE r.generation=e.generation AND r.club_key=m.training_club AND r.revision=m.training_revision AND r.config_json=m.training_config_json))));
-- Only a prospective freeze is possible until the full adapter is implemented.
-- The root is not an authority token. SQL independently checks membership and
-- payload coverage; the later adapter must verify actual hashes and cutoff.
CREATE TRIGGER progression_daily_event_update_guard BEFORE UPDATE ON progression_daily_events
WHEN OLD.phase<>'Pending' OR NEW.phase<>'Frozen'
 OR NEW.event_id<>OLD.event_id OR NEW.generation<>OLD.generation OR NEW.season<>OLD.season
 OR NEW.day<>OLD.day OR NEW.source_revision<>OLD.source_revision OR NEW.scope_hash<>OLD.scope_hash
 OR NEW.expected_count<>OLD.expected_count
 OR NOT EXISTS(SELECT 1 FROM world_state w WHERE w.id=1 AND w.generation=OLD.generation
 AND w.revision=OLD.source_revision AND w.season_number=OLD.season AND w.day+1=OLD.day)
 OR OLD.expected_count<>(SELECT COUNT(*) FROM progression_daily_manifest m WHERE m.event_id=OLD.event_id)
 OR OLD.expected_count<>(SELECT COUNT(*) FROM generated_players p WHERE p.entry_season<=OLD.season AND json_extract(p.payload_json,'$.career_status')='active')
 OR EXISTS(SELECT 1 FROM progression_stale_daily_members x WHERE x.event_id=OLD.event_id)
 OR EXISTS(SELECT 1 FROM progression_daily_manifest m JOIN generated_players p ON p.id=m.player_id
 WHERE m.event_id=OLD.event_id AND (p.payload_json<>m.frozen_payload_json OR p.entry_season>OLD.season OR json_extract(p.payload_json,'$.career_status') IS NOT 'active'))
BEGIN SELECT RAISE(ABORT,'invalid daily manifest seal'); END;
-- Never permit the legacy generation-changing reset to strand private state.
-- Full isolated backup/restore verification is separate; no destructive path.
CREATE TRIGGER progression_legacy_reset_fence BEFORE UPDATE OF generation ON world_state
WHEN NEW.generation<>OLD.generation AND (
 EXISTS(SELECT 1 FROM player_progression_state) OR EXISTS(SELECT 1 FROM player_progression_event_receipts)
 OR EXISTS(SELECT 1 FROM club_training_revisions) OR EXISTS(SELECT 1 FROM progression_generation_pins)
 OR EXISTS(SELECT 1 FROM progression_daily_events))
BEGIN SELECT RAISE(ABORT,'private progression reset requires coherent restore'); END;
