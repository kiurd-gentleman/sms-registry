-- AlterTable
ALTER TABLE "ai_runs" ADD COLUMN     "follow_up_of_id" UUID;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_follow_up_of_id_fkey" FOREIGN KEY ("follow_up_of_id") REFERENCES "ai_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- D-094: follow-ups saved before this change hold the earlier question + answer glued in front of what the
-- staff member typed. Link them to the earlier task (same person, same quoted question, asked before), then
-- keep only the typed part (everything after the last blank line).
UPDATE "ai_runs" r
SET "follow_up_of_id" = (
  SELECT p."id" FROM "ai_runs" p
  WHERE p."staff_id" = r."staff_id"
    AND p."created_at" < r."created_at"
    AND p."question" = substring(r."question" from '^Follow-up to my earlier question: “(.*?)”(?:\n|$)')
  ORDER BY p."created_at" DESC LIMIT 1
)
WHERE r."question" LIKE 'Follow-up to my earlier question: “%';

UPDATE "ai_runs"
SET "question" = btrim(regexp_replace("question", '^.*\n\n', '', 's'))
WHERE "question" LIKE 'Follow-up to my earlier question: “%' AND "question" LIKE E'%\n\n%';
