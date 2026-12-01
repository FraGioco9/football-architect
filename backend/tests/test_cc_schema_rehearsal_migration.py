"""Offline coordinated CC DDL rehearsal; never opens a remote database."""
import runpy
import unittest
from pathlib import Path

PROBE = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'tools' / 'rehearse-cc-schema.py'))

class CcSchemaRehearsalTest(unittest.TestCase):
    def test_literal_and_identifier_boundary(self):
        rename = PROBE['renamed_sql']
        self.assertEqual(rename("SELECT amount_arc, 'amount_arc', '$.amountArc', 'ARC_ACQUISITION', \"amount_arc\" -- amount_arc"),
                         "SELECT amount_cc, 'amount_arc', '$.amountArc', 'ARC_ACQUISITION', \"amount_cc\" -- amount_arc")

    def test_coordinated_ddl_and_rollback(self):
        result = PROBE['run_coordinated']()
        self.assertEqual(result['result'], 'COORDINATED_REHEARSAL_PASS')
        self.assertEqual(result['renamed_columns'], 14)
        self.assertEqual(result['negative_guards'], 8)
        self.assertFalse(result['production_migration_certified'])

    def test_narrowed_candidate_and_paid_history(self):
        import hashlib
        import json
        result = PROBE['run_coordinated'](narrow=True, with_payroll=True, emit_sql=True)
        self.assertEqual(result['result'], 'COORDINATED_REHEARSAL_PASS')
        self.assertEqual(result['renamed_columns'], 14)
        self.assertEqual(result['negative_guards'], 12)
        self.assertLess(result['recreated_objects'], result['baseline_objects'])
        self.assertTrue(result['payroll_fixture'])
        self.assertFalse(result['production_migration_certified'])
        candidate = result.pop('candidate_sql')
        self.assertEqual(hashlib.sha256(candidate.encode()).hexdigest(), result['candidate_sha256'])
        # The active forward migration must be the exact native-certified artifact.
        stored = Path(__file__).resolve().parents[1] / 'migrations' / '0051_conductor_credits_columns.sql'
        self.assertEqual(stored.read_bytes(), candidate.encode('utf-8'))
        print("CC_DDL_CANDIDATE_META " + json.dumps(result, sort_keys=True))

    def test_pinned_sql_file_replays_historical_entries_and_materializes_new_entries(self):
        """Apply the exact reviewed artifact, not a regenerated statement list."""
        import hashlib
        import json
        import sqlite3

        candidate = Path(__file__).resolve().parents[1] / 'migrations' / '0051_conductor_credits_columns.sql'
        ddl = candidate.read_bytes()
        self.assertEqual(hashlib.sha256(ddl).hexdigest(),
                         '4b54a239bec40bcfec256663fdbcf31d68afe4b66aa086b5e6ee6edaf6ef0772')
        db = PROBE['prepare_baseline']()
        try:
            PROBE['seed_signed_and_ledger'](db)
            PROBE['seed_payroll'](db)
            before_schema, before_rows = PROBE['schema'](db), PROBE['rows'](db)
            historic = db.execute("SELECT id,request_hash,lines_json FROM economic_transactions ORDER BY id").fetchall()
            signed = db.execute('SELECT * FROM player_signed_contracts ORDER BY id')
            signed_v1 = [dict(zip([c[0] for c in signed.description], row)) for row in signed.fetchall()]
            # SQLite executescript commits any prior transaction, so start a new
            # explicit transaction in the script. Only the disposable DB is used.
            db.executescript("BEGIN;\n" + ddl.decode('utf-8'))
            self.assertTrue(db.in_transaction)
            self.assertEqual(PROBE['rows'](db), before_rows)
            signed = db.execute('SELECT id,player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,scheduled_end_tick,annual_salary_cc AS annual_salary_arc,minimum_cc AS minimum_arc,reference_cc AS reference_arc,maximum_cc AS maximum_arc,policy_version,signed_mandate_id,ai_demand_cc AS ai_demand_arc,signing_key,closed_tick,close_reason FROM player_signed_contracts ORDER BY id')
            self.assertEqual([dict(zip([c[0] for c in signed.description], row)) for row in signed.fetchall()], signed_v1)
            self.assertEqual(db.execute("SELECT id,request_hash,lines_json FROM economic_transactions ORDER BY id").fetchall(), historic)
            balances = lambda: db.execute("SELECT id,balance_cc,reserved_cc,available_cc FROM economic_available_balances ORDER BY id").fetchall()
            original_balances = balances()
            insert = """INSERT INTO economic_transactions
                (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,
                 config_version,source_id,occurred_at,reversal_of,lines_json)
                VALUES(?,?,?,?,?,'system','fixture','cc-test-v1','cc-cutover-probe',2,?,?)"""
            def post(key, purpose, lines, reversal=None):
                payload = json.dumps(lines, separators=(',', ':'))
                db.execute(insert, (key, key, key, hashlib.sha256(payload.encode()).hexdigest(),
                                    purpose, reversal, payload))
                return payload

            # Physical SQL uses CC, but the persisted V1 wire contract is
            # deliberately unchanged. Reject unversioned new JSON keys.
            with self.assertRaises(sqlite3.IntegrityError):
                post('4'.zfill(36), 'CAPITAL_PURCHASE',
                     [{"accountId":"reserve","amountCc":-1},{"accountId":"club:IT-1","amountCc":1}])
            self.assertEqual(balances(), original_balances)
            txid = '5'.zfill(36)
            payload = post(txid, 'CAPITAL_PURCHASE',
                           [{"accountId":"reserve","amountArc":-1},{"accountId":"club:IT-1","amountArc":1}])
            self.assertEqual(db.execute("SELECT account_id,amount_cc FROM economic_entries WHERE transaction_id=? ORDER BY line_no", (txid,)).fetchall(),
                             [('reserve', -1), ('club:IT-1', 1)])
            self.assertEqual(db.execute("SELECT lines_json FROM economic_transactions WHERE id=?", (txid,)).fetchone(), (payload,))
            self.assertEqual(db.execute("SELECT SUM(balance_cc) FROM economic_balances").fetchone(), (0,))
            reverse_id = '6'.zfill(36)
            post(reverse_id, 'REVERSAL',
                 [{"accountId":"reserve","amountArc":1},{"accountId":"club:IT-1","amountArc":-1}], txid)
            self.assertEqual(balances(), original_balances)
            with self.assertRaises(sqlite3.IntegrityError):
                post('7'.zfill(36), 'REVERSAL',
                     [{"accountId":"reserve","amountArc":1},{"accountId":"club:IT-1","amountArc":-1}], txid)
            self.assertEqual(db.execute("SELECT annual_salary_cc,due_cc,outstanding_cc FROM payroll_claim_outstanding WHERE id='cc-claim'").fetchone(), (125, 62, 52))
            self.assertEqual(db.execute("SELECT id,request_hash,lines_json FROM economic_transactions WHERE id IN (?,?,?) ORDER BY id", tuple(row[0] for row in historic)).fetchall(), historic)
            PROBE['checked'](db)
            db.rollback()
            self.assertEqual(PROBE['schema'](db), before_schema)
            self.assertEqual(PROBE['rows'](db), before_rows)
        finally:
            db.close()

    def test_runtime_sql_dependency_inventory(self):
        """Emit an exact source inventory; matches are not automatic edits."""
        import json
        import re
        root = Path(__file__).resolve().parents[2]
        names = PROBE['IDENTIFIERS']
        pattern = re.compile(r'(?<![A-Za-z0-9_])(?:' + '|'.join(map(re.escape, sorted(names))) + r')(?![A-Za-z0-9_])')
        inventory = {}
        # Read only checked-in source-shaped trees; avoid migrations, candidate
        # DDL, dependency directories, and generated HTML. A matching line can
        # be SQL, an API alias, a fixture or a historical literal: review each.
        for directory in ('backend/src', 'backend/tools', 'backend/tests', 'tools'):
            for source in sorted((root / directory).rglob('*')):
                if not source.is_file() or source.suffix not in ('.ts', '.mts', '.js', '.mjs', '.cjs', '.py'):
                    continue
                if any(part in ('node_modules', '__pycache__', '.git') for part in source.parts):
                    continue
                if source.name in ('rehearse-cc-schema.py', 'test_cc_schema_rehearsal_migration.py'):
                    continue
                hits = {}
                for line_no, line in enumerate(source.read_text(encoding='utf-8').splitlines(), 1):
                    for name in set(pattern.findall(line)):
                        hits.setdefault(name, []).append(line_no)
                if hits:
                    inventory[source.relative_to(root).as_posix()] = hits
        # Old physical columns must not survive in the canonical ledger/Genesis SQL.
        for path in ('backend/src/economic-ledger.ts', 'backend/src/economic-genesis.ts',
                     'backend/src/payroll-affordability.ts', 'backend/src/payroll-settlement-command.ts',
                     'backend/src/reward-settlement-command.ts', 'backend/src/admin-inspection.ts'):
            self.assertNotIn(path, inventory)
        # The frozen signed digest still has its original V1 field names.
        self.assertIn('backend/src/opening-world-operator.ts', inventory)
        for path, hits in sorted(inventory.items()):
            print("CC_SQL_DEPENDENCIES " + json.dumps({"path": path, "identifiers": hits}, sort_keys=True))
        print("CC_SQL_DEPENDENCY_META " + json.dumps({"files": len(inventory), "scope": "backend runtime/tools/tests and root tools; unclassified lexical matches, not a completeness or migration certificate"}, sort_keys=True))
