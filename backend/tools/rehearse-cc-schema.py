"""#891: offline schema rename reconnaissance, not an apply or deploy tool.

Only opens a new in-memory SQLite database, replays the checked-in migrations
through the reviewed baseline, and tries each metadata-only rename in a
SAVEPOINT. A failure is an actionable dependency blocker, never a PASS.
No guards are removed, no external database is accepted, and no data from the
real world is read. Run from any directory: python backend/tools/rehearse-cc-schema.py
"""
import json
import sqlite3
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"
BASELINE = 50
COLUMNS = {
    "player_market_values": ("market_value_arc",),
    "economic_policy_versions": ("genesis_reserve_arc", "issuance_limit_arc"),
    "economic_entries": ("amount_arc",),
    "economic_holds": ("amount_arc",),
    "economic_hold_releases": ("amount_arc",),
    "player_signed_contracts": ("annual_salary_arc", "minimum_arc", "reference_arc", "maximum_arc", "ai_demand_arc"),
    "payroll_claims": ("annual_salary_arc", "due_arc"),
    "payroll_allocations": ("planned_arc",),
}
ALIASES = {
    "economic_open_holds": ("remaining_arc",),
    "economic_balances": ("balance_arc",),
    "economic_available_balances": ("reserved_arc", "available_arc"),
    "payroll_allocation_paid": ("paid_arc",),
    "payroll_claim_outstanding": ("outstanding_arc",),
    "economic_genesis_status": ("annual_rewards_arc", "free_reserve_arc"),
    "player_contract_promotion_boundaries": ("annual_salary_arc",),
    "player_contract_promotion_salary": ("annual_salary_arc",),
}


def quote(identifier):
    return '"' + identifier.replace('"', '""') + '"'


def columns(db, name):
    return tuple(row[1] for row in db.execute("PRAGMA table_info(" + quote(name) + ")"))


def schema(db):
    return db.execute("SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name").fetchall()


def objects(db):
    return db.execute("SELECT type,name FROM sqlite_schema WHERE type IN ('table','view') ORDER BY type,name").fetchall()


def rows(db):
    # This database is a small synthetic fixture; no real records are loaded.
    return {name: sorted(db.execute("SELECT * FROM " + quote(name)).fetchall(), key=repr)
            for _, name in objects(db)}


def checked(db):
    if db.execute("PRAGMA foreign_key_check").fetchall():
        raise AssertionError("foreign key violations")
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise AssertionError("integrity check failed")


def seed_player(db):
    generation = db.execute("SELECT generation FROM world_state WHERE id=1").fetchone()[0]
    db.execute("INSERT INTO player_accounts(id,email_normalized,password_verifier,credential_version,email_verified_at,status,created_at,updated_at) VALUES('fixture','fixture@example.invalid','synthetic',1,1,'active',1,1)")
    draft = "00000000-0000-4000-8000-000000000042"
    db.execute("INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at) VALUES(?, ?,0,'fixture','{}','[{}]',1,'fixture','committed',1,2,1)", (draft, generation))
    payload = json.dumps({"id": 193, "age": 18, "initial_age": 18, "retirement_age": 39, "first_name": "Synthetic", "last_name": "Player", "career_status": "active", "nationality": "ITA", "attributes": {"speed": 50}})
    db.execute("INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(193,?, ?,0,?,1)", (draft, generation, payload))
    db.execute("UPDATE player_market_values SET config_version='fixture',market_value_arc=123 WHERE player_id=193")
    db.commit()


def attempt(db, name, old, baseline_schema, baseline_rows):
    new = old.removesuffix("_arc") + "_cc"
    db.execute("SAVEPOINT cc_probe")
    error = None
    try:
        db.execute("ALTER TABLE " + quote(name) + " RENAME COLUMN " + quote(old) + " TO " + quote(new))
        if old in columns(db, name) or new not in columns(db, name):
            raise AssertionError("column rename not reflected in schema")
        if rows(db) != baseline_rows:
            raise AssertionError("table or view values changed")
        checked(db)
    except (sqlite3.Error, AssertionError) as exc:
        error = str(exc)
    finally:
        db.execute("ROLLBACK TO cc_probe")
        db.execute("RELEASE cc_probe")
    if schema(db) != baseline_schema or rows(db) != baseline_rows:
        raise AssertionError("rollback changed schema or fixture rows")
    return {"table": name, "from": old, "to": new, "result": "BLOCKED" if error else "ISOLATED_PROBE_PASS", "error": error}


# Coordinated DDL candidate for disposable databases only. Keep quoted JSON
# paths, version tags, enum values, comments, and evidence literals untouched.
import re
import hashlib

IDENTIFIERS = {name: name.removesuffix("_arc") + "_cc"
               for group in (COLUMNS, ALIASES) for names in group.values()
               for name in names}
SQL_TOKENS = re.compile(r"--[^\n]*|/\*[\s\S]*?\*/|'(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|`(?:``|[^`])*`|\[[^\]]*\]|[A-Za-z_][A-Za-z0-9_]*|[\s\S]")


def identifier(token):
    if token.startswith('"') and token.endswith('"'):
        return token[1:-1].replace('""', '"')
    if token.startswith('[') and token.endswith(']'):
        return token[1:-1]
    if token.startswith('`') and token.endswith('`'):
        return token[1:-1].replace('``', '`')
    if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", token):
        return token
    return None


def renamed_sql(sql):
    def replace(match):
        token = match.group()
        name = identifier(token)
        replacement = IDENTIFIERS.get(name)
        if replacement is None:
            return token
        if token[0] in ('"', '[', '`'):
            return token[0] + replacement + token[-1]
        return replacement
    return SQL_TOKENS.sub(replace, sql)


def prepare_baseline():
    db = sqlite3.connect(":memory:")
    try:
        db.execute("PRAGMA foreign_keys=ON")
        paths = sorted(p for p in MIGRATIONS.glob("*.sql") if int(p.name[:4]) <= BASELINE)
        if [int(p.name[:4]) for p in paths] != list(range(1, BASELINE + 1)):
            raise RuntimeError("migration inventory changed; review and update baseline before probing")
        for path in paths:
            db.executescript(path.read_text(encoding="utf-8"))
        seed_player(db)
        checked(db)
        return db
    except BaseException:
        db.close()
        raise


def seed_signed_and_ledger(db):
    # Synthetic historical data written through the original schema guards.
    # This is not the deployed Genesis policy or an authorization to fund it.
    generation = db.execute("SELECT generation FROM world_state WHERE id=1").fetchone()[0]
    db.executemany("INSERT INTO economic_accounts VALUES(?,?,?,1)", [
        ("issuance", "ISSUANCE_CONTROL", "platform"),
        ("reserve", "PLATFORM_RESERVE", "platform"),
        ("club:IT-1", "CLUB_TREASURY", "IT-1"),
    ])
    db.execute("INSERT INTO economic_policy_versions VALUES('cc-test-v1',1,'fixture',100,200,?, '{}')",
               (json.dumps({"IT-1": 20}),))
    db.execute("INSERT INTO economic_control VALUES(1,'cc-test-v1',1)")
    for index, purpose, source, lines in [
        (1, "GENESIS_RESERVE", "fixture", [("issuance", -100), ("reserve", 100)]),
        (2, "CLUB_OPENING", "IT-1", [("reserve", -20), ("club:IT-1", 20)]),
    ]:
        key = str(index)
        payload = json.dumps([dict(accountId=account, amountArc=amount) for account, amount in lines],
                             separators=(",", ":"))
        # This is a synthetic digest fixture, not a reconstruction of the runtime request hash.
        digest = hashlib.sha256(payload.encode()).hexdigest()
        db.execute("""INSERT INTO economic_transactions
            (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,config_version,source_id,occurred_at,lines_json)
            VALUES(?,?,?,?,?,'system','fixture','cc-test-v1',?,1,?)""",
                   (key.zfill(36), key, key, digest, purpose, source, payload))
    db.execute("""INSERT INTO economic_holds
        (id,account_id,purpose,source_id,config_version,amount_arc,actor_id,created_at)
        VALUES('hold','club:IT-1','COMMITMENT','fixture','cc-test-v1',5,'fixture',1)""")
    db.execute("""INSERT INTO economic_hold_releases
        (id,hold_id,amount_arc,actor_id,created_at)
        VALUES('release','hold',2,'fixture',1)""")
    db.execute("""INSERT INTO player_signed_contracts
        (player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,
         scheduled_end_tick,annual_salary_arc,minimum_arc,reference_arc,maximum_arc,
         policy_version,ai_demand_arc,signing_key)
        VALUES(193,?,'IT-1',1000,0,2,112,125,40,100,200,'contract-draft-v1',125,'fixture-sign')""",
               (generation,))
    db.commit()
    checked(db)


def seed_payroll(db):
    # Synthetic completed Day 28 payment; original schema guards stay enabled.
    generation = db.execute("SELECT generation FROM world_state WHERE id=1").fetchone()[0]
    contract_id = db.execute("SELECT id FROM player_signed_contracts WHERE player_id=193").fetchone()[0]
    db.execute("UPDATE world_state SET season_number=1,day=28,phase='active',revision=1 WHERE id=1")
    db.execute("INSERT INTO payroll_runs VALUES('cc-payroll',?,1,28,'IT-1',1,'cc-test-v1',?)", (generation, 'a'*64))
    db.execute("INSERT INTO payroll_claims VALUES('cc-claim','cc-payroll',?,NULL,'reserve',0,28,125,62)", (contract_id,))
    db.execute("INSERT INTO payroll_allocations VALUES('cc-allocation','cc-payroll','cc-claim',10)")
    db.execute("INSERT INTO payroll_run_milestones VALUES('cc-payroll','sealed',?)", ('b'*64,))
    txid = '3'.zfill(36)
    lines = json.dumps([{"accountId":"club:IT-1","amountArc":-10},{"accountId":"reserve","amountArc":10}], separators=(",",":"))
    db.execute("""INSERT INTO economic_transactions
        (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,config_version,source_id,generation,season,day,occurred_at,lines_json)
        VALUES(?,'payroll-fixture','payroll-fixture',?,'PAYROLL_AI','system','payroll-settlement-v1','cc-test-v1','cc-allocation',?,1,28,1,?)""",
        (txid, hashlib.sha256(lines.encode()).hexdigest(), generation, lines))
    db.execute("INSERT INTO payroll_payment_receipts VALUES(?,'cc-allocation')", (txid,))
    db.execute("INSERT INTO payroll_run_milestones VALUES('cc-payroll','completed',?)", ('c'*64,))
    db.commit()
    checked(db)


def identifiers(sql):
    return {name.lower() for token in SQL_TOKENS.finditer(sql)
            if (name := identifier(token.group())) is not None}


def selected_definitions(db, narrow):
    definitions = db.execute("""SELECT type,name,tbl_name,sql FROM sqlite_schema
        WHERE type IN ('view','trigger') AND sql IS NOT NULL ORDER BY rowid""").fetchall()
    if not narrow:
        return definitions
    # Include views referencing renamed tables, even if they expose columns via
    # SELECT *. Include transitive view consumers and triggers that reference
    # removed views. Preserve relative order of ALL sibling triggers on every
    # affected table. This is intentionally conservative rather than guessing
    # whether an apparently unrelated column reference is safe.
    tokens = {name: identifiers(sql) for _, name, _, sql in definitions}
    affected = set(COLUMNS)
    views = set()
    while True:
        additions = {name for kind, name, _, sql in definitions if kind == "view"
                     and (renamed_sql(sql) != sql or tokens[name] & affected)}
        if additions <= views:
            break
        views |= additions
        affected |= additions
    trigger_tables = {table for kind, name, table, sql in definitions if kind == "trigger"
                      and (renamed_sql(sql) != sql or tokens[name] & affected)}
    return [row for row in definitions if (row[0] == "view" and row[1] in views)
            or (row[0] == "trigger" and row[2] in trigger_tables)]


def candidate_statements(db, narrow=False):
    # Recreate all views/triggers in the rehearsal to avoid dangling implicit
    # view columns while SQLite validates each ALTER. This deliberately broad
    # candidate is not yet a production migration: minimize its dependency
    # perimeter before promotion. Original creation order is preserved within
    # each object type (including relative trigger order).
    definitions = [(kind, name, sql) for kind, name, _, sql in selected_definitions(db, narrow)]
    statements = ["DROP TRIGGER " + quote(name) for kind, name, _ in reversed(definitions)
                  if kind == "trigger"]
    statements += ["DROP VIEW " + quote(name) for kind, name, _ in reversed(definitions)
                   if kind == "view"]
    statements += ["ALTER TABLE " + quote(table) + " RENAME COLUMN " + quote(old) +
                   " TO " + quote(IDENTIFIERS[old])
                   for table, names in COLUMNS.items() for old in names]
    statements += [renamed_sql(sql) for kind, _, sql in definitions if kind == "view"]
    statements += [renamed_sql(sql) for kind, _, sql in definitions if kind == "trigger"]
    return statements


def reject(db, statement):
    db.execute("SAVEPOINT negative")
    try:
        try:
            db.execute(statement)
        except sqlite3.IntegrityError:
            return
        raise AssertionError("guard unexpectedly accepted: " + statement)
    finally:
        db.execute("ROLLBACK TO negative")
        db.execute("RELEASE negative")


def coordinated(db, narrow=False, with_payroll=False, emit_sql=False):
    seed_signed_and_ledger(db)
    if with_payroll:
        seed_payroll(db)
    before_schema, before_rows = schema(db), rows(db)
    before_columns = {name: columns(db, name) for _, name in objects(db)}
    before_definitions = {(kind, name): sql for kind, name, _, sql in before_schema
                          if kind in ("trigger", "view")}
    expected = {(kind, name): renamed_sql(sql) for (kind, name), sql in before_definitions.items()}
    statements = candidate_statements(db, narrow)
    all_definitions = selected_definitions(db, False)
    selected = selected_definitions(db, narrow)
    if narrow and len(selected) >= len(all_definitions):
        raise AssertionError("candidate did not narrow the view/trigger perimeter")
    db.execute("SAVEPOINT coordinated_cc")
    try:
        # No DML while guards are temporarily absent; every statement is DDL.
        # execute(), not executescript(), preserves the SAVEPOINT.
        for statement in statements:
            db.execute(statement)
        checked(db)
        if rows(db) != before_rows:
            raise AssertionError("coordinated rename changed table or view values")
        after_columns = {name: columns(db, name) for _, name in objects(db)}
        expected_columns = {name: tuple(IDENTIFIERS.get(col, col) for col in cols)
                            for name, cols in before_columns.items()}
        if after_columns != expected_columns:
            raise AssertionError("unexpected column layout after coordinated rename")
        after_definitions = {(kind, name): sql for kind, name, _, sql in schema(db)
                             if kind in ("trigger", "view")}
        if after_definitions != expected:
            raise AssertionError("view or trigger definitions differ from reviewed token rename")
        if db.execute("SELECT SUM(balance_cc) FROM economic_balances").fetchone()[0] != 0:
            raise AssertionError("ledger imbalance")
        if db.execute("SELECT remaining_cc FROM economic_open_holds WHERE id='hold'").fetchone() != (3,):
            raise AssertionError("hold amount changed")
        if db.execute("SELECT annual_salary_cc FROM player_signed_contracts WHERE player_id=193").fetchone() != (125,):
            raise AssertionError("signed wage changed")
        if with_payroll and db.execute("SELECT annual_salary_cc,due_cc,outstanding_cc FROM payroll_claim_outstanding WHERE id='cc-claim'").fetchone() != (125,62,52):
            raise AssertionError("payroll history changed")
        if with_payroll and db.execute("SELECT planned_cc,paid_cc FROM payroll_allocation_paid WHERE id='cc-allocation'").fetchone() != (10,10):
            raise AssertionError("payroll receipt changed")
        negative_statements = (
            "UPDATE economic_entries SET amount_cc=amount_cc+1",
            "DELETE FROM economic_transactions",
            "UPDATE economic_holds SET amount_cc=amount_cc+1",
            "UPDATE economic_hold_releases SET amount_cc=amount_cc+1",
            "UPDATE economic_policy_versions SET genesis_reserve_cc=genesis_reserve_cc+1",
            "UPDATE player_signed_contracts SET annual_salary_cc=150",
            "DELETE FROM player_signed_contracts",
            "INSERT INTO economic_hold_releases(id,hold_id,amount_cc,actor_id,created_at) VALUES('overdraw','hold',4,'fixture',1)",
        )
        if with_payroll:
            negative_statements += (
                "UPDATE payroll_claims SET due_cc=due_cc+1",
                "UPDATE payroll_allocations SET planned_cc=planned_cc+1",
                "DELETE FROM payroll_payment_receipts",
                "UPDATE payroll_run_milestones SET digest='changed'",
            )
        for statement in negative_statements:
            reject(db, statement)
        if rows(db) != before_rows:
            raise AssertionError("negative checks altered evidence")
        # A new valid release after all guards have been recreated proves
        # that the formerly problematic dependency works for a real insert.
        db.execute("INSERT INTO economic_hold_releases(id,hold_id,amount_cc,actor_id,created_at) VALUES('second-release','hold',1,'fixture',1)")
        if db.execute("SELECT remaining_cc FROM economic_open_holds WHERE id='hold'").fetchone() != (2,):
            raise AssertionError("post-rename release did not materialize")
        checked(db)
        candidate = "\n\n".join(s.rstrip().rstrip(";") + ";" for s in statements) + "\n"
        result = {"result": "COORDINATED_REHEARSAL_PASS", "renamed_columns": sum(map(len, COLUMNS.values())),
                  "ddl_statements": len(statements), "negative_guards": len(negative_statements),
                  "recreated_objects": len(selected), "baseline_objects": len(all_definitions),
                  "candidate_sha256": hashlib.sha256(candidate.encode()).hexdigest(),
                  "payroll_fixture": with_payroll, "production_migration_certified": False}
        if emit_sql:
            result["candidate_sql"] = candidate
        return result
    finally:
        db.execute("ROLLBACK TO coordinated_cc")
        db.execute("RELEASE coordinated_cc")
        if schema(db) != before_schema or rows(db) != before_rows:
            raise AssertionError("coordinated rollback failed to restore schema and values")


def run_coordinated(narrow=False, with_payroll=False, emit_sql=False):
    db = prepare_baseline()
    try:
        return coordinated(db, narrow, with_payroll, emit_sql)
    finally:
        db.close()


def main():
    db = sqlite3.connect(":memory:")
    try:
        db.execute("PRAGMA foreign_keys=ON")
        paths = sorted(p for p in MIGRATIONS.glob("*.sql") if int(p.name[:4]) <= BASELINE)
        if [int(p.name[:4]) for p in paths] != list(range(1, BASELINE + 1)):
            raise RuntimeError("migration inventory changed; review and update baseline before probing")
        for path in paths:
            db.executescript(path.read_text(encoding="utf-8"))
        seed_player(db)
        checked(db)
        actual = {name: tuple(c for c in columns(db, name) if c.endswith("_arc"))
                  for kind, name in objects(db) if kind == "table"}
        actual = {name: cs for name, cs in actual.items() if cs}
        if {k: set(v) for k, v in actual.items()} != {k: set(v) for k, v in COLUMNS.items()}:
            raise AssertionError("physical column inventory differs: " + repr(actual))
        for name, aliases in ALIASES.items():
            if not set(aliases).issubset(columns(db, name)):
                raise AssertionError("view alias inventory differs: " + name)
        baseline_schema, baseline_rows = schema(db), rows(db)
        result = [attempt(db, name, col, baseline_schema, baseline_rows)
                  for name, cols in COLUMNS.items() for col in cols]
        print(json.dumps({"sqlite": sqlite3.sqlite_version, "baseline": BASELINE,
                          "scope": "independent column probes, synthetic player fixture, no ledger funding",
                          "candidate": result, "remaining_view_aliases": ALIASES,
                          "production_migration_certified": False}, indent=2))
        # Nonzero status if any column is blocked. Even all independent probes
        # passing does not certify the combined migration or historical replay.
        return 2 if any(p["result"] == "BLOCKED" for p in result) else 0
    finally:
        db.close()


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ['--coordinated']:
        print(json.dumps(run_coordinated(), indent=2))
    elif sys.argv[1:] == ['--candidate']:
        print(json.dumps(run_coordinated(narrow=True, with_payroll=True), indent=2))
    elif sys.argv[1:] == ['--emit-candidate']:
        print(run_coordinated(narrow=True, with_payroll=True, emit_sql=True)['candidate_sql'], end='')
    elif not sys.argv[1:]:
        raise SystemExit(main())
    else:
        raise SystemExit('usage: rehearse-cc-schema.py [--coordinated|--candidate|--emit-candidate]')
