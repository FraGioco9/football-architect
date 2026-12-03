-- D12-F1 private progression storage; no backfill or activation by migration.
-- Actual attribute values remain in generated_players.payload_json.
CREATE TABLE player_progression_state (
 player_id INTEGER PRIMARY KEY NOT NULL REFERENCES generated_players(id) ON DELETE RESTRICT,
 origin_generation TEXT NOT NULL CHECK(length(origin_generation)=36),
 ruleset_version TEXT NOT NULL CHECK(length(ruleset_version) BETWEEN 1 AND 128),
 draw_key_version TEXT NOT NULL CHECK(length(draw_key_version) BETWEEN 1 AND 128),
 key_check TEXT NOT NULL CHECK(length(key_check)=64 AND key_check NOT GLOB '*[^0-9a-f]*'),
 ruleset_hash TEXT NOT NULL CHECK(length(ruleset_hash)=64 AND ruleset_hash NOT GLOB '*[^0-9a-f]*'),
 baseline_attribute_hash TEXT NOT NULL CHECK(length(baseline_attribute_hash)=64 AND baseline_attribute_hash NOT GLOB '*[^0-9a-f]*'),
 baseline_world_generation TEXT NOT NULL CHECK(length(baseline_world_generation)=36),
 baseline_world_revision INTEGER NOT NULL CHECK(typeof(baseline_world_revision)='integer' AND baseline_world_revision BETWEEN 0 AND 9007199254740991),
 baseline_season INTEGER NOT NULL CHECK(typeof(baseline_season)='integer' AND baseline_season>=0),
 baseline_day INTEGER NOT NULL CHECK(typeof(baseline_day)='integer' AND baseline_day BETWEEN 0 AND 56),
 timing_quantile_ppb INTEGER NOT NULL CHECK(typeof(timing_quantile_ppb)='integer' AND timing_quantile_ppb BETWEEN 0 AND 999999999),
 initialized_at_ms INTEGER NOT NULL CHECK(typeof(initialized_at_ms)='integer' AND initialized_at_ms BETWEEN 1 AND 9007199254740991)
);
CREATE TABLE player_attribute_xp_state (
 player_id INTEGER NOT NULL REFERENCES player_progression_state(player_id) ON DELETE RESTRICT,
 attribute_id TEXT NOT NULL CHECK(attribute_id IN ('speed','strength','stamina','agility','passing','technique','dribbling','shooting','crossing','tackling','marking','heading','vision','positioning','decisions','composure','gk_reflexes','gk_handling','gk_positioning','gk_aerial')),
 residual_units INTEGER NOT NULL CHECK(typeof(residual_units)='integer' AND residual_units BETWEEN 0 AND 9007199254740991),
 threshold_units INTEGER NOT NULL CHECK(typeof(threshold_units)='integer' AND threshold_units BETWEEN 1 AND 9007199254740991),
 threshold_sequence INTEGER NOT NULL CHECK(typeof(threshold_sequence)='integer' AND threshold_sequence BETWEEN 0 AND 97),
 CHECK(residual_units<threshold_units),
 PRIMARY KEY(player_id,attribute_id)
);
CREATE TRIGGER player_progression_origin_guard BEFORE INSERT ON player_progression_state
WHEN NOT EXISTS(SELECT 1 FROM generated_players p JOIN world_state w ON w.id=1 WHERE p.id=NEW.player_id AND p.world_generation=NEW.origin_generation AND p.entry_season<=w.season_number AND json_extract(p.payload_json,'$.career_status')='active' AND w.generation=NEW.baseline_world_generation AND w.revision=NEW.baseline_world_revision AND w.season_number=NEW.baseline_season AND w.day=NEW.baseline_day)
BEGIN SELECT RAISE(ABORT,'invalid progression origin'); END;
CREATE TRIGGER player_progression_identity_immutable BEFORE UPDATE ON player_progression_state
BEGIN SELECT RAISE(ABORT,'progression initialization immutable'); END;
