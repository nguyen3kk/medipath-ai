type State = "present" | "absent" | "unknown";
const names = { present: "Có", absent: "Không", unknown: "Chưa rõ" };
export default function Observations({ values }: { values: Record<string, State> }) {
  return <div className="mb-5 flex flex-wrap gap-2">
    {Object.entries(values).map(([code, state]) => (
      <span className="rounded-lg bg-slate-100 px-3 py-2 text-sm" key={code}>
        {code} · {names[state]}
      </span>
    ))}
  </div>
}
