import { Breadcrumbs } from "@/components/breadcrumbs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { referenceData } from "@/server/students";
import { StudentForm } from "../student-form";

export default async function NewStudentPage() {
  const { programmes, years } = await referenceData();
  return (
    <div className="grid gap-4">
    <Breadcrumbs items={[{ label: "Home", href: "/staff" }, { label: "Students", href: "/staff/students" }, { label: "Enrol a student" }]} />
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Enrol a student</CardTitle>
        <CardDescription>The Student ID is generated automatically. The programme&apos;s fee for the chosen year is assigned and split into installments.</CardDescription>
      </CardHeader>
      <CardContent>
        <StudentForm
          mode="create"
          programmes={programmes.map((p) => ({ id: p.id, label: `${p.code}: ${p.name}` }))}
          years={years.map((y) => ({ id: String(y.id), label: y.label + (y.isCurrent ? " (current)" : "") }))}
          defaultYearId={String(years.find((y) => y.isCurrent)?.id ?? years[0]?.id ?? "")}
        />
      </CardContent>
    </Card>
    </div>
  );
}
