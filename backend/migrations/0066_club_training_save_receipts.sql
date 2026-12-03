CREATE TABLE club_training_save_receipts (
 generation TEXT NOT NULL CHECK(length(generation)=36),
 club_key TEXT NOT NULL CHECK(length(club_key) BETWEEN 4 AND 6),
 actor_id TEXT NOT NULL CHECK(length(actor_id)>0),
 request_key_hash TEXT NOT NULL CHECK(length(request_key_hash)=64 AND request_key_hash NOT GLOB '*[^0-9a-f]*'),
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64 AND request_hash NOT GLOB '*[^0-9a-f]*'),
 base_revision INTEGER NOT NULL CHECK(typeof(base_revision)='integer' AND base_revision BETWEEN 0 AND 9007199254740991),
 result_revision INTEGER NOT NULL CHECK(typeof(result_revision)='integer' AND result_revision BETWEEN 0 AND 9007199254740991),
 world_revision INTEGER NOT NULL CHECK(typeof(world_revision)='integer' AND world_revision BETWEEN 0 AND 9007199254740991),
 created_at_ms INTEGER NOT NULL DEFAULT (CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER)),
 CHECK(result_revision=base_revision OR result_revision=base_revision+1),
 PRIMARY KEY(generation,club_key,actor_id,request_key_hash),
 FOREIGN KEY(generation,club_key,base_revision) REFERENCES club_training_revisions(generation,club_key,revision) ON DELETE RESTRICT,
 FOREIGN KEY(generation,club_key,result_revision) REFERENCES club_training_revisions(generation,club_key,revision) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX club_training_save_changed_revision_unique ON club_training_save_receipts(generation,club_key,result_revision) WHERE result_revision>base_revision;
CREATE TRIGGER club_training_save_receipt_guard BEFORE INSERT ON club_training_save_receipts
WHEN NOT EXISTS(SELECT 1 FROM world_state WHERE id=1 AND generation=NEW.generation AND revision=NEW.world_revision)
 OR EXISTS(SELECT 1 FROM club_training_save_receipts q WHERE q.generation=NEW.generation AND q.club_key=NEW.club_key AND q.actor_id=NEW.actor_id AND q.request_key_hash=NEW.request_key_hash)
 OR (NEW.result_revision>NEW.base_revision AND EXISTS(SELECT 1 FROM club_training_save_receipts q WHERE q.generation=NEW.generation AND q.club_key=NEW.club_key AND q.result_revision=NEW.result_revision AND q.result_revision>q.base_revision))
 OR NEW.result_revision IS NOT (SELECT MAX(revision) FROM club_training_revisions WHERE generation=NEW.generation AND club_key=NEW.club_key)
 OR (NEW.result_revision>NEW.base_revision AND NOT EXISTS(SELECT 1 FROM club_training_revisions r WHERE r.generation=NEW.generation AND r.club_key=NEW.club_key AND r.revision=NEW.result_revision AND r.reason='coach-save' AND r.actor_id=NEW.actor_id AND r.world_revision=NEW.world_revision))
BEGIN SELECT RAISE(ABORT,'invalid training save receipt'); END;
CREATE TRIGGER club_training_save_receipts_no_update BEFORE UPDATE ON club_training_save_receipts BEGIN SELECT RAISE(ABORT,'immutable training save receipt'); END;
CREATE TRIGGER club_training_save_receipts_no_delete BEFORE DELETE ON club_training_save_receipts BEGIN SELECT RAISE(ABORT,'immutable training save receipt'); END;
