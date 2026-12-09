import type { ApiSchemas } from "@/lib/api-client";

export function SpecTable({
  specifications,
}: {
  specifications: ApiSchemas["ProductSpecItem"][];
}) {
  if (!specifications || specifications.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Chưa có thông số kỹ thuật chi tiết.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <tbody>
          {specifications.map((spec, idx) => (
            <tr
              key={`${spec.label}-${idx}`}
              className="border-b border-slate-100 last:border-b-0 odd:bg-slate-50/70 even:bg-white"
            >
              <td className="w-[38%] px-4 py-3 font-medium text-slate-600 align-top">
                {spec.label}
              </td>
              <td className="w-[62%] px-4 py-3 text-slate-900">
                {spec.value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
