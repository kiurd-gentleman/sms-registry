"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormError, useApi } from "@/components/form-kit";
import { EditStudent, type EditStudentInitial } from "./[id]/edit-student";

type Counts = { payments: number; submissions: number; grades: number };

/** Labelled on wide screens (xl+); below that square icon-only buttons with a tooltip, so the table never wraps (D-100). */
const actionCls = "gap-1.5 px-2 max-xl:size-8 max-xl:px-0";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Per-row Edit and Delete on the Students list (D-098). */
export function StudentRowActions({ student, studentNumber, counts }: { student: EditStudentInitial; studentNumber: string; counts: Counts }) {
  return (
    <div className="flex justify-center gap-1 whitespace-nowrap">
      <EditStudent
        initial={student}
        trigger={(open) => (
          <Button variant="outline" size="sm" className={actionCls} aria-label={`Edit ${student.fullName}`} title={`Edit ${student.fullName}`} onClick={open}>
            <PencilIcon className="size-3.5" /><span className="hidden xl:inline">Edit</span>
          </Button>
        )}
      />
      <DeleteStudent id={student.id} fullName={student.fullName} studentNumber={studentNumber} counts={counts} />
    </div>
  );
}

/**
 * Delete (D-098). Only a student with no payments, submissions or grades can go: otherwise the dialog says what blocks
 * it and suggests Withdraw. The server checks again inside a locked transaction and its 409 message is shown.
 */
function DeleteStudent({ id, fullName, studentNumber, counts }: { id: string; fullName: string; studentNumber: string; counts: Counts }) {
  const [open, setOpen] = useState(false);
  const { call, pending, error } = useApi();
  const router = useRouter();
  const history = [
    counts.payments > 0 && plural(counts.payments, "payment", "payments"),
    counts.submissions > 0 && plural(counts.submissions, "submission", "submissions"),
    counts.grades > 0 && plural(counts.grades, "grade", "grades"),
  ].filter(Boolean) as string[];
  const blocked = history.length > 0;
  async function onDelete() {
    const r = await call("DELETE", `/api/students/${id}`);
    if (r.ok) { setOpen(false); router.refresh(); }
  }
  return (
    <>
      <Button
        variant="outline" size="sm" aria-label={`Delete ${fullName}`} title={`Delete ${fullName}`}
        className={`${actionCls} text-destructive hover:bg-destructive/10 hover:text-destructive`}
        onClick={() => setOpen(true)}
      >
        <Trash2Icon className="size-3.5" /><span className="hidden xl:inline">Delete</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">{blocked ? `${fullName} can't be deleted` : `Delete ${fullName} (${studentNumber})?`}</DialogTitle>
            <DialogDescription>
              {blocked
                ? `They have ${history.join(", ").replace(/, ([^,]*)$/, " and $1")} on record. Finance and academic history is kept, so withdraw them instead (on their page, under Enrolment status).`
                : "Their unpaid fee charges are removed too. This can't be undone."}
            </DialogDescription>
          </DialogHeader>
          <FormError error={error} />
          <div className="flex gap-2">
            {!blocked && <Button variant="destructive" onClick={onDelete} disabled={pending}>{pending ? "Deleting…" : "Yes, delete"}</Button>}
            <Button variant={blocked ? "default" : "ghost"} onClick={() => setOpen(false)}>{blocked ? "OK" : "Cancel"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
