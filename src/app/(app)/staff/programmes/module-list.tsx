"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormError, formToObject, useApi } from "@/components/form-kit";

type Mod = { id: string; code: string; title: string; assessments: number };

/** A programme's modules with add / edit / delete (D-065). Delete only when the module has no assessments. */
export function ModuleList({ programme, modules }: { programme: { id: string; code: string }; modules: Mod[] }) {
  return (
    <section className="grid gap-2" aria-label={`${programme.code} modules`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Modules ({modules.length})</h3>
        <ModuleDialog programme={programme} />
      </div>
      {modules.length === 0 ? (
        <p className="text-sm text-muted-foreground">No modules yet. Add one so you can create assessments for this programme.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {modules.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <span className="font-medium tabular-nums">{m.code}</span> <span className="text-sm">{m.title}</span>
                <span className="ml-2 text-xs text-muted-foreground">{m.assessments} {m.assessments === 1 ? "assessment" : "assessments"}</span>
              </div>
              <div className="flex gap-1">
                <ModuleDialog programme={programme} module={m} />
                <DeleteModule module={m} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ModuleDialog({ programme, module }: { programme: { id: string; code: string }; module?: Mod }) {
  const editing = !!module;
  const [open, setOpen] = useState(false);
  const { call, pending, error } = useApi();
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = formToObject(e.currentTarget);
    const r = editing ? await call("PATCH", `/api/modules/${module.id}`, body) : await call("POST", `/api/programmes/${programme.id}/modules`, body);
    if (r.ok) setOpen(false);
  }
  return (
    <>
      {editing
        ? <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setOpen(true)}><PencilIcon className="size-3.5" />Edit</Button>
        : <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setOpen(true)}><PlusIcon className="size-3.5" />Add module</Button>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-6 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg">{editing ? `Edit ${module.code}` : `Add a module to ${programme.code}`}</DialogTitle>
            <DialogDescription>
              {editing ? "Its assessments stay with it." : `Assessments you create for this module go to every student enrolled on ${programme.code}.`}
            </DialogDescription>
          </DialogHeader>
          {open && (
            <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-[9rem_1fr]" noValidate>
              <Field label="Code" name="code" error={error} hint="Unique, e.g. CS103."><Input id="module-code" name="code" placeholder="CS103" defaultValue={module?.code} className="uppercase" autoFocus /></Field>
              <Field label="Title" name="title" error={error}><Input id="module-title" name="title" placeholder="Operating Systems" defaultValue={module?.title} /></Field>
              <div className="grid gap-3 sm:col-span-2">
                <FormError error={error} />
                <div className="flex gap-2">
                  <Button type="submit" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Add module"}</Button>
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

function DeleteModule({ module }: { module: Mod }) {
  const [open, setOpen] = useState(false);
  const { call, pending, error } = useApi();
  const router = useRouter();
  const blocked = module.assessments > 0;
  async function onDelete() {
    const r = await call("DELETE", `/api/modules/${module.id}`);
    if (r.ok) { setOpen(false); router.refresh(); }
  }
  return (
    <>
      <Button variant="ghost" size="sm" className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setOpen(true)}><Trash2Icon className="size-3.5" />Delete</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">{blocked ? `${module.code} can't be deleted` : `Delete ${module.code}?`}</DialogTitle>
            <DialogDescription>
              {blocked
                ? `It has ${module.assessments} ${module.assessments === 1 ? "assessment" : "assessments"}, with students' work and marks. You can still edit its title.`
                : `${module.title} will be removed. This can't be undone.`}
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
