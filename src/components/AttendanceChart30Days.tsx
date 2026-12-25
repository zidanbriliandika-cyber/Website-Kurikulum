import { useState } from 'react';

export interface AttendanceDayPoint {
  isoDate: string;
  label: string; // e.g., "20 Des"
  shortDay: string; // e.g., "20"
  hadir: number;
  izin: number;
  sakit: number;
  alpa: number;
  total: number;
  pct: number | null;
}

interface AttendanceChart30DaysProps {
  points: AttendanceDayPoint[];
  scopeLabel: string;
  loading?: boolean;
}

export function AttendanceChart30Days({
  points,
  scopeLabel,
  loading = false,
}: AttendanceChart30DaysProps) {
  const [hovered, setHovered] = useState<AttendanceDayPoint | null>(null);
  const hasAnyData = points.some((p) => p.total > 0);

  return (
    <div className="bg-white rounded-2xl border border-[#14532d]/10 shadow-sm p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#14532d]">
            Grafik Kehadiran 30 Hari Terakhir
          </h3>
          <p className="text-xs text-[#526358] mt-0.5">{scopeLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#526358]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#16a34a]" />
            &ge; 90%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#ca8a04]" />
            75–89%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
            &lt; 75%
          </span>
        </div>
      </div>

      {/* Hover detail bar */}
      <div className="min-h-[28px] mb-2 flex items-center text-xs text-[#526358]">
        {hovered ? (
          <p className="tabular-nums">
            <span className="font-semibold text-[#14532d]">{hovered.label}:</span>{' '}
            {hovered.total > 0 ? (
              <>
                <span className="font-semibold text-[#16a34a]">{hovered.pct}%</span>{' '}
                (Hadir {hovered.hadir}, Izin {hovered.izin}, Sakit {hovered.sakit}, Alpa {hovered.alpa})
              </>
            ) : (
              'Tidak ada catatan absensi'
            )}
          </p>
        ) : (
          <p className="text-[#526358]/80">
            Arahkan kursor atau ketuk batang grafik untuk melihat rincian harian.
          </p>
        )}
      </div>

      {loading ? (
        <div className="h-44 rounded-xl bg-[#eefbf3] animate-pulse" />
      ) : !hasAnyData ? (
        <div className="h-44 rounded-xl bg-[#f8faf5] border border-dashed border-[#14532d]/15 flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm font-medium text-[#14532d]">
            Belum ada data absensi 30 hari terakhir
          </p>
          <p className="text-xs text-[#526358] mt-1">
            Mulai catat kehadiran pada menu Absensi Santri atau muat data contoh melalui Admin.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[540px] relative">
            {/* Horizontal grid lines */}
            <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between pointer-events-none">
              {[100, 75, 50, 25, 0].map((tick) => (
                <div key={tick} className="flex items-center gap-2">
                  <span className="w-7 text-right text-[10px] text-[#526358]/70 tabular-nums">
                    {tick}%
                  </span>
                  <div className="flex-1 border-t border-dashed border-[#14532d]/10" />
                </div>
              ))}
            </div>

            {/* Bars */}
            <div className="relative flex items-end gap-1 h-44 pl-9 pt-1 pb-6">
              {points.map((pt, idx) => {
                const heightPct = pt.pct !== null ? Math.max(4, pt.pct) : 0;
                const barColor =
                  pt.pct === null
                    ? 'bg-[#dcfce7]/50'
                    : pt.pct >= 90
                      ? 'bg-[#16a34a] hover:bg-[#15803d]'
                      : pt.pct >= 75
                        ? 'bg-[#ca8a04] hover:bg-[#a16207]'
                        : 'bg-red-500 hover:bg-red-600';
                const showTick = idx % 3 === 0 || idx === points.length - 1;
                const isActive = hovered?.isoDate === pt.isoDate;

                return (
                  <button
                    key={pt.isoDate}
                    type="button"
                    onMouseEnter={() => setHovered(pt)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(pt)}
                    onClick={() => setHovered(pt)}
                    aria-label={`${pt.label}: ${pt.pct !== null ? `${pt.pct}%` : 'kosong'}`}
                    className="flex-1 h-full flex flex-col items-center justify-end group relative cursor-pointer focus:outline-none"
                  >
                    <div className="w-full flex-1 flex items-end justify-center">
                      {pt.total > 0 ? (
                        <div
                          className={`w-full max-w-[14px] rounded-t-sm transition-all duration-300 ${barColor} ${
                            isActive ? 'ring-2 ring-[#14532d]/40' : ''
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      ) : (
                        <div className="w-full max-w-[10px] h-[3px] rounded-full bg-[#14532d]/10" />
                      )}
                    </div>
                    <span
                      className={`absolute -bottom-5 text-[9px] tabular-nums whitespace-nowrap ${
                        isActive ? 'font-bold text-[#14532d]' : 'text-[#526358]/80'
                      }`}
                    >
                      {showTick ? pt.shortDay : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
