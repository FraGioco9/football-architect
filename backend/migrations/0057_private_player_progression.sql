-- D12-F1 private progression storage; no backfill or activation by migration.
-- Actual attribute values remain in generated_players.payload_json.
CREATE TABLE player_progression_state (
 player_id INTEGER PRIMARY KEY NOT NULL REFERENCES generated_players(id) ON DELETE RESTRICT,
 origin_generation TEXT NOT NULL CHECK(length(origin_generation)=36),
 ruleset_version TEXT NOT NULL CHECK(length(ruleset_version) BETWEEN 1 AND 128),
 draw_key_version TEXT NOT NULL CHECK(length(draw_key_version) BETWEEN 1 AND 128),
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
WHEN NOT EXISTS(SELECT 1 FROM generated_players p WHERE p.id=NEW.player_id AND p.world_generation=NEW.origin_generation AND json_extract(p.payload_json,'$.career_status')='active')
BEGIN SELECT RAISE(ABORT,'invalid progression origin'); END;
CREATE TRIGGER player_progression_identity_immutable BEFORE UPDATE ON player_progression_state
BEGIN SELECT RAISE(ABORT,'progression initialization immutable'); END;
