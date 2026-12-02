-- #855 owner correction: no in-term Coach salary amendment, including
-- bilateral agreement. Preserve historical rows and previous migration hashes.
CREATE TRIGGER club_coach_fixed_salary_guard BEFORE UPDATE OF annual_salary_base ON club_coach_contracts
WHEN NEW.annual_salary_base IS NOT OLD.annual_salary_base
BEGIN SELECT RAISE(ABORT,'coach salary immutable'); END;
CREATE TRIGGER club_coach_no_amendment_invitation BEFORE INSERT ON club_coach_invitations
WHEN NEW.kind='amendment'
BEGIN SELECT RAISE(ABORT,'coach salary immutable'); END;
CREATE TRIGGER club_coach_no_amendment_acceptance BEFORE UPDATE OF status ON club_coach_invitations
WHEN OLD.kind='amendment' AND NEW.status='accepted' AND OLD.status<>'accepted'
BEGIN SELECT RAISE(ABORT,'coach salary immutable'); END;
CREATE TRIGGER club_coach_no_amendment_event BEFORE INSERT ON club_coach_events
WHEN NEW.kind='amended'
BEGIN SELECT RAISE(ABORT,'coach salary immutable'); END;
