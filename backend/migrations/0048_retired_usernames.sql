-- #858: permanent tombstones for previously verified usernames; no owner metadata.
CREATE TABLE retired_usernames (
 username TEXT PRIMARY KEY COLLATE NOCASE NOT NULL
 CHECK (length(username) BETWEEN 3 AND 24 AND username NOT GLOB '*[^A-Za-z0-9_]*' AND username = lower(username) COLLATE BINARY)
) WITHOUT ROWID;
CREATE TRIGGER player_username_retired_insert
BEFORE INSERT ON player_accounts
WHEN EXISTS (SELECT 1 FROM retired_usernames WHERE username=NEW.username COLLATE NOCASE)
BEGIN
 SELECT RAISE(ABORT, 'username_unavailable');
END;
CREATE TRIGGER player_username_retired_update
BEFORE UPDATE OF username ON player_accounts
WHEN EXISTS (SELECT 1 FROM retired_usernames WHERE username=NEW.username COLLATE NOCASE)
BEGIN
 SELECT RAISE(ABORT, 'username_unavailable');
END;
CREATE TRIGGER player_username_retire_rename
AFTER UPDATE OF username ON player_accounts
WHEN OLD.email_verified_at IS NOT NULL AND OLD.username IS NOT NULL
 AND (NEW.username IS NULL OR OLD.username <> NEW.username COLLATE NOCASE)
BEGIN
 INSERT INTO retired_usernames(username) VALUES(lower(OLD.username));
END;
CREATE TRIGGER player_username_retire_delete
AFTER DELETE ON player_accounts
WHEN OLD.email_verified_at IS NOT NULL AND OLD.username IS NOT NULL
BEGIN
 INSERT INTO retired_usernames(username) VALUES(lower(OLD.username));
END;
