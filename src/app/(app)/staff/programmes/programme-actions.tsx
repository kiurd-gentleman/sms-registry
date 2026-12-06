"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormError, formToObject, useApi } from "@/components/form-kit";

type Programme = { id: string; code: string; name: string; durationYears: number };

/** "+ New programme" (D-062) and "Edit" (D-063): the same form in a dialog. */
export function ProgrammeDialog({ programme }: { programme?: Programme }) {
  const editing = !!programme;
  const [open, setOpen] = useState(false);
  const { call, pending, error } = useApi();
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = formToObject(e.currentTarget);
    const r = editing ? await call("PATCH", `/api/programmes/${programme.id}`, body) : await call("POST", "/api/programmes", body);
    if (r.ok) setOpen(false);
  }
  return (
    <>
      {editing
        ? <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setOpen(true)}><PencilIcon className="size-3.5" />Edit</Button>
        : <Button onClick={() => setOpen(true)} className="h-10 gap-1.5"><PlusIcon className="size-4" />New programme</Button>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-6 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg">{editing ? `Edit ${programme.code}` : "New programme"}</DialogTitle>
            <DialogDescription>
              {editing ? "Students, modules and prices stay linked to this programme; only its name, code or length change." : "After saving, set its price for each year so new students are charged."}
            </DialogDescription>
          </DialogHeader>
          {open && (
            <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-[1fr_8rem]" noValidate>
              <Field label="Name" name="name" error={error} className="sm:col-span-2"><Input id="name" name="name" placeholder="MSc Data Science" defaultValue={programme?.name} autoFocus /></Field>
              <Field label="Code" name="code" error={error} hint="Short and unique, e.g. MSC-DS."><Input id="code" name="code" placeholder="MSC-DS" defaultValue={programme?.code} className="uppercase" /></Field>
              <Field label="Length (years)" name="durationYears" error={error}><Input id="durationYears" name="durationYears" type="number" min={1} max={6} defaultValue={programme?.durationYears ?? 1} /></Field>
              <div className="grid gap-3 sm:col-span-2">
                <FormError error={error} />
                <div className="flex gap-2">
                  <Button type="submit" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Create programme"}</Button>
                  <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Delete (D-063). Only an unused programme can go: the dialog says what blocks it (students / modules) instead of
 * offering the button. The server checks again.
 */
export function DeleteProgramme({ programme, students, modules }: { programme: Programme; students: boolean; modules: number }) {
  const [open, setOpen] = useState(false);
  const { call, pending, error } = useApi();
  const router = useRouter();
  const blocked = students || modules > 0;
  async function onDelete() {
    const r = await call("DELETE", `/api/programmes/${programme.id}`);
    if (r.ok) { setOpen(false); router.refresh(); }
  }
  return (
    <>
      <Button variant="ghost" size="sm" className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setOpen(true)}><Trash2Icon className="size-3.5" />Delete</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">{blocked ? `${programme.code} can't be deleted` : `Delete ${programme.code}?`}</DialogTitle>
            <DialogDescription>
              {blocked
                ? `${[students && "Students are (or were) on it", modules > 0 && `it has ${modules} ${modules === 1 ? "module" : "modules"}`].filter(Boolean).join(", and ")}. Their records point at this programme, so it has to stay. You can still edit its name.`
                : `${programme.name} and its prices will be removed. This can't be undone.`}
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
