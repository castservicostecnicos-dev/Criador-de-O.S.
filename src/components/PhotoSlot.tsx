import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { compressImageFile } from '../lib/image';

interface PhotoSlotProps {
  label: string;
  value: string | null;
  onChange: (dataUrl: string | null) => void;
}

export function PhotoSlot({ label, value, onChange }: PhotoSlotProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setProcessing(true);
    try {
      const compressed = await compressImageFile(file, 1024, 0.72);
      onChange(compressed);
    } catch {
      setError('Não foi possível processar esta foto.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
      <div className="px-3.5 py-2 bg-[#0F2942] text-white text-xs font-bold tracking-wider uppercase">
        {label}
      </div>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />

      <div className="p-3 space-y-3">
        {value ? (
          <>
            <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
              <img
                src={value}
                alt={label}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0F2942] text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Trocar</span>
              </button>
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#D91B23] text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Apagar</span>
              </button>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 py-2">
            <button
              type="button"
              disabled={processing}
              onClick={() => cameraInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-1.5 min-h-[84px] px-3 rounded-xl border border-dashed border-[#0F2942]/40 bg-[#0F2942]/[0.03] hover:bg-[#0F2942]/[0.07] text-[#0F2942] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Camera className="w-6 h-6" />
              <span>{processing ? 'Comprimindo...' : 'Câmera'}</span>
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => galleryInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-1.5 min-h-[84px] px-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <ImagePlus className="w-6 h-6" />
              <span>Galeria</span>
            </button>
          </div>
        )}

        {error && (
          <p className="text-xs font-medium text-[#D91B23]">{error}</p>
        )}
      </div>
    </div>
  );
}
