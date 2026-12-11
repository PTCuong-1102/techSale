import type { ApiSchemas } from "@/lib/api-client";

export function SpecTable({
  specifications,
}: {
  specifications: ApiSchemas["ProductSpecItem"][];
}) {
  if (!specifications || specifications.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        Chưa có thông số kỹ thuật chi tiết.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full text-sm">
        <tbody>
          {specifications.map((spec, idx) => (
            <tr
              key={`${spec.label}-${idx}`}
              className="border-b border-border last:border-b-0 odd:bg-muted/40 even:bg-card"
            >
              <td className="w-[38%] px-4 py-3 align-top font-medium text-muted-foreground">
                {spec.label}
              </td>
              <td className="w-[62%] px-4 py-3 text-foreground">
                {spec.value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
