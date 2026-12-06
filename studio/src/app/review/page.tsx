import { BuildRow, Card, Empty, Page } from "@/components/ui";
import { listBuilds } from "@/lib/store";

export const metadata = { title: "Ready for review" };

export default function ReadyForReview() {
  const builds = listBuilds().filter((b) => b.status === "review");
  return (
    <Page title="Ready for review" sub="Finished builds waiting for you to read the changes and merge.">
      <Card><div className="-m-4 divide-y divide-line">{builds.length ? builds.map((b) => <BuildRow key={b.id} b={b} href={`/builds/${b.id}/review`} />) : <Empty>Nothing waiting for you.</Empty>}</div></Card>
    </Page>
  );
}
