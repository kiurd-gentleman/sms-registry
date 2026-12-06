-- Sign-in (D-044). scrypt hashes; NULL means the account cannot sign in yet.
-- Note: `prisma migrate dev` also proposed dropping the trigram search indexes, which it doesn't know
-- about because they are created in raw SQL (constraints migration). Those lines were removed on purpose.
ALTER TABLE "staff_users" ADD COLUMN "password_hash" VARCHAR(255);
ALTER TABLE "students" ADD COLUMN "password_hash" VARCHAR(255);
