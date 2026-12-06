-- D-080: a student may re-upload an earlier version of their file (A → B → A) before the deadline.
-- The app still refuses a file identical to the LATEST version; (submission_id, version_number) stays unique,
-- so two simultaneous uploads still can't get the same version number.
DROP INDEX "submission_versions_submission_id_sha256_key";

-- Keep lookups by file hash fast without forcing uniqueness.
CREATE INDEX "submission_versions_submission_id_sha256_idx" ON "submission_versions"("submission_id", "sha256");
