-- D12-F3 isolated training persistence; no backfill or official scheduler.
-- #943 reserves 0059. Append-only revisions provide the current pointer
-- (maximum revision per generation/club); no independently mutable mirror.
CREATE TABLE club_training_revisions (
 generation TEXT NOT NULL CHECK(length(generation)=36),
 club_key TEXT NOT NULL CHECK(length(club_key) BETWEEN 4 AND 6),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 0 AND 9007199254740991),
 config_json TEXT NOT NULL CHECK(json_valid(config_json) AND json_type(config_json)='object'),
 roster_hash TEXT NOT NULL CHECK(length(roster_hash)=64 AND roster_hash NOT GLOB '*[^0-9a-f]*'),
 actor_id TEXT,
 reason TEXT NOT NULL CHECK(reason IN ('initialize','reconcile','coach-save')),
 world_revision INTEGER NOT NULL CHECK(typeof(world_revision)='integer' AND world_revision>=0),
 created_at_ms INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER)),
 CHECK((reason='coach-save')=(actor_id IS NOT NULL)),
 CHECK(json_extract(config_json,'$.clubKey') IS club_key AND json_extract(config_json,'$.revision') IS revision),
 CHECK(json_type(config_json,'$.groups')='array' AND json_array_length(config_json,'$.groups') BETWEEN 4 AND 8
 AND json_type(config_json,'$.assignments')='array'),
 PRIMARY KEY(generation,club_key,revision)
);
CREATE TRIGGER club_training_revision_guard BEFORE INSERT ON club_training_revisions
WHEN NOT EXISTS(SELECT 1 FROM world_state WHERE id=1 AND generation=NEW.generation AND revision=NEW.world_revision)
 OR NEW.revision<>(SELECT COALESCE(MAX(revision),-1)+1 FROM club_training_revisions WHERE generation=NEW.generation AND club_key=NEW.club_key)
 OR (NEW.revision=0)<>(NEW.reason='initialize')
BEGIN SELECT RAISE(ABORT,'stale training revision'); END;
CREATE TABLE club_training_frozen_sessions (
 generation TEXT NOT NULL,
 club_key TEXT NOT NULL,
 season INTEGER NOT NULL CHECK(typeof(season)='integer' AND season>=1),
 day INTEGER NOT NULL CHECK(typeof(day)='integer' AND (day BETWEEN 8 AND 31 OR day BETWEEN 34 AND 54)),
 world_revision INTEGER NOT NULL CHECK(typeof(world_revision)='integer' AND world_revision>=0),
 config_revision INTEGER NOT NULL,
 members_json TEXT NOT NULL CHECK(json_valid(members_json) AND json_type(members_json)='array'),
 freeze_hash TEXT NOT NULL CHECK(length(freeze_hash)=64 AND freeze_hash NOT GLOB '*[^0-9a-f]*'),
 PRIMARY KEY(generation,club_key,season,day),
 FOREIGN KEY(generation,club_key,config_revision) REFERENCES club_training_revisions(generation,club_key,revision) ON DELETE RESTRICT
);
CREATE TRIGGER club_training_freeze_guard BEFORE INSERT ON club_training_frozen_sessions
WHEN NOT EXISTS(SELECT 1 FROM world_state WHERE id=1 AND generation=NEW.generation AND revision=NEW.world_revision
 AND season_number=NEW.season AND day=NEW.day AND phase='active')
 OR EXISTS(SELECT 1 FROM club_training_frozen_sessions f WHERE f.generation=NEW.generation AND f.club_key=NEW.club_key AND f.season=NEW.season AND f.day=NEW.day)
 OR NEW.config_revision IS NOT (SELECT MAX(revision) FROM club_training_revisions WHERE generation=NEW.generation AND club_key=NEW.club_key)
 OR EXISTS(SELECT 1 FROM json_each(NEW.members_json) m JOIN player_progression_event_receipts r
 ON r.player_id=json_extract(m.value,'$.playerId') AND r.event_id=json_array('progression-daily-v1',NEW.generation,NEW.season,NEW.day))
BEGIN SELECT RAISE(ABORT,'invalid training freeze'); END;
CREATE TABLE player_training_applied_sessions (
 player_id INTEGER NOT NULL,
 event_id TEXT NOT NULL,
 generation TEXT NOT NULL,
 club_key TEXT NOT NULL,
 season INTEGER NOT NULL,
 day INTEGER NOT NULL,
 freeze_hash TEXT NOT NULL CHECK(length(freeze_hash)=64),
 PRIMARY KEY(player_id,event_id),
 FOREIGN KEY(player_id,event_id) REFERENCES player_progression_event_receipts(player_id,event_id) ON DELETE RESTRICT,
 FOREIGN KEY(generation,club_key,season,day) REFERENCES club_training_frozen_sessions(generation,club_key,season,day) ON DELETE RESTRICT
);
CREATE TRIGGER player_training_applied_guard BEFORE INSERT ON player_training_applied_sessions
WHEN EXISTS(SELECT 1 FROM player_training_applied_sessions WHERE player_id=NEW.player_id AND event_id=NEW.event_id)
 OR NOT EXISTS(SELECT 1 FROM club_training_frozen_sessions f JOIN player_progression_event_receipts r
 ON r.player_id=NEW.player_id AND r.event_id=NEW.event_id AND r.world_generation=f.generation
 AND r.season=f.season AND r.day=f.day AND r.world_revision=f.world_revision
 JOIN json_each(f.members_json) m ON json_extract(m.value,'$.playerId')=NEW.player_id
 WHERE f.generation=NEW.generation AND f.club_key=NEW.club_key AND f.season=NEW.season AND f.day=NEW.day AND f.freeze_hash=NEW.freeze_hash)
BEGIN SELECT RAISE(ABORT,'invalid applied training receipt'); END;
CREATE TRIGGER club_training_revisions_no_update BEFORE UPDATE ON club_training_revisions BEGIN SELECT RAISE(ABORT,'immutable training evidence'); END;
CREATE TRIGGER club_training_revisions_no_delete BEFORE DELETE ON club_training_revisions BEGIN SELECT RAISE(ABORT,'immutable training evidence'); END;
CREATE TRIGGER club_training_frozen_sessions_no_update BEFORE UPDATE ON club_training_frozen_sessions BEGIN SELECT RAISE(ABORT,'immutable training evidence'); END;
CREATE TRIGGER club_training_frozen_sessions_no_delete BEFORE DELETE ON club_training_frozen_sessions BEGIN SELECT RAISE(ABORT,'immutable training evidence'); END;
CREATE TRIGGER player_training_applied_sessions_no_update BEFORE UPDATE ON player_training_applied_sessions BEGIN SELECT RAISE(ABORT,'immutable training evidence'); END;
CREATE TRIGGER player_training_applied_sessions_no_delete BEFORE DELETE ON player_training_applied_sessions BEGIN SELECT RAISE(ABORT,'immutable training evidence'); END;
