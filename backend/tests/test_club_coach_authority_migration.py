"""#855 V2 schema boundary checks on disposable SQLite; not a full D1 rehearsal."""
import sqlite3
import unittest
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / 'migrations'
GEN = '00000000-0000-4000-8000-000000000001'
INV = '00000000-0000-4000-8000-000000000002'
TERM = '00000000-0000-4000-8000-000000000003'

class CoachAuthorityMigrationTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.execute('PRAGMA foreign_keys=ON')
        self.db.executescript("""
        CREATE TABLE player_accounts(id TEXT PRIMARY KEY,status TEXT,email_verified_at INTEGER);
        CREATE TABLE economic_transactions(id TEXT PRIMARY KEY);
        INSERT INTO player_accounts VALUES('president','active',1),('coach','active',1),('other','active',1);
        """)
        self.db.executescript((MIGRATIONS / '0035_club_licenses.sql').read_text())
        self.db.executescript((MIGRATIONS / '0053_club_coach_authority.sql').read_text())
        self.db.execute("INSERT INTO club_license_state VALUES('IT-1','president',1,1,'admin')")

    def tearDown(self):
        self.db.close()

    def invite(self):
        self.db.execute("""INSERT INTO club_coach_invitations
        (id,club_key,inviter_id,candidate_id,license_version,generation,kind,initial_seasons,
         annual_salary_base,auto_renew,created_at,expires_at)
        VALUES(?,'IT-1','president','coach',1,?,'appointment',2,100,1,100,604900)""",(INV,GEN))

    def contract(self):
        self.db.execute("""INSERT INTO club_coach_contracts
        (id,club_key,coach_id,invitation_id,generation,signed_at,start_season,start_day,
         initial_seasons,end_season,annual_salary_base,auto_renew)
        VALUES(?,'IT-1','coach',?,?,101,1,1,2,2,100,1)""",(TERM,INV,GEN))

    def appoint(self):
        self.invite()
        self.db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=101")
        self.contract()

    def test_consent_and_history(self):
        self.invite()
        with self.assertRaises(sqlite3.IntegrityError):
            self.contract()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=604900")
        self.db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=101")
        self.contract()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM club_coach_contracts")
        self.db.execute("UPDATE club_coach_contracts SET version=2,renewal_disabled_at=102,renewal_disabled_reason='inactivity'")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE club_coach_contracts SET version=3,renewal_disabled_at=NULL,renewal_disabled_reason=NULL")

    def test_license_both_orders(self):
        self.appoint()
        for key in ('IT-1','IT-2'):
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute("INSERT INTO club_license_state VALUES(?,'coach',1,2,'admin') ON CONFLICT(club_key) DO UPDATE SET account_id=excluded.account_id",(key,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("INSERT INTO club_license_state VALUES('IT-2','president',1,2,'admin')")
        self.db.execute("UPDATE club_coach_contracts SET version=2,closed_at=103,close_reason='license_acquired'")
        self.db.execute("UPDATE club_license_state SET account_id='coach',version=2 WHERE club_key='IT-1'")
        self.assertEqual(self.db.execute("SELECT account_id FROM club_license_state").fetchone()[0],'coach')

    def test_license_first_blocks_coach(self):
        self.db.execute("INSERT INTO club_license_state VALUES('IT-2','coach',1,2,'admin')")
        self.invite()
        self.db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=101")
        with self.assertRaises(sqlite3.IntegrityError):
            self.contract()

    def test_transfer_preserves_contract_and_delete_guard(self):
        self.appoint()
        self.db.execute("UPDATE club_license_state SET account_id='other',version=2 WHERE club_key='IT-1'")
        self.assertIsNone(self.db.execute("SELECT closed_at FROM club_coach_contracts").fetchone()[0])
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM player_accounts WHERE id='coach'")
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(),[])

    def test_stale_invitation(self):
        self.invite()
        self.db.execute("UPDATE club_license_state SET account_id='other',version=2 WHERE club_key='IT-1'")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=101")

    def test_activity_is_monotonic(self):
        self.db.execute("INSERT INTO account_game_activity VALUES('coach',100)")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE account_game_activity SET last_access_at=99")
        self.db.execute("UPDATE account_game_activity SET last_access_at=101")

if __name__ == '__main__':
    unittest.main()
