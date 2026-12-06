"use client";

import { useState, type ReactNode } from "react";
import { PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormSuccess } from "@/components/form-kit";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StudentForm } from "../student-form";

export type EditStudentInitial = { id: string; fullName: string; email: string; dateOfBirth: string; yearOfStudy: number };

/**
 * "Edit details" opens the student form in a dialog (D-067); the Details card itself is read-only.
 * `trigger` lets the Students list (D-098) open the same dialog from a small icon button in a row. The page is
 * refreshed by useApi after a successful save, so the row or card shows the new details.
 */
export function EditStudent({ initial, trigger }: { initial: EditStudentInitial; trigger?: (open: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const show = () => { setSaved(null); setOpen(true); };
  return (
    <>
      {trigger
        ? trigger(show)
        : <Button variant="outline" size="sm" className="gap-1.5" onClick={show}><PencilIcon className="size-3.5" />Edit details</Button>}
      {!trigger && <FormSuccess message={saved} />}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto p-6 sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-lg">Edit {initial.fullName}</DialogTitle>
            <DialogDescription>Programme and academic year don&apos;t change here; enrolment status has its own card.</DialogDescription>
          </DialogHeader>
          {open && <StudentForm mode="edit" initial={initial} onSaved={() => { setSaved("Details saved."); setOpen(false); }} onCancel={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
