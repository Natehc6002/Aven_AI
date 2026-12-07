import React from "react";

interface AvenLogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
}

export function AvenLogo({
  size = 28,
  showText = true,
  subtitle,
}: AvenLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        <defs>
          <linearGradient
            id="avenLogoGrad"
            x1="8"
            y1="8"
            x2="56"
            y2="56"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <rect
          width="64"
          height="64"
          rx="16"
          className="fill-slate-900 dark:fill-[#0b1120]"
        />
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="14"
          stroke="url(#avenLogoGrad)"
          strokeOpacity="0.45"
          strokeWidth="2.5"
        />
        <path
          d="M32 14L15.5 49H22.8L26.3 40.8H37.7L41.2 49H48.5L32 14ZM28.9 35L32 27.4L35.1 35H28.9Z"
          fill="url(#avenLogoGrad)"
        />
        <circle cx="32" cy="14" r="2.8" fill="#38bdf8" />
      </svg>
      {showText && (
        <div className="flex flex-col leading-none">
          <span className="font-semibold tracking-tight text-sm bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
            AVEN AI
          </span>
          {subtitle && (
            <span className="text-[10px] text-slate-500 mt-0.5">{subtitle}</span>
          )}
        </div>
      )}
    </div>
  );
}
