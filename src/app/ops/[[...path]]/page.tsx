import { notFound } from "next/navigation";
import { Console } from "../console";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path = [] } = await params;
  const [screen = "overview", record] = path;
  if (
    ![
      "overview",
      "shipments",
      "inbox",
      "priority",
      "analytics",
      "brands",
      "system",
      "evaluation",
    ].includes(screen) ||
    path.length > 2 ||
    (record &&
      (!["shipments", "inbox", "priority"].includes(screen) ||
        !/^[-a-f0-9]{36}$/.test(record)))
  )
    notFound();
  return <Console key={screen + record} screen={screen} initial={record} />;
}
