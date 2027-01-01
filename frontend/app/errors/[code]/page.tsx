import { notFound } from "next/navigation";
import { ErrorPage } from "@/components/layout/error-page";
import { errorPages } from "@/lib/error-pages";
export const metadata = { robots: { index: false, follow: false } };
export default async function ErrorPreview({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  if (!Object.prototype.hasOwnProperty.call(errorPages, code)) notFound();
  return <ErrorPage code={code} />;
}
