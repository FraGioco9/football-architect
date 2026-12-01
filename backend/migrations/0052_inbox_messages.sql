-- #588 A10: private account delivery, independent of sporting roles.
CREATE TABLE inbox_messages (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 recipient_account_id TEXT NOT NULL REFERENCES player_accounts(id) ON DELETE CASCADE,
 sender_kind TEXT NOT NULL CHECK(sender_kind IN ('system','user','club')),
 sender_ref TEXT,
 kind TEXT NOT NULL CHECK(kind IN ('information','request')),
 category TEXT NOT NULL CHECK(length(category) BETWEEN 1 AND 64),
 template_key TEXT NOT NULL CHECK(length(template_key) BETWEEN 1 AND 100),
 payload_json TEXT NOT NULL CHECK(length(CAST(payload_json AS BLOB))<=4096 AND json_valid(payload_json) AND json_type(payload_json)='object'),
 source_type TEXT NOT NULL CHECK(length(source_type) BETWEEN 1 AND 64),
 source_id TEXT NOT NULL CHECK(length(source_id) BETWEEN 1 AND 160),
 dedupe_key TEXT NOT NULL CHECK(length(dedupe_key) BETWEEN 1 AND 240),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
 read_at INTEGER CHECK(read_at IS NULL OR (typeof(read_at)='integer' AND read_at>=created_at)),
 CHECK((sender_kind='system' AND sender_ref IS NULL) OR (sender_kind IN ('user','club') AND sender_ref IS NOT NULL AND length(sender_ref) BETWEEN 1 AND 160)),
 UNIQUE(recipient_account_id,dedupe_key)
);
CREATE INDEX inbox_messages_recipient_time ON inbox_messages(recipient_account_id,created_at DESC,id DESC);
CREATE INDEX inbox_messages_unread ON inbox_messages(recipient_account_id,created_at DESC,id DESC) WHERE read_at IS NULL;
