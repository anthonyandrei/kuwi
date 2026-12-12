import { notFound } from "next/navigation";
import { Preview } from "./preview";
import { dateKey } from "@/src/dates";

export default function PreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Preview today={dateKey()} />;
}
