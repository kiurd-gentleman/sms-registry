-- D-154: a Deferred student's installments are not overdue while they are deferred.
-- They still owe the money (unpaid and the balance are unchanged); only is_overdue / days_overdue are switched off,
-- so the overdue report, aging buckets, student record, the results "overdue fees" warning and the AI tools all agree.
-- Uses the student's CURRENT status: when they return to Enrolled, unpaid past-due installments count as overdue again.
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
       LEAST(s.amount, GREATEST(0, s.cum_due - COALESCE(p.net_paid, 0)))                          AS unpaid,
       (st.status <> 'DEFERRED' AND s.due_date < as_of AND s.cum_due - COALESCE(p.net_paid, 0) > 0) AS is_overdue,
       CASE WHEN st.status <> 'DEFERRED' AND s.due_date < as_of THEN as_of - s.due_date END       AS days_overdue
FROM sched s
JOIN students st ON st.id = s.student_id
LEFT JOIN paid p USING (student_id);
$$;
