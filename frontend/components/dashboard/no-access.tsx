import { ErrorPage } from "@/components/layout/error-page";
export function NoAccess({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <ErrorPage
      code="403"
      compact
      title={title}
      detail={description}
      home="/orders/new"
    />
  );
}
