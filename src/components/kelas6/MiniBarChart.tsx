export interface BarDatum {
  label: string;
  value: number;
  maxValue?: number;
  suffix?: string;
  colorClass?: string;
  sublabel?: string;
}

interface MiniBarChartProps {
  title: string;
  subtitle?: string;
  items: BarDatum[];
  emptyText?: string;
  unit?: string;
}

export function MiniBarChart({
  title,
  subtitle,
  items,
  emptyText = 'Belum ada data untuk ditampilkan dalam grafik.',
  unit = '',
}: MiniBarChartProps) {
  const maxVal = Math.max(
    1,
    ...items.map((item) => (item.maxValue !== undefined ? item.maxValue : item.value)),
  );

  return (
    <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-4 sm:p-5 print:break-inside-avoid">
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-4">
        <h3 className="font-display text-sm font-semibold text-[#14532d]">
          {title}
        </h3>
        {subtitle && (
          <p className="text-xs text-[#526358]">{subtitle}</p>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-[#526358] py-4 text-center">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = Math.min(100, Math.max(0, (item.value / maxVal) * 100));
            const color = item.colorClass || 'bg-[#16a34a]';
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#1e2d24] truncate">
                    {item.label}
                    {item.sublabel ? (
                      <span className="text-[#526358] font-normal"> &middot; {item.sublabel}</span>
                    ) : null}
                  </span>
                  <span className="font-semibold text-[#14532d] tabular-nums shrink-0">
                    {item.value}
                    {item.suffix ?? unit}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#dcfce7]/70 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${color}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
