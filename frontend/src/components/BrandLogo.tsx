import { useId } from "react";

interface BrandMarkProps {
  size?: number;
  variant?: "light" | "dark";
  className?: string;
}

/**
 * Custom ClassDesk emblem:
 * Architectural Cherry-Cola Desk/Ledger 'C' cradling a rising attendance check ribbon.
 */
export function BrandMark({
  size = 40,
  variant = "light",
  className = "",
}: BrandMarkProps) {
  const uid = useId().replace(/:/g, "");
  const deskGradId = `cd-desk-${uid}`;
  const checkGradId = `cd-check-${uid}`;

  const isDarkSurface = variant === "dark";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient
          id={deskGradId}
          x1="8"
          y1="9"
          x2="38"
          y2="39"
          gradientUnits="userSpaceOnUse"
        >
          {isDarkSurface ? (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#FFE7EA" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#540012" />
              <stop offset="100%" stopColor="#2B010B" />
            </>
          )}
        </linearGradient>

        <linearGradient
          id={checkGradId}
          x1="19"
          y1="28"
          x2="40"
          y2="13"
          gradientUnits="userSpaceOnUse"
        >
          {isDarkSurface ? (
            <>
              <stop offset="0%" stopColor="#D4193C" />
              <stop offset="100%" stopColor="#FF6B7A" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#8F001A" />
              <stop offset="55%" stopColor="#D4193C" />
              <stop offset="100%" stopColor="#FF6B7A" />
            </>
          )}
        </linearGradient>
      </defs>

      {/* Architectural Scholar Desk & Ledger Frame (C) */}
      <path
        d="M32.5 9H17.5C11.7 9 8 12.9 8 18.6V29.4C8 35.1 11.7 39 17.5 39H39.5C40.05 39 40.5 38.55 40.5 38V34.5C40.5 33.95 40.05 33.5 39.5 33.5H17.8C14.9 33.5 13.5 31.8 13.5 29V19C13.5 16.2 14.9 14.5 17.8 14.5H29.8L32.5 9Z"
        fill={`url(#${deskGradId})`}
      />

      {/* Rising Attendance Check Ribbon */}
      <path
        d="M19.5 22.5L25.4 28.4L39.6 13.6"
        stroke={`url(#${checkGradId})`}
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface BrandLogoProps {
  name?: string;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  variant?: "light" | "dark";
}

export function BrandLogo({
  name = "ClassDesk",
  subtitle,
  size = "md",
  variant = "light",
}: BrandLogoProps) {
  const iconSize = size === "sm" ? 32 : size === "lg" ? 42 : 36;
  const titleSize =
    size === "sm"
      ? "text-[17px]"
      : size === "lg"
      ? "text-[21px]"
      : "text-[19px]";
  const isDark = variant === "dark";

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <BrandMark size={iconSize} variant={variant} />
      <div className="min-w-0">
        <p
          className={`truncate font-display ${titleSize} font-bold leading-none tracking-[-0.025em] ${
            isDark ? "text-white" : "text-[#2B010B]"
          }`}
        >
          {name}
        </p>
        {subtitle && (
          <p
            className={`mt-1 truncate text-[10.5px] font-semibold uppercase tracking-[0.14em] ${
              isDark ? "text-[#FF6B7A]" : "text-[#8F001A]"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
