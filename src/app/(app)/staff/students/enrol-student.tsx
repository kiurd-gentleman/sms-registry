"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StudentForm } from "./student-form";

type Opt = { id: string; label: string };

/**
 * "Enrol a student" opens the form in a dialog over the list (D-058). Once enrolled, the dialog shows the
 * one-time password and stops closing on an outside click / Esc, so the password can't be lost by accident (D-047).
 */
export function EnrolStudent({ programmes, years, defaultYearId }: { programmes: Opt[]; years: Opt[]; defaultYearId: string }) {
  const [open, setOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [key, setKey] = useState(0); // fresh empty form each time it opens

  function close() {
    setOpen(false);
    setLocked(false);
  }

  return (
    <>
      <Button onClick={() => { setKey((k) => k + 1); setOpen(true); }} className="h-10 gap-1.5"><PlusIcon className="size-4" />Enrol a student</Button>
      <Dialog
        open={open}
        disablePointerDismissal={locked}
        onOpenChange={(next) => { if (next) setOpen(true); else if (!locked) close(); }}
      >
        <DialogContent showCloseButton={!locked} className="max-h-[calc(100svh-2rem)] overflow-y-auto p-6 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg">Enrol a student</DialogTitle>
            {!locked && <DialogDescription>The Student ID is made automatically, and the programme&apos;s fee for the chosen year is charged and split into installments.</DialogDescription>}
          </DialogHeader>
          <StudentForm key={key} mode="create" programmes={programmes} years={years} defaultYearId={defaultYearId} onCreated={() => setLocked(true)} onDone={close} />
        </DialogContent>
      </Dialog>
    </>
  );
}
