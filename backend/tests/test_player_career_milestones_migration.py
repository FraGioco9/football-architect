"""#952 focused SQLite trigger tests; disposable schema, not native D1 acceptance."""
import json
import sqlite3
import time
import unittest
from pathlib import Path

M = Path(__file__).resolve().parents[1] / 'migrations'
GEN = '00000000-0000-4000-8000-000000000001'
OTHER = '00000000-0000-4000-8000-000000000002'

class CareerMilestoneTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.execute('PRAGMA foreign_keys=ON')
        self.db.executescript("""
        CREATE TABLE world_state(id INTEGER PRIMARY KEY,generation TEXT,season_number INTEGER,day INTEGER,phase TEXT);
        CREATE TABLE generated_players(id INTEGER PRIMARY KEY,world_generation TEXT,entry_season INTEGER,payload_json TEXT);
        CREATE TABLE world_reset_permits(generation TEXT,operation_id TEXT);
        """)
        self.db.execute("INSERT INTO world_state VALUES(1,?,0,0,'unstarted')", (GEN,))
        # Extract the unchanged 0049 boundary definition; other sporting tables
        # are not needed for this focused trigger-composition test.
        migration = (M / '0049_sporting_read_foundation.sql').read_text()
        start = migration.index('CREATE TABLE player_retirement_seasons')
        end = migration.index('-- Active read attestation:', start)
        self.db.executescript(migration[start:end])
        self.db.executescript((M / '0064_player_career_milestones.sql').read_text())

    def tearDown(self):
        self.db.close()

    def player(self, i, age=18, season=0, generation=GEN, status='active'):
        self.db.execute('INSERT INTO generated_players VALUES(?,?,?,?)',
                        (i,generation,season,json.dumps({'age':age,'career_status':status})))

    def state(self, season, day, phase):
        self.db.execute('UPDATE world_state SET season_number=?,day=?,phase=?',
                        (season,day,phase))

    def events(self):
        return self.db.execute('SELECT player_id,kind,season_number,age,occurred_at FROM player_career_milestones ORDER BY player_id,kind').fetchall()

    def test_opening_activation_scale_and_atomic_rollback(self):
        for i in range(1,6401):
            self.player(i)
        self.state(1,0,'preparing')
        self.assertEqual(self.events(),[])
        self.db.commit()
        with self.assertRaises(RuntimeError):
            with self.db:
                self.state(1,1,'active')
                self.assertEqual(len(self.events()),6400)
                raise RuntimeError('rollback')
        self.assertEqual(self.events(),[])
        before = int(time.time())
        self.state(1,1,'active')
        rows = self.events()
        self.assertEqual(len(rows),6400)
        self.assertEqual(len({r[4] for r in rows}),1)
        self.assertTrue(before<=rows[0][4]<=int(time.time()))
        self.state(1,1,'active')
        self.assertEqual(self.events(),rows)
        self.state(1,2,'active')
        self.assertEqual(self.events(),rows)

    def test_later_entry_and_retirement_boundary(self):
        self.player(1,39)
        self.state(1,0,'preparing')
        self.state(1,1,'active')
        self.state(1,3,'active')
        self.player(2,18,1)
        self.assertEqual([r[:4] for r in self.events()],[(1,'turned_pro',1,39),(2,'turned_pro',1,18)])
        self.state(1,56,'closed')
        self.db.execute("UPDATE generated_players SET payload_json=json_set(payload_json,'$.career_status','retired','$.age',40) WHERE id=1")
        self.state(2,0,'preparing')
        self.player(3,19,2)
        self.state(2,1,'active')
        self.assertEqual([r[:4] for r in self.events()],[(1,'retired',1,40),(1,'turned_pro',1,39),(2,'turned_pro',1,18),(3,'turned_pro',2,19)])
        self.assertEqual(self.db.execute('SELECT last_active_season FROM player_retirement_seasons').fetchone(),(1,))

    def test_legacy_and_reset_guards(self):
        self.player(1)
        self.state(2,0,'preparing')
        self.state(2,1,'active')
        self.assertEqual(self.events(),[])
        self.player(2,18,2)
        for sql in ["UPDATE player_career_milestones SET age=19",
                    "DELETE FROM player_career_milestones",
                    "INSERT OR REPLACE INTO player_career_milestones SELECT * FROM player_career_milestones",
                    "UPDATE world_state SET generation='"+OTHER+"'"]:
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute(sql)
        self.assertEqual(len(self.events()),1)

    def test_pre_activation_reset_and_no_future_event(self):
        self.player(1)
        self.state(1,0,'preparing')
        self.db.execute("UPDATE world_state SET generation=?,season_number=0,day=0,phase='unstarted'",(OTHER,))
        self.assertEqual(self.events(),[])
        self.db.execute('UPDATE generated_players SET world_generation=? WHERE id=1',(OTHER,))
        self.state(1,0,'preparing')
        self.state(1,1,'active')
        self.assertEqual([r[:4] for r in self.events()],[(1,'turned_pro',1,18)])

if __name__ == '__main__':
    unittest.main()
