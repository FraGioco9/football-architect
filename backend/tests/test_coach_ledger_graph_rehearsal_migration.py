"""Offline #855 ledger purpose graph-rebuild probe, NOT a migration.

Runs only against a fresh synthetic SQLite database using checked-in
0001..0053. Existing route guards intentionally remain unchanged, so new
Coach purposes cannot be posted even if the table CHECK is extended.
"""
import hashlib
import json
import runpy
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROBE = runpy.run_path(str(ROOT / 'tools' / 'rehearse-cc-schema.py'))
PARENT = 'economic_transactions'
CHILDREN = ('economic_entries', 'economic_hold_releases',
            'payroll_payment_receipts', 'club_coach_settlements')
GRAPH = (PARENT, *CHILDREN)
PURPOSES = ('COACH_PAYROLL', 'COACH_DISMISSAL', 'COACH_RESIGNATION')
quote = PROBE['quote']


def prepare():
    db = PROBE['prepare_baseline']()
    try:
        PROBE['seed_signed_and_ledger'](db)
        PROBE['seed_payroll'](db)
        for version in (51, 52, 53):
            paths = list((ROOT / 'migrations').glob(f'{version:04d}_*.sql'))
            if len(paths) != 1:
                raise AssertionError('unexpected migration inventory')
            db.executescript(paths[0].read_text(encoding='utf-8'))
        # Additional genuine old-purpose transactions exercise the self FK.
        def post(key, purpose, legs, reversal=None, hold=None):
            tx = str(key).zfill(36)
            payload = json.dumps([dict(accountId=account, amountArc=amount)
                                  for account, amount in legs], separators=(',', ':'))
            db.execute("""INSERT INTO economic_transactions
                (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,
                 config_version,source_id,occurred_at,reversal_of,hold_id,lines_json)
                VALUES(?,?,?,?,?,'system','fixture','cc-test-v1','coach-graph-probe',2,?,?,?)""",
                       (tx, tx, tx, hashlib.sha256(payload.encode()).hexdigest(),
                        purpose, reversal, hold, payload))
            return tx
        original = post(4, 'CAPITAL_PURCHASE', [('reserve', -1), ('club:IT-1', 1)])
        post(5, 'REVERSAL', [('reserve', 1), ('club:IT-1', -1)], original)
        db.execute("INSERT INTO economic_accounts VALUES('club:IT-2','CLUB_TREASURY','IT-2',2)")
        db.execute("INSERT INTO economic_accounts VALUES('user:fixture','USER_WALLET','fixture',2)")
        linked = post(6, 'SPORTING_TRANSFER', [('club:IT-1', -1), ('club:IT-2', 1)], hold='hold')
        post(7, 'ARC_ACQUISITION', [('reserve', -2), ('user:fixture', 2)])
        # The canonical materialization trigger already releases the hold.
        # Verify the exact receipt instead of attempting a duplicate insert.
        release = db.execute("""SELECT id,hold_id,amount_cc,transaction_id,actor_id,created_at
            FROM economic_hold_releases WHERE transaction_id=?""", (linked,)).fetchall()
        if release != [('post:' + linked, 'hold', 1, linked, 'fixture', 2)]:
            raise AssertionError('missing or mismatched automatic hold release')
        db.commit()
        PROBE['checked'](db)
        return db
    except BaseException:
        db.close()
        raise


def inbound(db):
    result = set()
    for _, name in PROBE['objects'](db):
        for row in db.execute('PRAGMA foreign_key_list(' + quote(name) + ')'):
            if row[2] in GRAPH:
                result.add((name, row[2]))
    return result


def normalized_definition(sql):
    # SQLite quotes identifiers when it rewrites references on ALTER RENAME.
    # Normalize identifier tokens only, never string literals or comments.
    def replace(token):
        name = PROBE['identifier'](token.group())
        return name if name is not None else token.group()
    return PROBE['SQL_TOKENS'].sub(replace, sql)


def extend_purpose(sql):
    marker = "'MANDATE_TRADE','REVERSAL'))"
    if sql.count(marker) != 1 or any(p in sql for p in PURPOSES):
        raise AssertionError('unexpected economic purpose CHECK')
    return sql.replace(marker, "'MANDATE_TRADE','REVERSAL'," +
                       ','.join("'" + p + "'" for p in PURPOSES) + '))')


def candidate(db, narrow=False):
    expected = {(PARENT, PARENT), *((name, PARENT) for name in CHILDREN)}
    if inbound(db) != expected:
        raise AssertionError('ledger FK graph changed; review before rebuilding')
    definitions = PROBE['schema'](db)
    # First rehearsal removes all views/triggers in the same transaction:
    # avoid a dangling transitive view on ALTER. Narrow the set before a
    # migration is proposed; preserve original creation order for siblings.
    ordered = db.execute("""SELECT type,name,tbl_name,sql FROM sqlite_schema
        WHERE type IN ('view','trigger') AND sql IS NOT NULL ORDER BY rowid""").fetchall()
    if narrow:
        # Views depending on the rebuilt graph, then transitive consumers.
        tokens = {name: PROBE['identifiers'](sql) for _, name, _, sql in ordered}
        affected = set(GRAPH)
        while True:
            added = {name for kind, name, _, _ in ordered
                     if kind == 'view' and tokens[name] & affected}
            if added <= affected:
                break
            affected |= added
        # All sibling triggers on an affected table retain creation order.
        trigger_tables = {table for kind, name, table, _ in ordered
                          if kind == 'trigger' and
                          (table in GRAPH or tokens[name] & affected)}
        ordered = [row for row in ordered if
                   (row[0] == 'view' and row[1] in affected) or
                   (row[0] == 'trigger' and row[2] in trigger_tables)]
    tables = {name: sql for kind, name, _, sql in definitions
              if kind == 'table' and name in GRAPH}
    if set(tables) != set(GRAPH):
        raise AssertionError('missing ledger graph table')
    shadow = {name: '__coach_probe_' + name for name in GRAPH}
    if any(name in {row[1] for row in definitions} for name in shadow.values()):
        raise AssertionError('shadow table exists')
    statements = ['DROP TRIGGER ' + quote(name) for kind, name, _, _ in reversed(ordered)
                  if kind == 'trigger']
    statements += ['DROP VIEW ' + quote(name) for kind, name, _, _ in reversed(ordered)
                   if kind == 'view']
    for name in GRAPH:
        sql = tables[name]
        if name == PARENT:
            sql = extend_purpose(sql)
        # Replace table identifier tokens in table definitions only.
        # This handles the parent self reference and child FK targets.
        def remap(token):
            value = PROBE['identifier'](token.group())
            return quote(shadow[value]) if value in shadow else token.group()
        statements.append(PROBE['SQL_TOKENS'].sub(remap, sql))
        columns = ','.join(quote(col) for col in PROBE['columns'](db, name))
        statements.append(f'INSERT INTO {quote(shadow[name])} ({columns}) '
                          f'SELECT {columns} FROM {quote(name)}')
    statements += ['DROP TABLE ' + quote(name) for name in reversed(GRAPH)]
    statements += [f'ALTER TABLE {quote(shadow[name])} RENAME TO {quote(name)}'
                   for name in GRAPH]
    statements += [sql for kind, _, table, sql in definitions
                   if kind == 'index' and table in GRAPH and sql is not None]
    statements += [sql for kind, _, _, sql in ordered if kind == 'view']
    statements += [sql for kind, _, _, sql in ordered if kind == 'trigger']
    return statements


def apply_probe(db, statements, fail_after_drop=False):
    if db.in_transaction or db.execute('PRAGMA foreign_keys').fetchone() != (1,):
        raise AssertionError('isolated FK-enforced transaction required')
    db.execute('BEGIN IMMEDIATE')
    try:
        db.execute('PRAGMA defer_foreign_keys=ON')
        for statement in statements:
            db.execute(statement)
            if fail_after_drop and statement == 'DROP TABLE ' + quote(PARENT):
                raise RuntimeError('injected graph rollback')
        PROBE['checked'](db)
        db.commit()
        PROBE['checked'](db)
    except BaseException:
        db.rollback()
        raise


class CoachLedgerGraphRehearsalTest(unittest.TestCase):
    def test_graph_rebuild_preserves_historical_receipts_and_guards(self):
        db = prepare()
        try:
            before_rows = PROBE['rows'](db)
            before_schema = PROBE['schema'](db)
            self.assertGreater(len(before_rows['payroll_payment_receipts']), 0)
            self.assertGreater(len(before_rows['economic_hold_releases']), 1)
            self.assertTrue(any(row[13] is not None for row in before_rows[PARENT]))
            self.assertTrue(any(row[14] is not None for row in before_rows[PARENT]))
            before_fks = inbound(db)
            statements = candidate(db)
            apply_probe(db, statements)
            self.assertEqual(PROBE['rows'](db), before_rows)
            self.assertEqual(inbound(db), before_fks)
            self.assertEqual(db.execute('PRAGMA foreign_keys').fetchone(), (1,))
            after_schema = PROBE['schema'](db)
            expected = [(kind, name, table, extend_purpose(sql) if name == PARENT
                         and kind == 'table' else sql)
                        for kind, name, table, sql in before_schema]
            def normalized(rows):
                return [(kind, name, table, normalized_definition(sql) if sql else None)
                        for kind, name, table, sql in rows]
            self.assertEqual(normalized(after_schema), normalized(expected))
            for statement in (
                "UPDATE economic_transactions SET request_hash='x'",
                "DELETE FROM economic_entries",
                "DELETE FROM economic_hold_releases",
                "DELETE FROM payroll_payment_receipts",
            ):
                PROBE['reject'](db, statement)
            # Even after CHECK widening the old route trigger must still reject
            # all new purposes. Domain authorization is a separate checkpoint.
            for purpose in PURPOSES:
                legs = [('user:fixture', -1), ('club:IT-1', 1)] if purpose == 'COACH_RESIGNATION' else [('club:IT-1', -1), ('user:fixture', 1)]
                payload = json.dumps([dict(accountId=account, amountArc=amount) for account, amount in legs], separators=(',', ':'))
                with self.assertRaisesRegex(sqlite3.IntegrityError, 'economic invalid route'):
                    db.execute("""INSERT INTO economic_transactions
                        (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,
                         config_version,source_id,occurred_at,lines_json)
                        VALUES(?,?,?,?,?,'system','fixture','cc-test-v1','probe',3,?)""",
                               ('8'.zfill(36), 'blocked', 'blocked', 'a'*64, purpose, payload))
            db.rollback()
            self.assertEqual(PROBE['rows'](db), before_rows)
        finally:
            db.close()

    def test_narrow_rebuild_matches_broad_and_preserves_trigger_order(self):
        broad, narrow = prepare(), prepare()
        try:
            # Prepare once per isolated DB; world generations can differ,
            # so compare each row snapshot to its own baseline.
            before = PROBE['rows'](narrow)
            before_broad = PROBE['rows'](broad)
            def trigger_order(db):
                groups = {}
                for name, table in db.execute("SELECT name,tbl_name FROM sqlite_schema WHERE type='trigger' ORDER BY rowid"):
                    groups.setdefault(table, []).append(name)
                return groups
            ordering = trigger_order(narrow)
            full, scoped = candidate(broad), candidate(narrow, narrow=True)
            self.assertLess(len(scoped), len(full))
            apply_probe(broad, full)
            apply_probe(narrow, scoped)
            self.assertEqual(PROBE['rows'](broad), before_broad)
            self.assertEqual(PROBE['rows'](narrow), before)
            self.assertEqual(PROBE['schema'](narrow), PROBE['schema'](broad))
            self.assertEqual(trigger_order(narrow), ordering)
            self.assertEqual(inbound(narrow), inbound(broad))
            PROBE['checked'](narrow)
        finally:
            broad.close()
            narrow.close()

    def test_candidate_sql_is_deterministic_and_replays_legacy_posting(self):
        # The schema-only and populated probes must generate identical bytes.
        # Export reviewed statement bytes to exact-head CI evidence only; no
        # active migration is created or executed outside this disposable DB.
        populated = prepare()
        empty = PROBE['prepare_baseline']()
        try:
            for version in (51, 52, 53):
                paths = list((ROOT / 'migrations').glob(f'{version:04d}_*.sql'))
                self.assertEqual(len(paths), 1)
                empty.executescript(paths[0].read_text(encoding='utf-8'))
            before_empty = PROBE['rows'](empty)
            before_populated = PROBE['rows'](populated)
            statements = candidate(populated, narrow=True)
            self.assertEqual(statements, candidate(empty, narrow=True))
            header = ('-- #855: offline CHECK-only ledger graph candidate; NOT authorized for remote use.\n'
                      '-- Run within one FK-enforced transaction. Existing route guards remain closed.\n')
            ddl = header + 'PRAGMA defer_foreign_keys=ON;\n' + ''.join(
                statement.rstrip(';') + ';\n' for statement in statements)
            digest = hashlib.sha256(ddl.encode('utf-8')).hexdigest()
            # Pin the exact SQL recovered from the successful 106b1bc CI log.
            pinned = (ROOT / 'tests' / 'fixtures' / 'coach-ledger-check-only.sql').read_bytes()
            self.assertEqual(hashlib.sha256(pinned).hexdigest(),
                             '30e71b4f6d1d6c77890e9b0950981a35f3cda6f026694fd38024d6b60fa16941')
            self.assertEqual(pinned, ddl.encode('utf-8'))
            ddl = pinned.decode('utf-8')
            for db in (empty, populated):
                db.executescript('BEGIN IMMEDIATE;\n' + ddl)
                self.assertTrue(db.in_transaction)
                PROBE['checked'](db)
                db.commit()
                PROBE['checked'](db)
            self.assertEqual(PROBE['rows'](empty), before_empty)
            self.assertEqual(PROBE['rows'](populated), before_populated)
            # Old ledger writes still materialize the canonical V1 envelope,
            # and a reversal restores balances without changing old receipts.
            balances = lambda: populated.execute(
                'SELECT id,balance_cc,reserved_cc,available_cc FROM economic_available_balances ORDER BY id').fetchall()
            original = balances()
            def post(key, purpose, legs, reversal=None):
                tx = str(key).zfill(36)
                payload = json.dumps([dict(accountId=account, amountArc=amount)
                                      for account, amount in legs], separators=(',', ':'))
                populated.execute("""INSERT INTO economic_transactions
                    (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,
                     config_version,source_id,occurred_at,reversal_of,lines_json)
                    VALUES(?,?,?,?,?,'system','fixture','cc-test-v1','post-rebuild',3,?,?)""",
                                  (tx, tx, tx, hashlib.sha256(payload.encode()).hexdigest(),
                                   purpose, reversal, payload))
                self.assertEqual(populated.execute(
                    'SELECT account_id,amount_cc FROM economic_entries WHERE transaction_id=? ORDER BY line_no',
                    (tx,)).fetchall(), legs)
                self.assertEqual(populated.execute(
                    'SELECT lines_json FROM economic_transactions WHERE id=?', (tx,)).fetchone(), (payload,))
                return tx
            tx = post(8, 'CAPITAL_PURCHASE', [('reserve', -1), ('club:IT-1', 1)])
            post(9, 'REVERSAL', [('reserve', 1), ('club:IT-1', -1)], tx)
            self.assertEqual(balances(), original)
            self.assertEqual(populated.execute('SELECT SUM(balance_cc) FROM economic_balances').fetchone(), (0,))
            PROBE['checked'](populated)
            populated.rollback()
            self.assertEqual(PROBE['rows'](populated), before_populated)
            # Log deterministic chunks so the next checkpoint can pin the
            # exact certified bytes rather than re-authoring generated SQL.
            print('COACH_GRAPH_DDL_META ' + json.dumps(
                {'sha256': digest, 'bytes': len(ddl.encode('utf-8')), 'statements': len(statements),
                 'chunks': (len(ddl) + 999) // 1000, 'production_migration_certified': False},
                sort_keys=True))
            for offset in range(0, len(ddl), 1000):
                print('COACH_GRAPH_DDL_CHUNK ' + json.dumps(
                    {'index': offset // 1000, 'text': ddl[offset:offset+1000]}, sort_keys=True))
        finally:
            populated.close()
            empty.close()

    def test_deferred_exact_receipt_constraint_disposable_probe(self):
        # Explore a relational commit-time proof, not an active migration.
        # The normal 0051 route and 0053 domain guards stay intact except for
        # the three route alternatives in this disposable database.
        db = prepare()
        try:
            apply_probe(db, candidate(db, narrow=True))
            gen = db.execute('SELECT generation FROM world_state WHERE id=1').fetchone()[0]
            invitation = '00000000-0000-4000-8000-000000000855'
            contract = '00000000-0000-4000-8000-000000000856'
            receipt = f'coach-payday:{gen}:1:28:{contract}'
            seal = receipt + ':seal'
            db.execute("""INSERT INTO player_accounts
                (id,email_normalized,password_verifier,credential_version,email_verified_at,status,created_at,updated_at)
                VALUES('coach-president','coach-president@example.invalid','synthetic',1,1,'active',1,1)""")
            db.execute("INSERT INTO club_license_state VALUES('IT-1','coach-president',1,1,'admin')")
            db.execute("""INSERT INTO club_coach_invitations
                (id,club_key,inviter_id,candidate_id,license_version,generation,kind,
                 initial_seasons,annual_salary_base,auto_renew,created_at,expires_at)
                VALUES(?,'IT-1','coach-president','fixture',1,?,'appointment',1,2,0,100,604900)""",
                       (invitation, gen))
            db.execute("UPDATE club_coach_invitations SET status='accepted',resolved_at=101 WHERE id=?", (invitation,))
            db.execute("""INSERT INTO club_coach_contracts
                (id,club_key,coach_id,invitation_id,generation,signed_at,start_season,start_day,
                 first_payday_tick,initial_seasons,end_season,annual_salary_base,auto_renew)
                VALUES(?,'IT-1','fixture',?,?,101,1,1,28,1,1,2,0)""", (contract, invitation, gen))
            db.execute("INSERT INTO account_game_activity VALUES('fixture',101)")
            db.commit()
            # Preserve per-table trigger ordering when replacing the route
            # definition. Existing stock, hold and envelope checks are unchanged.
            triggers = db.execute("""SELECT name,sql FROM sqlite_schema
                WHERE type='trigger' AND tbl_name='economic_transactions' ORDER BY rowid""").fetchall()
            marker = "(NEW.purpose='PAYROLL_HUMAN' AND da.kind='CLUB_TREASURY' AND ca.kind='USER_WALLET') OR"
            for name, _ in reversed(triggers):
                db.execute('DROP TRIGGER ' + quote(name))
            for name, sql in triggers:
                if name == 'economic_transaction_guard':
                    self.assertEqual(sql.count(marker), 1)
                    sql = sql.replace(marker, marker +
                        "\n (NEW.purpose IN ('COACH_PAYROLL','COACH_DISMISSAL') AND da.kind='CLUB_TREASURY' AND ca.kind='USER_WALLET') OR"
                        "\n (NEW.purpose='COACH_RESIGNATION' AND da.kind='USER_WALLET' AND ca.kind='CLUB_TREASURY') OR")
                db.execute(sql)
            # Prototype a deferred composite FK; an obligation can neither
            # commit without its own matching receipt nor use another receipt's
            # journal. The bridge is immutable and is written by the journal.
            db.executescript("""
                CREATE UNIQUE INDEX probe_coach_receipt_pair
                    ON club_coach_settlements(id,transaction_id);
                CREATE TABLE probe_coach_receipt_obligations (
                    transaction_id TEXT PRIMARY KEY NOT NULL REFERENCES economic_transactions(id),
                    receipt_id TEXT NOT NULL UNIQUE,
                    FOREIGN KEY(receipt_id,transaction_id)
                        REFERENCES club_coach_settlements(id,transaction_id)
                        DEFERRABLE INITIALLY DEFERRED
                );
                CREATE TRIGGER probe_coach_obligation
                AFTER INSERT ON economic_transactions
                WHEN NEW.purpose IN ('COACH_PAYROLL','COACH_DISMISSAL','COACH_RESIGNATION')
                BEGIN
                    INSERT INTO probe_coach_receipt_obligations VALUES(NEW.id,NEW.source_id);
                END;
                CREATE TRIGGER probe_coach_obligation_no_update
                BEFORE UPDATE ON probe_coach_receipt_obligations
                BEGIN SELECT RAISE(ABORT,'immutable coach obligation'); END;
                CREATE TRIGGER probe_coach_obligation_no_delete
                BEFORE DELETE ON probe_coach_receipt_obligations
                BEGIN SELECT RAISE(ABORT,'immutable coach obligation'); END;
                CREATE TRIGGER probe_coach_payday_source
                BEFORE INSERT ON economic_transactions
                WHEN NEW.purpose='COACH_PAYROLL'
                BEGIN
                  SELECT CASE WHEN NEW.hold_id IS NOT NULL OR NEW.actor_kind<>'system'
                    OR NEW.business_key<>NEW.source_id||':post'
                    OR NEW.request_key<>NEW.business_key
                    OR NOT EXISTS(
                      SELECT 1 FROM club_coach_events e
                      JOIN club_coach_contracts c ON c.id=e.contract_id
                      JOIN world_state w ON w.id=1 AND w.generation=e.generation
                      WHERE e.id=NEW.source_id||':seal' AND e.kind='payday_sealed'
                      AND e.generation=NEW.generation AND e.season=NEW.season AND e.day=NEW.day
                      AND c.generation=e.generation AND c.club_key=e.club_key AND c.closed_at IS NULL
                      AND w.phase='active' AND w.season_number=e.season AND w.day=e.day
                      AND NEW.source_id='coach-payday:'||e.generation||':'||e.season||':'||e.day||':'||c.id
                      AND e.occurred_at<=NEW.occurred_at
                      AND json_type(e.payload_json,'$.amountBase')='integer'
                      AND json_extract(e.payload_json,'$.amountBase')>0
                      AND EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j
                        WHERE json_extract(j.value,'$.accountId')='club:'||c.club_key
                        AND json_extract(j.value,'$.amountArc')=-json_extract(e.payload_json,'$.amountBase'))
                      AND EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j
                        WHERE json_extract(j.value,'$.accountId')='user:'||c.coach_id
                        AND json_extract(j.value,'$.amountArc')=json_extract(e.payload_json,'$.amountBase'))
                    ) THEN RAISE(ABORT,'coach journal source mismatch') END;
                END;
                -- This rehearsal only wires payday. Do not accidentally
                -- admit the other two routes before their domain source tests.
                CREATE TRIGGER probe_coach_termination_closed
                BEFORE INSERT ON economic_transactions
                WHEN NEW.purpose IN ('COACH_DISMISSAL','COACH_RESIGNATION')
                BEGIN SELECT RAISE(ABORT,'termination probe not enabled'); END;
                CREATE TRIGGER probe_coach_receipt_verified
                AFTER INSERT ON club_coach_settlements
                WHEN NEW.amount_base>0
                BEGIN
                  SELECT CASE WHEN NEW.kind<>'payday' OR NOT EXISTS(
                    SELECT 1 FROM club_coach_verified_paydays v
                    WHERE v.id=NEW.id AND v.transaction_id=NEW.transaction_id)
                    THEN RAISE(ABORT,'unverified coach receipt') END;
                END;
            """)
            db.commit()
            tx = '8'.zfill(36)
            def source_event():
                db.execute("""INSERT INTO club_coach_events
                    (id,business_key,request_hash,club_key,contract_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
                    VALUES(?,?,?,'IT-1',?,'system:coach-payroll','payday_sealed',?,1,28,102,?)""",
                           (seal, seal, 'a'*64, contract, gen,
                            '{"contractVersion":1,"lastAccessAt":101,"inactive":0,"amountBase":1}'))
            def journal(amount=1, key=receipt, direction=1):
                payload = json.dumps([dict(accountId='club:IT-1',amountArc=-amount*direction),
                                      dict(accountId='user:fixture',amountArc=amount*direction)],
                                     separators=(',', ':'))
                db.execute("""INSERT INTO economic_transactions
                    (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,
                     config_version,source_id,generation,season,day,occurred_at,lines_json)
                    VALUES(?,?,?,?,'COACH_PAYROLL','system','coach-payroll-fixture','cc-test-v1',?,?,1,28,103,?)""",
                           (tx, key+':post', key+':post', hashlib.sha256(payload.encode()).hexdigest(), key, gen, payload))
            def write_receipt(key=receipt):
                db.execute("""INSERT INTO club_coach_settlements
                    (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,activity_cutoff_at,inactive,transaction_id,occurred_at)
                    VALUES(?,?,?,'payday',?,1,28,'fixture',1,102,0,?,103)""",
                           (key, contract, seal, gen, tx))
            before = PROBE['rows'](db)
            with self.assertRaisesRegex(sqlite3.IntegrityError, 'coach journal source mismatch'):
                journal()
            db.rollback()
            self.assertEqual(PROBE['rows'](db), before)
            db.execute('BEGIN IMMEDIATE')
            source_event()
            for amount, key in ((2, receipt), (1, receipt+'wrong')):
                with self.assertRaisesRegex(sqlite3.IntegrityError, 'coach journal source mismatch'):
                    journal(amount, key)
            with self.assertRaises(sqlite3.IntegrityError):
                journal(direction=-1)
            journal()
            # No receipt at transaction end: actual deferred FK commit fails.
            with self.assertRaises(sqlite3.IntegrityError):
                db.commit()
            db.rollback()
            self.assertEqual(PROBE['rows'](db), before)
            # A different receipt ID must not satisfy the exact composite FK.
            db.execute('BEGIN IMMEDIATE')
            source_event()
            journal()
            with self.assertRaisesRegex(sqlite3.IntegrityError, 'unverified coach receipt'):
                write_receipt(receipt+'wrong')
            write_receipt()
            db.commit()
            PROBE['checked'](db)
            self.assertEqual(db.execute("SELECT id,transaction_id FROM club_coach_verified_paydays").fetchall(),
                             [(receipt, tx)])
            self.assertEqual(db.execute("SELECT transaction_id,receipt_id FROM probe_coach_receipt_obligations").fetchall(),
                             [(tx, receipt)])
            self.assertEqual(db.execute('SELECT SUM(balance_cc) FROM economic_balances').fetchone(), (0,))
            for statement in (
                "DELETE FROM probe_coach_receipt_obligations",
                "UPDATE probe_coach_receipt_obligations SET receipt_id='fake'",
            ):
                PROBE['reject'](db, statement)

            # Exercise each exit on an independent copy of the exact committed
            # payday fixture. These are exploratory SQLite-only route guards;
            # replacement and pre-payday exit are deliberately still blocked.
            for kind, event_kind, actor, purpose, direction, recipient in (
                ('dismissal','dismissed','coach-president','COACH_DISMISSAL',1,'fixture'),
                ('resignation','resigned','fixture','COACH_RESIGNATION',-1,'club:IT-1'),
            ):
                with self.subTest(kind=kind):
                    exit_db = sqlite3.connect(':memory:')
                    try:
                        db.backup(exit_db)
                        exit_db.execute('PRAGMA foreign_keys=ON')
                        exit_db.executescript("""
                            DROP TRIGGER probe_coach_termination_closed;
                            DROP TRIGGER probe_coach_receipt_verified;
                            CREATE TRIGGER probe_coach_termination_source
                            BEFORE INSERT ON economic_transactions
                            WHEN NEW.purpose IN ('COACH_DISMISSAL','COACH_RESIGNATION')
                            BEGIN
                              SELECT CASE WHEN NEW.actor_kind<>'user' OR NEW.hold_id IS NOT NULL
                              OR NEW.business_key<>NEW.source_id||':post'
                              OR NEW.request_key<>NEW.business_key
                              OR NOT EXISTS(
                                SELECT 1 FROM club_coach_events e
                                JOIN club_coach_contracts c ON c.id=e.contract_id
                                JOIN world_state w ON w.id=1 AND w.generation=c.generation
                                JOIN club_license_state l ON l.club_key=c.club_key
                                JOIN player_accounts a ON a.id=e.actor_id
                                WHERE NEW.source_id='coach-termination:'||c.id
                                AND c.closed_at IS NULL AND e.club_key=c.club_key
                                AND e.generation=c.generation AND e.generation=NEW.generation
                                AND e.season=NEW.season AND e.day=NEW.day
                                AND w.phase='active' AND w.season_number=e.season AND w.day=e.day
                                AND e.occurred_at=NEW.occurred_at AND e.actor_id=NEW.actor_id
                                AND a.status='active' AND a.email_verified_at IS NOT NULL
                                AND json_extract(e.payload_json,'$.contractVersion')=c.version
                                AND json_type(e.payload_json,'$.amountBase')='integer'
                                AND json_extract(e.payload_json,'$.amountBase')>0
                                AND ((NEW.purpose='COACH_DISMISSAL' AND e.kind='dismissed' AND e.actor_id=l.account_id)
                                  OR (NEW.purpose='COACH_RESIGNATION' AND e.kind='resigned' AND e.actor_id=c.coach_id))
                                AND EXISTS(SELECT 1 FROM club_coach_verified_paydays p
                                  WHERE p.contract_id=c.id AND p.generation=c.generation
                                  AND p.season=e.season AND p.day=e.day)
                                AND EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j
                                  WHERE json_extract(j.value,'$.accountId')=
                                    CASE WHEN NEW.purpose='COACH_RESIGNATION' THEN 'user:'||c.coach_id ELSE 'club:'||c.club_key END
                                  AND json_extract(j.value,'$.amountArc')=-json_extract(e.payload_json,'$.amountBase'))
                                AND EXISTS(SELECT 1 FROM json_each(NEW.lines_json) j
                                  WHERE json_extract(j.value,'$.accountId')=
                                    CASE WHEN NEW.purpose='COACH_RESIGNATION' THEN 'club:'||c.club_key ELSE 'user:'||c.coach_id END
                                  AND json_extract(j.value,'$.amountArc')=json_extract(e.payload_json,'$.amountBase'))
                              ) THEN RAISE(ABORT,'coach termination source mismatch') END;
                            END;
                            CREATE TRIGGER probe_coach_receipt_verified
                            AFTER INSERT ON club_coach_settlements
                            WHEN NEW.amount_base>0
                            BEGIN
                              SELECT CASE WHEN NOT (
                                (NEW.kind='payday' AND EXISTS(SELECT 1 FROM club_coach_verified_paydays v WHERE v.id=NEW.id AND v.transaction_id=NEW.transaction_id))
                                OR (NEW.kind IN ('dismissal','resignation') AND EXISTS(SELECT 1 FROM club_coach_verified_terminations v WHERE v.id=NEW.id AND v.transaction_id=NEW.transaction_id))
                              ) THEN RAISE(ABORT,'unverified coach receipt') END;
                            END;
                        """)
                        source = 'coach-termination:'+contract
                        exit_tx = '9'.zfill(36)
                        event_id = 'probe-exit:'+kind
                        def exit_event(by=actor, amount=1):
                            exit_db.execute("""INSERT INTO club_coach_events
                                (id,business_key,request_hash,club_key,contract_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
                                VALUES(?,?,?,'IT-1',?,?,?,?,1,28,104,?)""",
                                (event_id,event_id,'b'*64,contract,by,event_kind,gen,
                                 json.dumps(dict(contractVersion=1,amountBase=amount,nextUnsettledTick=56))))
                        def exit_post(amount=1, by=actor):
                            payload = json.dumps([dict(accountId='club:IT-1',amountArc=-amount*direction),
                                                   dict(accountId='user:fixture',amountArc=amount*direction)],
                                                  separators=(',', ':'))
                            exit_db.execute("""INSERT INTO economic_transactions
                                (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,
                                 config_version,source_id,generation,season,day,occurred_at,lines_json)
                                VALUES(?,?,?,?,?,'user',?,'cc-test-v1',?,?,1,28,104,?)""",
                                (exit_tx,source+':post',source+':post',hashlib.sha256(payload.encode()).hexdigest(),
                                 purpose,by,source,gen,payload))
                        def exit_receipt(amount=1):
                            exit_db.execute("""INSERT INTO club_coach_settlements
                                (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,transaction_id,occurred_at)
                                VALUES(?,?,?,?,?,1,28,?,?,?,104)""",
                                (source,contract,event_id,kind,gen,recipient,amount,exit_tx))
                        baseline = PROBE['rows'](exit_db)
                        exit_db.execute('BEGIN IMMEDIATE')
                        exit_event(by='fixture' if kind=='dismissal' else 'coach-president')
                        with self.assertRaisesRegex(sqlite3.IntegrityError, 'coach termination source mismatch'):
                            exit_post(by='fixture' if kind=='dismissal' else 'coach-president')
                        exit_db.rollback()
                        self.assertEqual(PROBE['rows'](exit_db), baseline)
                        exit_db.execute('BEGIN IMMEDIATE')
                        exit_event(amount=2)
                        exit_post(amount=2)
                        # Matching journal direction alone does not authorize an
                        # overpayment: the original 0053 receipt guard checks
                        # the exact remaining salary or resignation penalty.
                        with self.assertRaises(sqlite3.IntegrityError):
                            exit_receipt(amount=2)
                        with self.assertRaises(sqlite3.IntegrityError):
                            exit_db.commit()
                        exit_db.rollback()
                        self.assertEqual(PROBE['rows'](exit_db), baseline)
                        exit_db.execute('BEGIN IMMEDIATE')
                        exit_event()
                        exit_post()
                        exit_receipt()
                        exit_db.execute("UPDATE club_coach_contracts SET version=2,closed_at=104,close_reason=? WHERE id=?",
                                        (event_kind,contract))
                        exit_db.commit()
                        PROBE['checked'](exit_db)
                        self.assertEqual(exit_db.execute("SELECT id,transaction_id FROM club_coach_verified_terminations").fetchall(),
                                         [(source,exit_tx)])
                        self.assertEqual(exit_db.execute("SELECT closed_at,close_reason FROM club_coach_contracts WHERE id=?", (contract,)).fetchone(),
                                         (104,event_kind))
                        self.assertEqual(exit_db.execute('SELECT SUM(balance_cc) FROM economic_balances').fetchone(), (0,))
                    finally:
                        exit_db.close()
        finally:
            db.close()

    def test_injected_failure_rolls_back_graph_and_history(self):
        db = prepare()
        try:
            before = (PROBE['schema'](db), PROBE['rows'](db))
            with self.assertRaisesRegex(RuntimeError, 'injected graph rollback'):
                apply_probe(db, candidate(db, narrow=True), fail_after_drop=True)
            self.assertEqual((PROBE['schema'](db), PROBE['rows'](db)), before)
            PROBE['checked'](db)
        finally:
            db.close()


if __name__ == '__main__':
    unittest.main()
