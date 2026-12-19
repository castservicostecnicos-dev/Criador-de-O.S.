interface CompanyLogoProps {
  nome: string;
  subtitulo?: string;
  logoUrl?: string | null;
  primaryColor?: string;
  compact?: boolean;
  showSubtitle?: boolean;
}

export function CompanyLogo({
  nome,
  subtitulo = '',
  logoUrl = null,
  primaryColor = '#D91B23',
  compact = false,
  showSubtitle = true,
}: CompanyLogoProps) {
  const isDefaultAlvo = !logoUrl && nome.trim().toUpperCase() === 'ALVO';

  if (logoUrl) {
    return (
      <div className="flex items-center gap-2.5 min-w-0 select-none">
        <div
          className={`shrink-0 rounded-lg bg-white/95 flex items-center justify-center overflow-hidden p-1 ${
            compact ? 'h-9 w-9' : 'h-14 max-w-[140px] px-2'
          }`}
        >
          <img
            src={logoUrl}
            alt={`Logo ${nome}`}
            className="max-h-full max-w-full object-contain"
            referrerPolicy="no-referrer"
          />
        </div>
        <div className="flex flex-col leading-none min-w-0">
          <span
            className={`font-display font-extrabold tracking-tight text-white truncate ${
              compact ? 'text-[20px]' : 'text-[28px]'
            }`}
          >
            {nome}
          </span>
          {showSubtitle && subtitulo && (
            <span
              className={`font-semibold tracking-[0.14em] text-slate-300 uppercase truncate ${
                compact ? 'text-[8px] mt-0.5' : 'text-[10px] mt-1'
              }`}
            >
              {subtitulo}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col leading-none select-none min-w-0">
      <div className="flex items-center gap-1.5 min-w-0">
        {isDefaultAlvo ? (
          <span
            className={`font-display font-extrabold tracking-tight text-white whitespace-nowrap ${
              compact ? 'text-[26px]' : 'text-[36px]'
            }`}
          >
            ALV<span style={{ color: primaryColor }}>O</span>
          </span>
        ) : (
          <span
            className={`font-display font-extrabold tracking-tight text-white truncate ${
              compact ? 'text-[22px]' : 'text-[32px]'
            }`}
          >
            {nome}
          </span>
        )}
        {!compact && isDefaultAlvo && (
          <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
            <circle cx="14" cy="14" r="10.5" fill="none" stroke={primaryColor} strokeWidth="2.8" />
            <circle cx="14" cy="14" r="5.5" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />
            <circle cx="14" cy="14" r="2.2" fill={primaryColor} />
          </svg>
        )}
      </div>
      {showSubtitle && subtitulo && (
        <span
          className={`font-semibold tracking-[0.14em] text-slate-300 uppercase truncate ${
            compact ? 'text-[8px] mt-0.5' : 'text-[10.5px] mt-1'
          }`}
        >
          {subtitulo}
        </span>
      )}
    </div>
  );
}
