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
        CREATE TABLE economic_transactions(id TEXT PRIMARY KEY,purpose TEXT,source_id TEXT,generation TEXT,season INTEGER,day INTEGER,occurred_at INTEGER,lines_json TEXT,reversal_of TEXT);
        CREATE TABLE world_state(id INTEGER PRIMARY KEY,generation TEXT,season_number INTEGER,day INTEGER,phase TEXT);
        CREATE TABLE payroll_runs(id TEXT PRIMARY KEY,generation TEXT,season INTEGER,day INTEGER,club_key TEXT);
        CREATE TABLE payroll_run_milestones(run_id TEXT,kind TEXT,digest TEXT,PRIMARY KEY(run_id,kind));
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
         first_payday_tick,initial_seasons,end_season,annual_salary_base,auto_renew)
        VALUES(?,'IT-1','coach',?,?,101,1,1,28,2,2,100,1)""",(TERM,INV,GEN))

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

    def test_payday_seal_and_receipt(self):
        # Disposable fixture checks seal/receipt shape, not real ledger posting.
        self.appoint()
        self.db.execute("INSERT INTO account_game_activity VALUES('coach',101)")
        self.db.execute("INSERT INTO world_state VALUES(1,?,1,28,'active')",(GEN,))
        seal = """INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,contract_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('seal','seal',?,'IT-1',?,'system','payday_sealed',?,1,28,102,?)"""
        wrong = '{"contractVersion":1,"lastAccessAt":101,"inactive":0,"amountBase":49}'
        correct = '{"contractVersion":1,"lastAccessAt":101,"inactive":0,"amountBase":50}'
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(seal,('a'*64,TERM,GEN,wrong))
        self.db.execute(seal,('a'*64,TERM,GEN,correct))
        self.db.execute("INSERT INTO economic_transactions VALUES('tx','COACH_PAYROLL','receipt',?,1,28,103,?,NULL)",(GEN,'[{"accountId":"club:IT-1","amountArc":-50},{"accountId":"user:coach","amountArc":50}]'))
        receipt = """INSERT INTO club_coach_settlements
          (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,activity_cutoff_at,inactive,transaction_id,occurred_at)
          VALUES('receipt',?,'seal','payday',?,1,28,'coach',?,102,0,'tx',103)"""
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(receipt,(TERM,GEN,49))
        self.db.execute(receipt,(TERM,GEN,50))
        self.assertEqual(self.db.execute("SELECT id FROM club_coach_verified_paydays").fetchall(),[('receipt',)])
        self.db.execute("INSERT INTO economic_transactions VALUES('reverse','REVERSAL','receipt',?,1,28,104,'[]','tx')",(GEN,))
        self.assertEqual(self.db.execute("SELECT id FROM club_coach_verified_paydays").fetchall(),[])

    def test_boundary_requires_final_payday_and_cannot_reactivate(self):
        self.appoint()
        self.db.execute("INSERT INTO account_game_activity VALUES('coach',101)")
        self.db.execute("INSERT INTO world_state VALUES(1,?,2,56,'active')",(GEN,))
        event = """INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,contract_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('renew','renew',?,'IT-1',?,'system','renewed',?,2,56,103,?)"""
        payload = '{"previousVersion":1,"endSeason":3}'
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(event,('a'*64,TERM,GEN,payload))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE club_coach_contracts SET end_season=3,version=2")
        self.db.execute("UPDATE club_coach_contracts SET version=2,renewal_disabled_at=102,renewal_disabled_reason='coach'")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE club_coach_contracts SET end_season=3,version=3")

    def test_financial_close_requires_exact_receipt(self):
        self.appoint()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE club_coach_contracts SET version=2,closed_at=103,close_reason='dismissed'")
        self.db.execute("""INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,contract_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('exit','exit',?,'IT-1',?,'president','dismissed',?,0,0,103,?)""",
          ('a'*64,TERM,GEN,'{"contractVersion":1,"amountBase":200,"nextUnsettledTick":28}'))
        self.db.execute("INSERT INTO economic_transactions VALUES('tx','COACH_DISMISSAL','receipt',?,0,0,103,?,NULL)",(GEN,'[{"accountId":"club:IT-1","amountArc":-200},{"accountId":"user:coach","amountArc":200}]'))
        receipt = """INSERT INTO club_coach_settlements
          (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,transaction_id,occurred_at)
          VALUES('receipt',?,'exit','dismissal',?,0,0,?,200,'tx',103)"""
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(receipt,(TERM,GEN,'other'))
        self.db.execute(receipt,(TERM,GEN,'coach'))
        self.assertEqual(self.db.execute("SELECT id FROM club_coach_verified_terminations").fetchall(),[('receipt',)])
        self.db.execute("UPDATE club_coach_contracts SET version=2,closed_at=103,close_reason='dismissed'")

    def test_amendment_preserves_term_and_irreversible_opt_out(self):
        self.appoint()
        self.db.execute("INSERT INTO world_state VALUES(1,?,1,10,'active')",(GEN,))
        self.db.execute("UPDATE club_coach_contracts SET version=2,renewal_disabled_at=102,renewal_disabled_reason='coach'")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE club_coach_contracts SET version=3,annual_salary_base=150")
        amendment='00000000-0000-4000-8000-000000000004'
        self.db.execute("""INSERT INTO club_coach_invitations
          (id,club_key,inviter_id,candidate_id,license_version,generation,kind,expected_contract_id,expected_contract_version,
          initial_seasons,annual_salary_base,auto_renew,created_at,expires_at)
          VALUES(?,'IT-1','president','coach',1,?,'amendment',?,2,2,150,1,103,604903)""",(amendment,GEN,TERM))
        self.db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=104 WHERE id=?",(amendment,))
        self.db.execute("""INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('amend','amend',?,'IT-1',?,?,'coach','amended',?,1,10,104,?)""",
          ('a'*64,TERM,amendment,GEN,'{"previousVersion":2,"previousSalaryBase":100,"annualSalaryBase":150}'))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE club_coach_contracts SET version=3,annual_salary_base=150,renewal_disabled_at=NULL,renewal_disabled_reason=NULL")
        self.db.execute("UPDATE club_coach_contracts SET version=3,annual_salary_base=150")
        self.assertEqual(self.db.execute("SELECT annual_salary_base,end_season,renewal_disabled_at FROM club_coach_contracts").fetchone(),(150,2,102))

    def test_event_insert_with_d1_expression_depth_limit(self):
        # D1 caps expression trees at 100. Even an ordinary invitation event
        # must compile all BEFORE INSERT triggers without reaching that limit.
        self.db.setlimit(sqlite3.SQLITE_LIMIT_EXPR_DEPTH, 100)
        self.invite()
        self.db.execute("""INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('invite','invite',?,'IT-1',?,'president','invited',?,0,0,100,'{}')""",
          ('a'*64,INV,GEN))
        self.assertEqual(self.db.execute("SELECT kind FROM club_coach_events").fetchone(),('invited',))


    def prepare_payday_amendment(self):
        self.appoint()
        self.db.execute("INSERT INTO account_game_activity VALUES('coach',101)")
        self.db.execute("INSERT INTO world_state VALUES(1,?,1,28,'active')",(GEN,))
        amendment='00000000-0000-4000-8000-000000000004'
        self.db.execute("""INSERT INTO club_coach_invitations
          (id,club_key,inviter_id,candidate_id,license_version,generation,kind,expected_contract_id,expected_contract_version,
          initial_seasons,annual_salary_base,auto_renew,created_at,expires_at)
          VALUES(?,'IT-1','president','coach',1,?,'amendment',?,1,2,150,1,103,604903)""",(amendment,GEN,TERM))
        self.db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=104 WHERE id=?",(amendment,))
        self.db.setlimit(sqlite3.SQLITE_LIMIT_EXPR_DEPTH, 100)
        return amendment

    def insert_payday_amendment(self, amendment, cutoff):
        import json
        self.db.execute("""INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('amend','amend',?,'IT-1',?,?,'coach','amended',?,1,28,104,?)""",
          ('a'*64,TERM,amendment,GEN,json.dumps({"previousVersion":1,"previousSalaryBase":100,"annualSalaryBase":150,"paydayCutoff":cutoff})))

    def test_payday_amendment_before_seal(self):
        amendment=self.prepare_payday_amendment()
        for cutoff in (None,'after'):
            with self.assertRaises(sqlite3.IntegrityError):
                self.insert_payday_amendment(amendment,cutoff)
        self.insert_payday_amendment(amendment,'before')
        self.db.execute("UPDATE club_coach_contracts SET version=2,annual_salary_base=150")
        self.assertEqual(self.db.execute("SELECT annual_salary_base,version FROM club_coach_contracts").fetchone(),(150,2))

    def test_payday_amendment_after_verified_receipt(self):
        amendment=self.prepare_payday_amendment()
        self.db.execute("INSERT INTO payroll_runs VALUES('pay',?,1,28,'IT-1')",(GEN,))
        self.db.execute("INSERT INTO payroll_run_milestones VALUES('pay','sealed',?)",('a'*64,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_payday_amendment(amendment,'before')
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_payday_amendment(amendment,'after')
        self.db.execute("INSERT INTO payroll_run_milestones VALUES('pay','completed',?)",('b'*64,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_payday_amendment(amendment,'after')
        self.db.execute("""INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,contract_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('seal','seal',?,'IT-1',?,'system','payday_sealed',?,1,28,102,?)""",
          ('a'*64,TERM,GEN,'{"contractVersion":1,"lastAccessAt":101,"inactive":0,"amountBase":50}'))
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_payday_amendment(amendment,'after')
        self.db.execute("INSERT INTO economic_transactions VALUES('tx','COACH_PAYROLL','receipt',?,1,28,103,?,NULL)",(GEN,'[{"accountId":"club:IT-1","amountArc":-50},{"accountId":"user:coach","amountArc":50}]'))
        self.db.execute("""INSERT INTO club_coach_settlements
          (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,activity_cutoff_at,inactive,transaction_id,occurred_at)
          VALUES('receipt',?,'seal','payday',?,1,28,'coach',50,102,0,'tx',103)""",(TERM,GEN))
        self.insert_payday_amendment(amendment,'after')
        self.db.execute("UPDATE club_coach_contracts SET version=2,annual_salary_base=150")
        self.assertEqual(self.db.execute("SELECT annual_salary_base,version FROM club_coach_contracts").fetchone(),(150,2))
        self.assertEqual(self.db.execute("SELECT id FROM club_coach_verified_paydays").fetchall(),[('receipt',)])
        self.assertEqual(self.db.execute("SELECT amount_base FROM club_coach_settlements").fetchone(),(50,))

    def test_fixed_salary_forward_guard_preserves_existing_evidence(self):
        self.appoint()
        self.db.execute("INSERT INTO world_state VALUES(1,?,1,10,'active')",(GEN,))
        amendment='00000000-0000-4000-8000-000000000004'
        insert_offer="""INSERT INTO club_coach_invitations
          (id,club_key,inviter_id,candidate_id,license_version,generation,kind,expected_contract_id,expected_contract_version,
          initial_seasons,annual_salary_base,auto_renew,created_at,expires_at)
          VALUES(?,'IT-1','president','coach',1,?,'amendment',?,1,2,150,1,103,604903)"""
        self.db.execute(insert_offer,(amendment,GEN,TERM))
        self.db.executescript((MIGRATIONS / '0056_coach_fixed_salary.sql').read_text())
        with self.assertRaisesRegex(sqlite3.IntegrityError,'coach salary immutable'):
            self.db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=104 WHERE id=?",(amendment,))
        self.db.execute("UPDATE club_coach_invitations SET status='cancelled',resolved_at=104 WHERE id=?",(amendment,))
        with self.assertRaisesRegex(sqlite3.IntegrityError,'coach salary immutable'):
            self.db.execute(insert_offer,('00000000-0000-4000-8000-000000000005',GEN,TERM))
        with self.assertRaisesRegex(sqlite3.IntegrityError,'coach salary immutable'):
            self.db.execute("UPDATE club_coach_contracts SET version=2,annual_salary_base=150 WHERE id=?",(TERM,))
        with self.assertRaisesRegex(sqlite3.IntegrityError,'coach salary immutable'):
            self.db.execute("""INSERT INTO club_coach_events
              (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
              VALUES('amend','amend',?,'IT-1',?,?,'coach','amended',?,1,10,104,?)""",
              ('a'*64,TERM,amendment,GEN,'{"previousVersion":1,"previousSalaryBase":100,"annualSalaryBase":150}'))
        self.db.execute("UPDATE club_coach_contracts SET version=2,renewal_disabled_at=105,renewal_disabled_reason='coach' WHERE id=?",(TERM,))
        self.assertEqual(self.db.execute("SELECT annual_salary_base,version,renewal_disabled_at FROM club_coach_contracts").fetchone(),(100,2,105))
        self.assertEqual(self.db.execute("SELECT status FROM club_coach_invitations WHERE id=?",(amendment,)).fetchone(),('cancelled',))

    def test_fixed_salary_automatic_extension_retains_terms(self):
        self.appoint()
        self.db.executescript((MIGRATIONS / '0056_coach_fixed_salary.sql').read_text())
        self.db.execute("INSERT INTO account_game_activity VALUES('coach',101)")
        self.db.execute("INSERT INTO world_state VALUES(1,?,2,56,'active')",(GEN,))
        self.db.execute("""INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,contract_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('seal56','seal56',?,'IT-1',?,'system','payday_sealed',?,2,56,102,?)""",
          ('a'*64,TERM,GEN,'{"contractVersion":1,"lastAccessAt":101,"inactive":0,"amountBase":50}'))
        self.db.execute("INSERT INTO economic_transactions VALUES('tx56','COACH_PAYROLL','receipt56',?,2,56,103,?,NULL)",(GEN,'[{"accountId":"club:IT-1","amountArc":-50},{"accountId":"user:coach","amountArc":50}]'))
        self.db.execute("""INSERT INTO club_coach_settlements
          (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,activity_cutoff_at,inactive,transaction_id,occurred_at)
          VALUES('receipt56',?,'seal56','payday',?,2,56,'coach',50,102,0,'tx56',103)""",(TERM,GEN))
        self.db.execute("""INSERT INTO club_coach_events
          (id,business_key,request_hash,club_key,contract_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
          VALUES('renew56','renew56',?,'IT-1',?,'system:coach-boundary','renewed',?,2,56,104,?)""",
          ('a'*64,TERM,GEN,'{"previousVersion":1,"endSeason":3}'))
        with self.assertRaisesRegex(sqlite3.IntegrityError,'coach salary immutable'):
            self.db.execute("UPDATE club_coach_contracts SET end_season=3,version=2,annual_salary_base=150")
        self.db.execute("UPDATE club_coach_contracts SET end_season=3,version=2")
        self.assertEqual(self.db.execute("SELECT id,version,initial_seasons,end_season,annual_salary_base,auto_renew,closed_at FROM club_coach_contracts").fetchone(),(TERM,2,2,3,100,1,None))
        self.assertEqual(self.db.execute("SELECT id FROM club_coach_verified_paydays").fetchall(),[('receipt56',)])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM economic_transactions").fetchone(),(1,))

if __name__ == '__main__':
    unittest.main()
