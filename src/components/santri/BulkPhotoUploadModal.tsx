import { useState } from 'react';
import { AlertCircle, CheckCircle2, ImagePlus, Upload } from 'lucide-react';
import { compressImageToDataUrl, extractNisFromFilename } from '../../lib/imageUtils';
import type { Santri } from '../../types';
import { Modal } from '../Modal';

interface BulkPhotoUploadModalProps {
  open: boolean;
  onClose: () => void;
  santriList: Santri[];
  onUploadSingle: (santri: Santri, dataUrl: string) => Promise<void>;
}

interface MatchItem {
  file: File;
  nis: string;
  santri: Santri | null;
  previewUrl: string;
  error?: string;
}

export function BulkPhotoUploadModal({
  open,
  onClose,
  santriList,
  onUploadSingle,
}: BulkPhotoUploadModalProps) {
  const [items, setItems] = useState<MatchItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const byNis = new Map<string, Santri>();
    santriList.forEach((s) => byNis.set(s.nis.trim(), s));

    const results: MatchItem[] = [];
    for (const file of Array.from(files)) {
      const nis = extractNisFromFilename(file.name);
      const matched = byNis.get(nis) || null;
      let previewUrl = '';
      let error: string | undefined;
      if (!matched) {
        error = `NIS "${nis}" tidak ditemukan`;
      } else {
        try {
          previewUrl = await compressImageToDataUrl(file);
        } catch (err) {
          error = err instanceof Error ? err.message : 'Gagal kompres foto';
        }
      }
      results.push({ file, nis, santri: matched, previewUrl, error });
    }
    setItems(results);
    setProgress(0);
  };

  const readyItems = items.filter((i) => i.santri && i.previewUrl && !i.error);

  const handleUploadAll = async () => {
    if (readyItems.length === 0) return;
    setProcessing(true);
    let done = 0;
    try {
      for (const item of readyItems) {
        if (item.santri) {
          await onUploadSingle(item.santri, item.previewUrl);
          done += 1;
          setProgress(done);
        }
      }
      setItems([]);
      onClose();
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !processing && onClose()}
      title="Upload Foto Santri Massal"
      subtitle="Beri nama berkas foto sesuai NIS (contoh: 2025001.jpg) agar otomatis terhubung ke profil santri."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-[#16a34a]/40 bg-[#eefbf3]/50 hover:bg-[#eefbf3] transition-colors cursor-pointer text-center">
          <ImagePlus className="h-8 w-8 text-[#16a34a]" />
          <p className="text-sm font-semibold text-[#14532d]">
            Pilih Banyak Foto Santri Sekaligus
          </p>
          <p className="text-xs text-[#526358]">
            Format JPG / PNG / WebP &middot; Contoh nama berkas: <strong>12345.jpg</strong>
          </p>
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            disabled={processing}
            onChange={(e) => void handleFiles(e.target.files)}
          />
        </label>

        {items.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#15803d]">
                <CheckCircle2 className="h-4 w-4" />
                {readyItems.length} foto cocok &amp; siap disimpan
              </span>
              {items.length - readyItems.length > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                  <AlertCircle className="h-4 w-4" />
                  {items.length - readyItems.length} berkas tidak cocok
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <div
                  key={`${item.file.name}-${idx}`}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border ${
                    item.error
                      ? 'bg-red-50 border-red-200'
                      : 'bg-white border-[#14532d]/15'
                  }`}
                >
                  <div className="h-12 w-10 rounded-lg bg-[#eefbf3] overflow-hidden flex items-center justify-center shrink-0">
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.nis}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-red-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="font-semibold text-[#14532d] truncate">
                      {item.santri ? item.santri.nama : item.file.name}
                    </p>
                    <p className="text-[#526358] truncate">
                      Berkas: {item.file.name} (NIS {item.nis})
                    </p>
                    {item.error && (
                      <p className="text-red-700 font-medium">{item.error}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={processing}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#14532d]/20 text-sm font-medium text-[#526358] hover:bg-[#f8faf5] cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={processing || readyItems.length === 0}
            onClick={() => void handleUploadAll()}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {processing
              ? `Menyimpan (${progress}/${readyItems.length})...`
              : `Simpan ${readyItems.length} Foto`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
