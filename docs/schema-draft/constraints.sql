-- DRAFT v2 (2026-12-04): v1 + status-transition trigger, results views with DB-side classification. Use: `prisma migrate dev --create-only --name constraints`, paste, then migrate.
-- Not yet run against a real database.

-- ── Search ───────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX students_full_name_trgm      ON students USING gin (full_name gin_trgm_ops);
CREATE INDEX students_student_number_trgm ON students USING gin (student_number gin_trgm_ops);
CREATE UNIQUE INDEX students_email_lower_key ON students (lower(email));

-- ── Reference data ───────────────────────────────────────
CREATE UNIQUE INDEX academic_years_one_current ON academic_years (is_current) WHERE is_current;
ALTER TABLE academic_years ADD CONSTRAINT academic_years_dates_chk CHECK (end_date > start_date);

-- ── Students ─────────────────────────────────────────────
ALTER TABLE students
  ADD CONSTRAINT students_number_format_chk CHECK (student_number ~ '^SMS-[0-9]{4}-[0-9]{4,}$'),
  ADD CONSTRAINT students_dob_chk           CHECK (date_of_birth > DATE '1900-01-01'), -- age rules in zod (CURRENT_DATE in CHECK is never re-checked)
  ADD CONSTRAINT students_year_of_study_chk CHECK (year_of_study BETWEEN 1 AND 10),
  ADD CONSTRAINT students_full_name_chk     CHECK (length(btrim(full_name)) > 0);

-- ── Fees ─────────────────────────────────────────────────
ALTER TABLE programme_fees
  ADD CONSTRAINT programme_fees_amount_chk       CHECK (amount >= 0),
  ADD CONSTRAINT programme_fees_installments_chk CHECK (installment_count BETWEEN 1 AND 12);

ALTER TABLE fee_assignments
  ADD CONSTRAINT fee_assignments_amounts_chk  CHECK (base_amount >= 0 AND discount_amount >= 0 AND discount_amount <= base_amount),
  ADD CONSTRAINT fee_assignments_net_chk      CHECK (net_amount = base_amount - discount_amount),
  ADD CONSTRAINT fee_assignments_discount_chk CHECK (discount_amount = 0 OR discount_reason IS NOT NULL);

ALTER TABLE installments
  ADD CONSTRAINT installments_amount_chk   CHECK (amount > 0),
  ADD CONSTRAINT installments_sequence_chk CHECK (sequence >= 1),
  ADD CONSTRAINT installments_cancel_chk   CHECK ((cancelled_at IS NULL) = (cancel_reason IS NULL));
-- sum(installments) = net_amount spans rows → enforced in fee service inside one transaction.

-- ── Payments (append-only ledger) ────────────────────────
ALTER TABLE payments
  ADD CONSTRAINT payments_amount_chk        CHECK (amount > 0),
  ADD CONSTRAINT payments_reversal_link_chk CHECK ((type = 'REVERSAL') = (reverses_payment_id IS NOT NULL)),
  ADD CONSTRAINT payments_reversal_note_chk CHECK (type <> 'REVERSAL' OR note IS NOT NULL),
  ADD CONSTRAINT payments_not_self_chk      CHECK (reverses_payment_id IS DISTINCT FROM id);
-- "reversal amount = original" and "only a PAYMENT can be reversed": service, in a transaction with
-- SELECT ... FOR UPDATE on the original. UNIQUE(reverses_payment_id) blocks double reversal.

-- ── Assessments & submissions ────────────────────────────
ALTER TABLE assessments
  ADD CONSTRAINT assessments_closes_after_deadline_chk CHECK (closes_at IS NULL OR closes_at >= deadline);

ALTER TABLE submission_versions
  ADD CONSTRAINT submission_versions_version_chk CHECK (version_number >= 1),
  ADD CONSTRAINT submission_versions_mime_chk    CHECK (mime_type IN (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  ADD CONSTRAINT submission_versions_size_chk    CHECK (size_bytes > 0 AND size_bytes <= 10485760), -- 10 MB
  ADD CONSTRAINT submission_versions_sha_chk     CHECK (sha256 ~ '^[0-9a-f]{64}$');

-- ── Grades ───────────────────────────────────────────────
ALTER TABLE grades
  ADD CONSTRAINT grades_mark_range_chk CHECK (mark IS NULL OR mark BETWEEN 0 AND 100),
  ADD CONSTRAINT grades_outcome_chk    CHECK ((outcome = 'MARKED' AND mark IS NOT NULL)
                                           OR (outcome = 'NON_SUBMISSION' AND mark IS NULL)),
  ADD CONSTRAINT grades_withheld_chk   CHECK ((result_status = 'WITHHELD') = (withheld_reason IS NOT NULL)),
  ADD CONSTRAINT grades_status_at_chk  CHECK (result_status = 'DRAFT' OR result_status_at IS NOT NULL),
  ADD CONSTRAINT grades_version_chk    CHECK (version >= 1);

-- ── Enrolment status state machine ───────────────────────
-- Allowed: ENROLLED → DEFERRED | WITHDRAWN | COMPLETED ;  DEFERRED → ENROLLED | WITHDRAWN.
-- WITHDRAWN and COMPLETED are final (re-admission = new record, decided with registry). App checks first; this is the backstop.
CREATE OR REPLACE FUNCTION enforce_status_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'ENROLLED' AND NEW.status IN ('DEFERRED','WITHDRAWN','COMPLETED'))
    OR (OLD.status = 'DEFERRED' AND NEW.status IN ('ENROLLED','WITHDRAWN'))
  ) THEN
    RAISE EXCEPTION 'Invalid status change % → %', OLD.status, NEW.status USING ERRCODE = 'P0002';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER students_status_transition BEFORE UPDATE OF status ON students
  FOR EACH ROW EXECUTE FUNCTION enforce_status_transition();

-- ── Results views: classification lives in ONE place (the DB) ──
CREATE OR REPLACE FUNCTION classify(mark int, outcome grade_outcome) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN outcome = 'NON_SUBMISSION' OR mark < 40 THEN 'Fail'
    WHEN mark >= 70 THEN 'Distinction'
    WHEN mark >= 60 THEN 'Merit'
    ELSE 'Pass' END
$$;

-- Staff marksheet: every grade, any status.
CREATE VIEW v_grade_results AS
SELECT g.*, classify(g.mark, g.outcome) AS classification
FROM grades g;

-- Student marksheet: the ONLY source the student UI reads. Drafts cannot leak — they are not in the view.
-- Withheld rows appear WITHOUT mark/classification so the student sees "withheld – contact Registry".
CREATE VIEW v_student_marksheet AS
SELECT g.student_id, g.assessment_id, g.result_status,
       CASE WHEN g.result_status = 'PUBLISHED' THEN g.mark END                              AS mark,
       CASE WHEN g.result_status = 'PUBLISHED' THEN classify(g.mark, g.outcome) END         AS classification,
       g.result_status_at AS released_at
FROM grades g
WHERE g.result_status IN ('PUBLISHED','WITHHELD');

-- ── Append-only enforcement ──────────────────────────────
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only (% blocked)', TG_TABLE_NAME, TG_OP USING ERRCODE = 'P0001';
END $$;

CREATE TRIGGER payments_append_only            BEFORE UPDATE OR DELETE ON payments            FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER submission_versions_append_only BEFORE UPDATE OR DELETE ON submission_versions FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER audit_logs_append_only          BEFORE UPDATE OR DELETE ON audit_logs          FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
-- Seed reset uses TRUNCATE ... CASCADE (row triggers don't block it). `prisma migrate reset` drops the DB anyway.

-- ── Fee status view ──────────────────────────────────────
-- Payments applied oldest-due-first. Query via $queryRaw (or Prisma `views` preview feature).
-- v2.1: a function, not a view, so "today" comes from the app's configured timezone (APP_TIMEZONE env),
-- never hard-coded. Usage: SELECT * FROM installment_status($1::date)  -- $1 = today in APP_TIMEZONE
CREATE OR REPLACE FUNCTION installment_status(as_of date)
RETURNS TABLE (student_id uuid, installment_id uuid, due_date date, amount numeric, unpaid numeric, is_overdue boolean, days_overdue int)
LANGUAGE sql STABLE AS $$
WITH paid AS (
  SELECT student_id,
         SUM(CASE type WHEN 'PAYMENT' THEN amount ELSE -amount END) AS net_paid
  FROM payments
  WHERE received_on <= as_of
  GROUP BY student_id
),
sched AS (
  SELECT fa.student_id, i.id AS installment_id, i.due_date, i.amount,
         SUM(i.amount) OVER (PARTITION BY fa.student_id
                             ORDER BY i.due_date, fa.academic_year_id, i.sequence
                             ROWS UNBOUNDED PRECEDING) AS cum_due
  FROM installments i
  JOIN fee_assignments fa ON fa.id = i.fee_assignment_id
  WHERE i.cancelled_at IS NULL
)
SELECT s.student_id, s.installment_id, s.due_date, s.amount,
       LEAST(s.amount, GREATEST(0, s.cum_due - COALESCE(p.net_paid, 0)))  AS unpaid,
       (s.due_date < as_of AND s.cum_due - COALESCE(p.net_paid, 0) > 0)   AS is_overdue,
       CASE WHEN s.due_date < as_of THEN as_of - s.due_date END           AS days_overdue
FROM sched s
LEFT JOIN paid p USING (student_id);
$$;
-- Bonus: as_of makes overdue logic testable ("what was overdue on 1 Mar?") and powers a "view as of date" demo.

-- ── Reference queries (not part of migration) ────────────
-- Balance per student (negative = credit):
-- SELECT st.id,
--        COALESCE(SUM(i.amount) FILTER (WHERE i.cancelled_at IS NULL), 0)
--      - COALESCE((SELECT SUM(CASE type WHEN 'PAYMENT' THEN amount ELSE -amount END)
--                  FROM payments p WHERE p.student_id = st.id), 0) AS balance
-- FROM students st
-- LEFT JOIN fee_assignments fa ON fa.student_id = st.id
-- LEFT JOIN installments i     ON i.fee_assignment_id = fa.id
-- GROUP BY st.id;
--
-- Dashboard aging (students counted once by oldest overdue installment):
-- WITH od AS (SELECT * FROM installment_status($1::date) WHERE is_overdue),
-- per_student AS (SELECT student_id, MAX(days_overdue) AS worst, SUM(unpaid) AS overdue_total FROM od GROUP BY student_id)
-- SELECT CASE WHEN worst <= 30 THEN '0-30' WHEN worst <= 60 THEN '31-60' ELSE '60+' END AS bucket,
--        COUNT(*) AS students, SUM(overdue_total) AS amount
-- FROM per_student GROUP BY 1 ORDER BY 1;
