import {
  OBSERVATION_CODE_LABELS,
  OBSERVATION_LABELS,
  type ObservationState,
} from "../types/triage";

const STATE_STYLES: Record<ObservationState, { badge: string; symbol: string }> =
  {
    present: {
      badge: "border-emerald-300 bg-emerald-50 text-emerald-900",
      symbol: "✓",
    },
    absent: {
      badge: "border-slate-300 bg-slate-100 text-slate-800",
      symbol: "✕",
    },
    unknown: {
      badge: "border-amber-300 bg-amber-50 text-amber-900",
      symbol: "?",
    },
  };

export default function Observations({
  values,
}: {
  values: Record<string, ObservationState>;
}) {
  const entries = Object.entries(values);
  if (!entries.length) {
    return (
      <p className="mb-4 text-xs text-slate-600">
        Chưa có quan sát triệu chứng nào được ghi nhận ở lượt này.
      </p>
    );
  }

  return (
    <div className="mb-5">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
        Quan sát ghi nhận (tách bạch Có / Không / Chưa rõ)
      </p>
      <div className="flex flex-wrap gap-2">
        {entries.map(([code, state]) => {
          const style = STATE_STYLES[state];
          const readable = OBSERVATION_CODE_LABELS[code] ?? code;
          return (
            <span
              key={code}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium break-words ${style.badge}`}
            >
              <span aria-hidden="true" className="font-bold">
                {style.symbol}
              </span>
              <span>{readable}</span>
              <span className="font-bold">· {OBSERVATION_LABELS[state]}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
