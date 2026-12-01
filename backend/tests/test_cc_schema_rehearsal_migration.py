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
        # Exact candidate was recovered from the previously certified job.
        # Keep it outside migrations/ until every runtime consumer is aligned.
        stored = Path(__file__).resolve().parents[1] / 'tools' / 'cc-schema-candidate-0051.sql'
        self.assertEqual(stored.read_bytes(), candidate.encode('utf-8'))
        print("CC_DDL_CANDIDATE_META " + json.dumps(result, sort_keys=True))
