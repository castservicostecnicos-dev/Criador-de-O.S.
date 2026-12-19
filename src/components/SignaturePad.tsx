import { useEffect, useRef, type PointerEvent } from 'react';
import { Eraser } from 'lucide-react';

interface SignaturePadProps {
  title: string;
  subtitle?: string;
  value: string | null;
  onChange: (dataUrl: string | null) => void;
}

export function SignaturePad({ title, subtitle, value, onChange }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const setupCanvasSize = () => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const cssWidth = Math.max(container.clientWidth, 240);
    const cssHeight = 160;

    if (canvas.width === Math.round(cssWidth * dpr) && canvas.height === Math.round(cssHeight * dpr)) {
      return;
    }

    const prevDataUrl = hasStrokeRef.current ? canvas.toDataURL('image/png') : value;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#0F2942';

    if (prevDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, cssWidth, cssHeight);
        hasStrokeRef.current = true;
      };
      img.src = prevDataUrl;
    }
  };

  useEffect(() => {
    setupCanvasSize();
    const onResize = () => setupCanvasSize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincroniza quando o pai limpa a assinatura (ex.: reset do formulário)
  useEffect(() => {
    if (value === null && hasStrokeRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      hasStrokeRef.current = false;
    }
  }, [value]);

  const getPoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    lastPointRef.current = pt;

    ctx.beginPath();
    ctx.fillStyle = '#0F2942';
    ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
    hasStrokeRef.current = true;
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = lastPointRef.current;
    if (!canvas || !ctx || !prev) return;

    const pt = getPoint(e);
    ctx.strokeStyle = '#0F2942';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
    hasStrokeRef.current = true;
  };

  const finishStroke = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    if (hasStrokeRef.current) {
      onChange(canvas.toDataURL('image/png'));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    hasStrokeRef.current = false;
    lastPointRef.current = null;
    drawingRef.current = false;
    onChange(null);
  };

  return (
    <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#0F2942] truncate">{title}</p>
          {subtitle && (
            <p className="text-xs text-slate-600 truncate">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-[#D91B23] hover:bg-[#b3151b] active:scale-[0.98] text-white text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer"
        >
          <Eraser className="w-4 h-4 shrink-0" />
          <span>Apagar</span>
        </button>
      </div>

      <div ref={containerRef} className="relative w-full bg-white">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={finishStroke}
          className="block w-full h-[160px] touch-none cursor-crosshair select-none"
          aria-label={`Área de assinatura: ${title}`}
        />
        {!value && (
          <div className="pointer-events-none absolute inset-x-6 bottom-6 flex flex-col items-center">
            <div className="w-full border-b border-dashed border-slate-300" />
            <span className="mt-1.5 text-xs text-slate-400">
              Assine com o dedo aqui
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
