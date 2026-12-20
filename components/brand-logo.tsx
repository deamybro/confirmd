export function ConfirmdMark({
  className = "h-8 w-8",
}: {
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="cf-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#122441" />
          <stop offset="55%" stopColor="#0A1426" />
          <stop offset="100%" stopColor="#061A20" />
        </linearGradient>
        <radialGradient id="cf-glow" cx="85%" cy="18%" r="65%">
          <stop offset="0%" stopColor="#10E59B" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#10E59B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cf-mint" x1="22" y1="36" x2="50" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#34F5B0" />
        </linearGradient>
      </defs>

      <rect width="64" height="64" rx="16" fill="url(#cf-bg)" />
      <rect width="64" height="64" rx="16" fill="url(#cf-glow)" />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="15.25"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1.5"
      />

      {/* Geometric open "C" ring */}
      <path
        d="M41.2 21.8A15.5 15.5 0 1 0 41.2 44.2"
        stroke="#FFFFFF"
        strokeWidth="5.8"
        strokeLinecap="round"
      />

      {/* Subtle gap halo so the signal-mint tick layers cleanly over the C opening */}
      <path
        d="M24.2 33.4L30.4 39.6L47.8 20.6"
        stroke="#0A1426"
        strokeWidth="9.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Signal-mint verification tick breaking cleanly upward-right */}
      <path
        d="M24.2 33.4L30.4 39.6L47.8 20.6"
        stroke="url(#cf-mint)"
        strokeWidth="5.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ConfirmdLogo({
  label,
  sublabel,
  dark = false,
  size = "md",
  hideSublabelOnMobile = false,
}: {
  label?: string;
  sublabel?: string;
  dark?: boolean;
  size?: "sm" | "md" | "lg";
  hideSublabelOnMobile?: boolean;
}) {
  const markSize =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-10 w-10" : "h-9 w-9";
  const textSize =
    size === "sm" ? "text-sm" : size === "lg" ? "text-lg" : "text-[15px]";

  return (
    <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
      <ConfirmdMark className={`${markSize} shrink-0 drop-shadow-sm`} />
      <div className="min-w-0 leading-tight">
        <p
          className={`truncate font-extrabold tracking-[-0.03em] ${textSize} ${
            dark ? "text-white" : "text-[#0A1120]"
          }`}
        >
          {label?.trim() || (
            <>
              Confirmd
              <span className={dark ? "text-[#34F5B0]" : "text-[#00875A]"}>.</span>
            </>
          )}
        </p>
        {sublabel ? (
          <p
            className={`truncate text-[11px] font-medium ${
              hideSublabelOnMobile ? "hidden sm:block " : ""
            }${dark ? "text-slate-300/80" : "text-[var(--text-muted)]"}`}
          >
            {sublabel}
          </p>
        ) : null}
      </div>
    </div>
  );
}
