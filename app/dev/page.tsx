import { Callout, Card, Heading, Link } from "@/components/ui";

export default function DevIndex() {
  return (
    <>
      <Heading level={1}>Dev workbench</Heading>
      <Callout tone="info" title="Only visible while running `bun run dev`.">
        Production builds return 404 for every page under /dev.
      </Callout>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
        <Card
          title="Components"
          subtitle="Buttons, fields, tables, dialogs and every question type, in light and dark."
          actions={
            <Link href="/dev/components" variant="nav">
              Open
            </Link>
          }
        />
        <Card
          title="Database"
          subtitle="The SQLite worker, live: connection, tables and sample writes. Open it in two tabs."
          actions={
            <Link href="/dev/db" variant="nav">
              Open
            </Link>
          }
        />
        <Card
          title="Logos"
          subtitle="Logo ideas for Orbit, at every size, beside the name, in light and dark."
          actions={
            <Link href="/dev/logos" variant="nav">
              Open
            </Link>
          }
        />
        <Card
          title="Animations"
          subtitle="Every cosmic event on the background canvas: play, pause, scrub, slow down and loop."
          actions={
            <Link href="/dev/animations" variant="nav">
              Open
            </Link>
          }
        />
      </div>
    </>
  );
}
