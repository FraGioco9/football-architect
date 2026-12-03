-- #952 CM-02: immutable observed career events; no historical backfill.
-- SQLite's statement clock provides UTC seconds at the actual write, not
-- a request-start timestamp. All nested writes roll back with their owner.
CREATE TABLE player_career_milestones (
 player_id INTEGER NOT NULL REFERENCES generated_players(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('turned_pro','retired')),
 generation TEXT NOT NULL CHECK(length(generation)=36),
 season_number INTEGER NOT NULL CHECK(typeof(season_number)='integer' AND season_number BETWEEN 1 AND 1000000000),
 age INTEGER NOT NULL CHECK(typeof(age)='integer' AND age BETWEEN 16 AND 40),
 occurred_at INTEGER NOT NULL CHECK(typeof(occurred_at)='integer' AND occurred_at>0),
 PRIMARY KEY(player_id,kind)
);
CREATE TRIGGER career_milestone_insert_guard BEFORE INSERT ON player_career_milestones
BEGIN
 SELECT RAISE(ABORT,'invalid career milestone boundary')
 WHERE NEW.occurred_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM generated_players p JOIN world_state w ON w.id=1
  WHERE p.id=NEW.player_id AND w.generation=NEW.generation AND w.season_number=NEW.season_number
  AND json_type(p.payload_json,'$.age')='integer' AND json_extract(p.payload_json,'$.age')=NEW.age
  AND ((NEW.kind='turned_pro' AND w.phase='active' AND w.day BETWEEN 1 AND 56
   AND p.world_generation=w.generation AND p.entry_season<=w.season_number
   AND json_extract(p.payload_json,'$.career_status')='active')
   OR (NEW.kind='retired' AND w.phase='closed' AND w.day=56
   AND json_extract(p.payload_json,'$.career_status')='retired'
   AND EXISTS(SELECT 1 FROM player_retirement_seasons t WHERE t.generation=w.generation
    AND t.player_id=p.id AND t.last_active_season=w.season_number))));
 SELECT RAISE(ABORT,'career milestone already exists')
 WHERE EXISTS(SELECT 1 FROM player_career_milestones m WHERE m.player_id=NEW.player_id AND m.kind=NEW.kind);
 SELECT RAISE(ABORT,'invalid career milestone order')
 WHERE EXISTS(SELECT 1 FROM player_career_milestones m WHERE m.player_id=NEW.player_id
  AND ((NEW.kind='turned_pro' AND m.kind='retired')
    OR (NEW.kind='retired' AND m.kind='turned_pro'
     AND (m.generation<>NEW.generation OR m.season_number>NEW.season_number OR m.age>NEW.age OR m.occurred_at>NEW.occurred_at))));
END;
CREATE TRIGGER career_milestone_immutable_update BEFORE UPDATE ON player_career_milestones
BEGIN SELECT RAISE(ABORT,'career milestone immutable'); END;
CREATE TRIGGER career_milestone_immutable_delete BEFORE DELETE ON player_career_milestones
BEGIN SELECT RAISE(ABORT,'career milestone immutable'); END;

-- Both official start paths perform the same guarded D0 -> D1 CAS.
-- Do not timestamp players whose earlier activation is unknown on migration.
CREATE TRIGGER career_milestone_season_start AFTER UPDATE OF phase,day ON world_state
WHEN OLD.generation=NEW.generation AND OLD.season_number=NEW.season_number
 AND OLD.phase='preparing' AND OLD.day=0 AND NEW.phase='active' AND NEW.day=1
BEGIN
 INSERT INTO player_career_milestones(player_id,kind,generation,season_number,age,occurred_at)
 SELECT p.id,'turned_pro',NEW.generation,NEW.season_number,json_extract(p.payload_json,'$.age'),unixepoch()
 FROM generated_players p
 WHERE p.world_generation=NEW.generation AND (p.entry_season=NEW.season_number
  OR (NEW.season_number=1 AND p.entry_season=0))
  AND json_extract(p.payload_json,'$.career_status')='active'
  AND NOT EXISTS(SELECT 1 FROM player_career_milestones m WHERE m.player_id=p.id);
END;

-- The existing permanent generator commit can insert an already-eligible
-- player during an active season. Drafts and staged S0 rows are not events.
CREATE TRIGGER career_milestone_active_insert AFTER INSERT ON generated_players
WHEN json_extract(NEW.payload_json,'$.career_status')='active'
 AND EXISTS(SELECT 1 FROM world_state w WHERE w.id=1 AND w.generation=NEW.world_generation
  AND w.season_number=NEW.entry_season AND w.phase='active' AND w.day BETWEEN 1 AND 56)
BEGIN
 INSERT INTO player_career_milestones(player_id,kind,generation,season_number,age,occurred_at)
 SELECT NEW.id,'turned_pro',generation,season_number,json_extract(NEW.payload_json,'$.age'),unixepoch()
 FROM world_state WHERE id=1;
END;

-- Reuse the canonical 0049 retirement boundary. 0046/0050 update the player
-- before inserting that boundary, so age is the actual post-aging value.
CREATE TRIGGER career_milestone_retirement AFTER INSERT ON player_retirement_seasons
BEGIN
 INSERT INTO player_career_milestones(player_id,kind,generation,season_number,age,occurred_at)
 SELECT NEW.player_id,'retired',NEW.generation,NEW.last_active_season,
  json_extract(p.payload_json,'$.age'),unixepoch()
 FROM generated_players p WHERE p.id=NEW.player_id;
END;

-- The existing legacy sporting reset deletes season evidence but retains
-- identities. It cannot safely cross an observed career event.
CREATE TRIGGER career_milestone_reset_fence BEFORE UPDATE OF generation ON world_state
WHEN OLD.generation<>NEW.generation AND EXISTS(SELECT 1 FROM player_career_milestones)
BEGIN SELECT RAISE(ABORT,'career milestones require coherent restore'); END;
