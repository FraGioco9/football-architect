-- D12-F5 / TC-08: additive defense in depth for the isolated completed boundary.
-- Owner-approved 0063; preserve every existing 0061 fence and immutable record.
-- No data rewrite, initialization, scheduling, activation or remote execution.
CREATE TRIGGER progression_completed_population_fence BEFORE UPDATE ON world_state
WHEN (NEW.generation<>OLD.generation OR NEW.revision<>OLD.revision
 OR NEW.season_number<>OLD.season_number OR NEW.day<>OLD.day OR NEW.phase<>OLD.phase)
 AND EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=OLD.generation
  AND d.source_revision=OLD.revision AND d.season=OLD.season_number AND d.day=OLD.day+1
  AND d.phase='Completed')
BEGIN
 SELECT RAISE(ABORT,'invalid isolated completed progression population count')
 WHERE EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=OLD.generation
  AND d.source_revision=OLD.revision AND d.season=OLD.season_number AND d.day=OLD.day+1
  AND d.phase='Completed'
  AND d.expected_count<>(SELECT COUNT(*) FROM generated_players p
   WHERE p.entry_season<=d.season AND json_extract(p.payload_json,'$.career_status')='active'));
 SELECT RAISE(ABORT,'invalid isolated completed progression population membership')
 WHERE EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=OLD.generation
  AND d.source_revision=OLD.revision AND d.season=OLD.season_number AND d.day=OLD.day+1
  AND d.phase='Completed'
  AND EXISTS(SELECT 1 FROM generated_players p
   WHERE p.entry_season<=d.season AND json_extract(p.payload_json,'$.career_status')='active'
   AND NOT EXISTS(SELECT 1 FROM progression_daily_manifest m
    WHERE m.event_id=d.event_id AND m.player_id=p.id)));
END;
