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
