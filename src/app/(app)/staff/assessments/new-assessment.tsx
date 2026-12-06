"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AssessmentForm } from "./assessment-form";

/** "New assessment" button at the top of the list; the form opens in a dialog instead of sitting open below the table (D-057). */
export function NewAssessment({ modules }: { modules: { id: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} className="h-10 gap-1.5"><PlusIcon className="size-4" />New assessment</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto p-6 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg">New assessment</DialogTitle>
            <DialogDescription>Every student enrolled on the module&apos;s programme will see it. After creating it you go straight to its page.</DialogDescription>
          </DialogHeader>
          <AssessmentForm modules={modules} />
        </DialogContent>
      </Dialog>
    </>
  );
}
