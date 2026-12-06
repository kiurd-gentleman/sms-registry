"use client";

import { useState } from "react";
import { PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormSuccess } from "@/components/form-kit";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StudentForm } from "../student-form";

type Initial = { id: string; fullName: string; email: string; dateOfBirth: string; yearOfStudy: number };

/** "Edit details" opens the student form in a dialog (D-067); the Details card itself is read-only. */
export function EditStudent({ initial }: { initial: Initial }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { setSaved(null); setOpen(true); }}><PencilIcon className="size-3.5" />Edit details</Button>
      <FormSuccess message={saved} />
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
