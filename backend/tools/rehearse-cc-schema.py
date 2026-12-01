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


def main():
    db = sqlite3.connect(":memory:")
    try:
        db.execute("PRAGMA foreign_keys=ON")
        paths = sorted(MIGRATIONS.glob("*.sql"))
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
    raise SystemExit(main())
