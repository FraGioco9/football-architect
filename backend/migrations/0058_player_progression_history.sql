-- D12-F2: additive private receipts and genuine attribute history.
-- No data backfill, calendar hookup, publication or remote execution.
CREATE TABLE player_progression_baselines (
 player_id INTEGER PRIMARY KEY REFERENCES player_progression_state(player_id) ON DELETE RESTRICT,
 attributes_json TEXT NOT NULL CHECK(json_valid(attributes_json) AND json_type(attributes_json)='object')
);
CREATE TRIGGER progression_baseline_insert_guard BEFORE INSERT ON player_progression_baselines
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM generated_players p JOIN player_progression_state h ON h.player_id=p.id
  WHERE p.id=NEW.player_id AND json(json_extract(p.payload_json,'$.attributes'))=json(NEW.attributes_json))
  OR (SELECT COUNT(*) FROM json_each(NEW.attributes_json))<>20
  OR EXISTS(SELECT 1 FROM json_each(NEW.attributes_json) WHERE type<>'integer' OR value NOT BETWEEN 1 AND 99
   OR key NOT IN ('speed','strength','stamina','agility','passing','technique','dribbling','shooting','crossing','tackling','marking','heading','vision','positioning','decisions','composure','gk_reflexes','gk_handling','gk_positioning','gk_aerial'))
  OR (SELECT COUNT(DISTINCT key) FROM json_each(NEW.attributes_json))<>20
 THEN RAISE(ABORT,'invalid progression baseline') END;
END;
CREATE TABLE player_progression_event_receipts (
 player_id INTEGER NOT NULL REFERENCES player_progression_baselines(player_id) ON DELETE RESTRICT,
 event_id TEXT NOT NULL,
 event_sequence INTEGER NOT NULL CHECK(typeof(event_sequence)='integer' AND event_sequence BETWEEN 1 AND 9007199254740991),
 world_generation TEXT NOT NULL CHECK(length(world_generation)=36),
 world_revision INTEGER NOT NULL CHECK(typeof(world_revision)='integer' AND world_revision BETWEEN 0 AND 9007199254740991),
 season INTEGER NOT NULL CHECK(typeof(season)='integer' AND season>=1),
 day INTEGER NOT NULL CHECK(typeof(day)='integer' AND day BETWEEN 1 AND 56),
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64 AND request_hash NOT GLOB '*[^0-9a-f]*'),
 before_hash TEXT NOT NULL CHECK(length(before_hash)=64 AND before_hash NOT GLOB '*[^0-9a-f]*'),
 after_hash TEXT NOT NULL CHECK(length(after_hash)=64 AND after_hash NOT GLOB '*[^0-9a-f]*'),
 ruleset_version TEXT NOT NULL CHECK(length(ruleset_version) BETWEEN 1 AND 128),
 natural_rules_hash TEXT NOT NULL CHECK(length(natural_rules_hash)=64 AND natural_rules_hash NOT GLOB '*[^0-9a-f]*'),
 committed_at_ms INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER))
  CHECK(typeof(committed_at_ms)='integer' AND committed_at_ms BETWEEN 1 AND 9007199254740991),
 change_count INTEGER NOT NULL CHECK(typeof(change_count)='integer' AND change_count BETWEEN 0 AND 20),
 CHECK(event_id=json_array('progression-daily-v1',world_generation,season,day)),
 PRIMARY KEY(player_id,event_id),
 UNIQUE(player_id,event_sequence)
);
CREATE TABLE player_attribute_progression_history (
 player_id INTEGER NOT NULL,
 event_id TEXT NOT NULL,
 attribute_id TEXT NOT NULL CHECK(attribute_id IN ('speed','strength','stamina','agility','passing','technique','dribbling','shooting','crossing','tackling','marking','heading','vision','positioning','decisions','composure','gk_reflexes','gk_handling','gk_positioning','gk_aerial')),
 before_value INTEGER NOT NULL CHECK(typeof(before_value)='integer' AND before_value BETWEEN 1 AND 98),
 after_value INTEGER NOT NULL CHECK(typeof(after_value)='integer' AND after_value BETWEEN 2 AND 99 AND after_value>before_value),
 -- Bits: Natural, Group Training, Individual Training, Sporting Experience.
 source_mask INTEGER NOT NULL CHECK(typeof(source_mask)='integer' AND source_mask BETWEEN 1 AND 15),
 PRIMARY KEY(player_id,event_id,attribute_id),
 FOREIGN KEY(player_id,event_id) REFERENCES player_progression_event_receipts(player_id,event_id) ON DELETE RESTRICT
);
CREATE TRIGGER progression_receipt_insert_guard BEFORE INSERT ON player_progression_event_receipts
WHEN NOT EXISTS(SELECT 1 FROM world_state w JOIN player_progression_state h ON h.player_id=NEW.player_id
 WHERE w.id=1 AND w.generation=NEW.world_generation AND w.revision=NEW.world_revision
 AND w.season_number=NEW.season AND w.day=NEW.day AND w.phase='active'
 AND h.ruleset_version=NEW.ruleset_version)
 OR NEW.event_sequence<>(SELECT COALESCE(MAX(event_sequence),0)+1 FROM player_progression_event_receipts WHERE player_id=NEW.player_id)
 OR EXISTS(SELECT 1 FROM player_progression_event_receipts r WHERE r.player_id=NEW.player_id
 AND (r.world_generation<>NEW.world_generation OR r.season>NEW.season OR (r.season=NEW.season AND r.day>=NEW.day)))
BEGIN SELECT RAISE(ABORT,'invalid progression receipt boundary'); END;
CREATE TRIGGER progression_history_insert_guard BEFORE INSERT ON player_attribute_progression_history
WHEN NOT EXISTS(SELECT 1 FROM player_progression_event_receipts r JOIN generated_players p ON p.id=r.player_id
 WHERE r.player_id=NEW.player_id AND r.event_id=NEW.event_id
 AND r.event_sequence=(SELECT MAX(event_sequence) FROM player_progression_event_receipts WHERE player_id=NEW.player_id)
 AND json_extract(p.payload_json,'$.attributes.'||NEW.attribute_id)=NEW.after_value
 AND (SELECT COUNT(*) FROM player_attribute_progression_history c WHERE c.player_id=NEW.player_id AND c.event_id=NEW.event_id)<r.change_count)
BEGIN SELECT RAISE(ABORT,'invalid progression history'); END;
CREATE TRIGGER player_progression_baselines_no_update BEFORE UPDATE ON player_progression_baselines BEGIN SELECT RAISE(ABORT,'immutable progression history'); END;
CREATE TRIGGER player_progression_baselines_no_delete BEFORE DELETE ON player_progression_baselines BEGIN SELECT RAISE(ABORT,'immutable progression history'); END;
CREATE TRIGGER player_progression_event_receipts_no_update BEFORE UPDATE ON player_progression_event_receipts BEGIN SELECT RAISE(ABORT,'immutable progression history'); END;
CREATE TRIGGER player_progression_event_receipts_no_delete BEFORE DELETE ON player_progression_event_receipts BEGIN SELECT RAISE(ABORT,'immutable progression history'); END;
CREATE TRIGGER player_attribute_progression_history_no_update BEFORE UPDATE ON player_attribute_progression_history BEGIN SELECT RAISE(ABORT,'immutable progression history'); END;
CREATE TRIGGER player_attribute_progression_history_no_delete BEFORE DELETE ON player_attribute_progression_history BEGIN SELECT RAISE(ABORT,'immutable progression history'); END;
