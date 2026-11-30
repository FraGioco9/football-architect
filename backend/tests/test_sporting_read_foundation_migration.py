"""#841 isolated SQLite contract fixtures, not a sporting publication or Worker test."""
import json
import sqlite3
import unittest
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"
GEN = "a" * 36
NEW_GEN = "b" * 36
HASH = "c" * 64

class SportingReadFoundation(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys=ON")
        for filename in (
            "0001_world.sql", "0002_season_artifacts.sql", "0005_admin_calendar_events.sql",
            "0007_season_archives.sql", "0008_archive_reset_guard.sql",
            "0011_end_season_admin_events.sql", "0012_season_archive_summaries.sql",
        ):
            self.db.executescript((MIGRATIONS / filename).read_text())
        # Public match identity is a fixture parent, as in the 0028 schema test.
        self.db.execute("CREATE TABLE public_match_numbers(id INTEGER PRIMARY KEY)")
        self.db.execute("CREATE TABLE generated_players(id INTEGER PRIMARY KEY, payload_json TEXT NOT NULL)")
        for filename in ("0028_match_lineup_result_receipts.sql",
                         "0029_lineup_day_outcomes.sql", "0030_world_reset_lineup_authority.sql",
                         "0049_sporting_read_foundation.sql"):
            self.db.executescript((MIGRATIONS / filename).read_text())
        self.db.execute("UPDATE world_state SET generation=? WHERE id=1", (GEN,))
        self.db.execute("INSERT INTO admin_accounts(id,email_normalized,password_verifier,created_at) VALUES('owner','owner@example.invalid','fixture',1)")

    def tearDown(self):
        self.db.close()

    def closed_predecessor(self, target, close=True):
        season = target - 1
        self.db.execute("INSERT INTO seasons VALUES(?,?,?,?,?,1)", (season, GEN, HASH, HASH, "{}"))
        self.db.execute("UPDATE world_state SET season_number=?,day=56,phase='closed',revision=1 WHERE id=1", (season,))
        self.db.execute("INSERT INTO season_archives VALUES(?,?,?,?,?,?,4082,56,54,1)", (season, GEN, HASH, HASH, HASH, HASH))
        self.db.execute("INSERT INTO season_archive_summaries VALUES(?,?,?,?,?,1)", (season, GEN, HASH, HASH, "{}"))
        if close:
            self.db.execute("""INSERT INTO season_admin_events
                (season_number,event_id,kind,scope,scheduled_day,event_order,status,completed_at,receipt_hash,created_at)
                VALUES(?,'season:close','close-season','world',56,1,'completed',1,?,1)""", (season, HASH))

    def approval(self, target, gen=GEN, source=HASH):
        payload = json.dumps(dict(season=target, sourceSeason=target-1, sourceArchiveHash=source))
        self.db.execute("INSERT INTO season_membership_approvals VALUES(?,?,?,?,?,'owner',1)",
                        (gen, target, source, HASH, payload))

    def match(self, mid, season, home, away, away_kind="real_xi"):
        self.db.execute("INSERT INTO public_match_numbers VALUES(?)", (mid,))
        payload = json.dumps(dict(authority="official", algorithmVersion="temporary-lineup-v1",
            fixture=dict(competitionId="IT-1"), result=dict(
                home=dict(kind="real_xi", appearances=[dict(playerId=p) for p in home]),
                away=dict(kind=away_kind, appearances=[dict(playerId=p) for p in away]))))
        self.db.execute("INSERT INTO match_lineup_result_receipts VALUES(?,?,?,?,?,?,?,?,?,1)",
                        (mid, "m1_"+"a"*32, GEN, season, 13, f"fixture:season:{season}:match:{mid}",
                         "temporary-lineup-v1", HASH, payload))

    def test_generic_approval_requires_closed_source_and_is_immutable(self):
        for target in (3, 4, 5, 10, 50):
            self.closed_predecessor(target)
            with self.assertRaises(sqlite3.IntegrityError):
                self.approval(target, NEW_GEN)
            with self.assertRaises(sqlite3.IntegrityError):
                self.approval(target, source="d"*64)
            self.approval(target)
            with self.assertRaises(sqlite3.IntegrityError):
                self.approval(target)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM season_membership_approvals").fetchone()[0], 5)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE season_membership_approvals SET approved_at=2")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM season_membership_approvals")

    def test_archive_without_close_receipt_is_not_approval(self):
        self.closed_predecessor(3, close=False)
        with self.assertRaises(sqlite3.IntegrityError):
            self.approval(3)

    def test_lookup_tracks_real_appearances_and_uses_player_order_index(self):
        for mid, season in enumerate((1, 2, 3, 4, 5, 10, 50), 1):
            self.match(mid, season, [7, 9], [10])
        self.match(8, 50, [7], [99], "fallback")
        rows = self.db.execute("""SELECT season_number,public_match_id FROM player_match_receipt_lookup
            WHERE generation=? AND player_id=? ORDER BY season_number DESC,day DESC,public_match_id DESC LIMIT 3""", (GEN, 7)).fetchall()
        self.assertEqual(rows, [(50, 8), (50, 7), (10, 6)])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup WHERE player_id=99").fetchone()[0], 0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup_coverage").fetchone()[0], 8)
        plan = self.db.execute("""EXPLAIN QUERY PLAN SELECT public_match_id FROM player_match_receipt_lookup
            WHERE generation=? AND player_id=? ORDER BY season_number DESC,day DESC,public_match_id DESC LIMIT 3""", (GEN, 7)).fetchall()
        self.assertTrue(any("INDEX" in row[3] and "SEARCH" in row[3] for row in plan), plan)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO player_match_receipt_lookup VALUES(?,?,?,?,?,?)", (GEN, 77, 50, 13, 8, "IT-1"))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM player_match_receipt_lookup")

    def test_duplicate_appearance_rolls_back_receipt_index(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.match(1, 3, [7], [7])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM match_lineup_result_receipts").fetchone()[0], 0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup").fetchone()[0], 0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup_coverage").fetchone()[0], 0)

    def test_generation_reset_cleans_lookup_and_generic_approval(self):
        self.closed_predecessor(3)
        self.approval(3)
        self.match(1, 2, [7], [8])
        self.db.execute("INSERT INTO world_reset_permits VALUES(?,?)", (GEN, "d"*36))
        self.db.execute("UPDATE world_state SET generation=?,season_number=0,day=0,revision=0,phase='unstarted'", (NEW_GEN,))
        self.db.execute("DELETE FROM season_membership_approvals WHERE generation=?", (GEN,))
        self.db.execute("DELETE FROM match_lineup_result_receipts WHERE generation=?", (GEN,))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup").fetchone()[0], 0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM season_membership_approvals").fetchone()[0], 0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup_coverage").fetchone()[0], 0)

    def test_legacy_receipt_requires_complete_lookup_before_coverage(self):
        # Simulate a receipt that existed before migration; no auto-backfill.
        self.db.execute("DROP TRIGGER index_frozen_player_appearances")
        self.match(1, 2, [7, 9], [])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup_coverage").fetchone()[0], 0)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO player_match_receipt_lookup_coverage VALUES(?,?,?,?)", (1, GEN, 2, HASH))
        for pid in (7, 9):
            self.db.execute("INSERT INTO player_match_receipt_lookup VALUES(?,?,?,?,?,?)", (GEN, pid, 2, 13, 1, "IT-1"))
        self.db.execute("INSERT INTO player_match_receipt_lookup_coverage VALUES(?,?,?,?)", (1, GEN, 2, HASH))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM player_match_receipt_lookup_coverage")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE player_match_receipt_lookup_coverage SET season_number=3")

    def test_attestation_requires_matching_owner_operation_and_source(self):
        self.closed_predecessor(50)
        self.approval(50)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO season_membership_approval_proofs VALUES(?,?,?,?)", (GEN, 50, HASH, "op"))
        self.db.execute("UPDATE world_state SET revision=2")
        self.db.execute("""INSERT INTO admin_operations
            (id,generation,idempotency_key,request_hash,account_id,command,expected_revision,resulting_revision,outcome_json,created_at)
            VALUES('op',?,'proof-key',?,'owner','approve-qualified-season-v1',1,2,'{}',1)""", (GEN, HASH))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO season_membership_approval_proofs VALUES(?,?,?,?)", (GEN, 50, "d"*64, "op"))
        self.db.execute("INSERT INTO season_membership_approval_proofs VALUES(?,?,?,?)", (GEN, 50, HASH, "op"))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE season_membership_approval_proofs SET source_summary_hash=?", ("e"*64,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM season_membership_approval_proofs")
        self.db.execute("INSERT INTO world_reset_permits VALUES(?,?)", (GEN, "d"*36))
        self.db.execute("UPDATE world_state SET generation=?,season_number=0,day=0,revision=0,phase='unstarted'", (NEW_GEN,))
        self.db.execute("DELETE FROM season_membership_approvals")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM season_membership_approval_proofs").fetchone()[0], 0)

    def test_closed_read_seal_requires_complete_lookup_and_blocks_late_receipts(self):
        self.closed_predecessor(51)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO season_player_read_seals VALUES(?,?,?,?,?)", (GEN, 50, HASH, HASH, 1))
        for mid in range(1, 4083):
            self.match(mid, 50, [7] if mid % 100 == 0 else [], [], "fallback")
        self.db.execute("INSERT INTO season_player_read_seals VALUES(?,?,?,?,?)", (GEN, 50, HASH, HASH, 1))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup WHERE player_id=7").fetchone()[0], 40)
        with self.assertRaises(sqlite3.IntegrityError):
            self.match(4083, 50, [7], [])
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM season_player_read_seals")
        self.db.execute("INSERT INTO world_reset_permits VALUES(?,?)", (GEN, "d"*36))
        self.db.execute("UPDATE world_state SET generation=?,season_number=0,day=0,revision=0,phase='unstarted'", (NEW_GEN,))
        self.db.execute("DELETE FROM season_player_read_seals")
        self.db.execute("DELETE FROM match_lineup_result_receipts")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM player_match_receipt_lookup_coverage").fetchone()[0], 0)

    def test_retirement_boundary_is_recorded_once_in_generation(self):
        self.closed_predecessor(11)
        self.db.execute("INSERT INTO generated_players VALUES(?,?)", (7, json.dumps(dict(career_status="active"))))
        self.db.execute("UPDATE generated_players SET payload_json=? WHERE id=7", (json.dumps(dict(career_status="retired")),))
        self.assertEqual(self.db.execute("SELECT generation,last_active_season FROM player_retirement_seasons WHERE player_id=7").fetchone(), (GEN, 10))
        self.db.execute("UPDATE world_state SET season_number=50,day=0,phase='preparing',revision=2")
        self.assertEqual(self.db.execute("SELECT last_active_season FROM player_retirement_seasons WHERE player_id=7").fetchone()[0], 10)
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE player_retirement_seasons SET last_active_season=50")
        self.db.execute("INSERT INTO world_reset_permits VALUES(?,?)", (GEN, "d"*36))
        self.db.execute("UPDATE world_state SET generation=?,season_number=0,day=0,revision=0,phase='unstarted'", (NEW_GEN,))
        self.db.execute("DELETE FROM player_retirement_seasons")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM generated_players").fetchone()[0], 1)

    def test_active_prefix_requires_committed_publication_and_blocks_late_receipts(self):
        season = 50
        self.db.execute("INSERT INTO seasons VALUES(?,?,?,?,?,1)", (season, GEN, HASH, HASH, "{}"))
        self.db.execute("INSERT INTO season_calendars VALUES(?,?,?,?,?,1)", (season, "initial-leagues-v2", HASH, "{}", "generated"))
        self.db.execute("UPDATE world_state SET season_number=?,day=13,phase='active',revision=9", (season,))
        self.match(1, season, [7], [8])
        for day in range(1,14):
            body = json.dumps(dict(schemaVersion=2,simulationVersion="temporary-lineup-v1",season=season,generation=GEN,day=day,calendarHash=HASH,
                results=[dict(matchId=1,receiptHash=HASH)] if day==13 else []))
            self.db.execute("INSERT INTO season_lineup_day_outcomes VALUES(?,?,?,?,?,?,?,1)", (season,GEN,day,HASH,"temporary-lineup-v1",HASH,body))
        args = (GEN,season,13,HASH,HASH,1,9,"prefix-op")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO season_player_read_prefixes VALUES(?,?,?,?,?,?,?,?)", args)
        outcome = json.dumps(dict(operationId="prefix-op",world=dict(generation=GEN,seasonNumber=season,day=13,phase="active",revision=9)))
        self.db.execute("""INSERT INTO admin_operations
            (id,generation,idempotency_key,request_hash,account_id,command,expected_revision,resulting_revision,outcome_json,created_at)
            VALUES('prefix-op',?,'prefix-test',?,'owner','advance-season-v1',8,9,?,1)""", (GEN,HASH,outcome))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO season_player_read_prefixes VALUES(?,?,?,?,?,?,?,?)", (GEN,season,13,HASH,HASH,0,9,"prefix-op"))
        self.db.execute("INSERT INTO season_player_read_prefixes VALUES(?,?,?,?,?,?,?,?)", args)
        with self.assertRaises(sqlite3.IntegrityError):
            self.match(2,season,[7],[])
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE season_player_read_prefixes SET days_hash=?", ("d"*64,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM season_player_read_prefixes")
        self.db.execute("INSERT INTO world_reset_permits VALUES(?,?)", (GEN,"d"*36))
        self.db.execute("UPDATE world_state SET generation=?,season_number=0,day=0,revision=0,phase='unstarted'", (NEW_GEN,))
        self.db.execute("DELETE FROM season_player_read_prefixes")
        self.db.execute("DELETE FROM match_lineup_result_receipts")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM season_player_read_prefixes").fetchone()[0],0)

if __name__ == "__main__":
    unittest.main()
