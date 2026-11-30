"""#855 isolated migration tests; never touches remote D1."""
from pathlib import Path
import sqlite3
import unittest
ROOT=Path(__file__).resolve().parents[1]/'migrations'
class ClubRolesMigration(unittest.TestCase):
 def setUp(self):
  self.db=sqlite3.connect(':memory:')
  self.db.execute('PRAGMA foreign_keys=ON')
  for name in ('0013_player_auth.sql','0035_club_licenses.sql'):
   self.db.executescript((ROOT/name).read_text(encoding='utf-8'))
  for id in ('president','coach','other'):
   self.db.execute("INSERT INTO player_accounts(id,email_normalized,password_verifier,email_verified_at,status,created_at,updated_at) VALUES(?,?,?,1,'active',1,1)",(id,id+'@example.invalid','fixture'))
 def tearDown(self): self.db.close()
 def license(self,club,account):
  self.db.execute("INSERT INTO club_license_state VALUES(?,?,1,1,'fixture')",(club,account))
 def migrate(self):
  self.db.executescript((ROOT/'0048_club_role_authority.sql').read_text(encoding='utf-8'))
 def test_existing_conflict_blocks_migration_without_revocation(self):
  self.license('IT-1','president')
  self.license('IT-2','president')
  with self.assertRaises(sqlite3.IntegrityError): self.migrate()
  self.assertEqual(self.db.execute("SELECT club_key,account_id FROM club_license_state ORDER BY club_key").fetchall(),[('IT-1','president'),('IT-2','president')])
 def test_role_guards_cover_both_acquisition_orders(self):
  self.license('IT-1','president')
  self.migrate()
  self.license('IT-2','other')
  with self.assertRaises(sqlite3.IntegrityError): self.license('IT-3','president')
  with self.assertRaises(sqlite3.IntegrityError):
   self.db.execute("INSERT INTO club_coach_terms VALUES('bad','IT-1','other','president',1,10,NULL)")
  self.db.execute("INSERT INTO club_coach_terms VALUES('good','IT-1','coach','president',1,10,NULL)")
  with self.assertRaises(sqlite3.IntegrityError): self.license('IT-3','coach')
  with self.assertRaises(sqlite3.IntegrityError):
   self.db.execute("UPDATE club_license_state SET account_id='coach',version=2 WHERE club_key='IT-2'")
  self.assertEqual(self.db.execute("SELECT role,source FROM club_effective_human_roles WHERE account_id='president'").fetchall(),[('president','license')])
  self.db.execute("UPDATE club_coach_terms SET ended_at=20 WHERE id='good'")
  with self.assertRaises(sqlite3.IntegrityError):
   self.db.execute("INSERT OR REPLACE INTO club_coach_terms VALUES('good','IT-1','coach','president',1,21,NULL)")
  self.assertEqual(set(self.db.execute("SELECT role,source FROM club_effective_human_roles WHERE account_id='president'")),{('president','license'),('coach','president_fallback')})
if __name__=='__main__':unittest.main()
