-- CreateEnum
CREATE TYPE "AiRunStatus" AS ENUM ('RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "AiProposalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'FAILED');

-- DropIndex
DROP INDEX "students_full_name_trgm";

-- DropIndex
DROP INDEX "students_student_number_trgm";

-- CreateTable
CREATE TABLE "ai_runs" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "question" VARCHAR(2000) NOT NULL,
    "status" "AiRunStatus" NOT NULL DEFAULT 'RUNNING',
    "answer" TEXT,
    "error" VARCHAR(1000),
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "ai_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_steps" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "agent" VARCHAR(20) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "text" VARCHAR(2000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_proposals" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "agent" VARCHAR(20) NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "params" JSONB NOT NULL,
    "student_id" UUID,
    "summary" VARCHAR(500) NOT NULL,
    "why" VARCHAR(1000) NOT NULL,
    "before" VARCHAR(200),
    "after" VARCHAR(200),
    "status" "AiProposalStatus" NOT NULL DEFAULT 'PENDING',
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "decision_reason" VARCHAR(500),
    "result_message" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_runs_staff_id_created_at_idx" ON "ai_runs"("staff_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_runs_status_idx" ON "ai_runs"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ai_steps_run_id_seq_key" ON "ai_steps"("run_id", "seq");

-- CreateIndex
CREATE INDEX "ai_proposals_status_created_at_idx" ON "ai_proposals"("status", "created_at");

-- CreateIndex
CREATE INDEX "ai_proposals_decided_at_idx" ON "ai_proposals"("decided_at");

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_steps" ADD CONSTRAINT "ai_steps_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "ai_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "ai_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "staff_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
