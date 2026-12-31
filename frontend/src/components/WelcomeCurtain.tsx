import { useEffect } from "react";

export const WELCOME_DURATION_MS = 1600;

interface WelcomeCurtainProps {
  name: string;
  onComplete: () => void;
}

/**
 * Full-screen ClassDesk post-login greeting:
 * First name rises letter-by-letter over Cherry Cola ambient blobs,
 * then an expanding circular wipe reveals the warm workspace canvas.
 */
export function WelcomeCurtain({ name, onComplete }: WelcomeCurtainProps) {
  const first = name.trim().split(/\s+/)[0] || "back";
  const letters = Array.from(first);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(
      onComplete,
      reduced ? 180 : WELCOME_DURATION_MS
    );
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      onClick={onComplete}
      className="fixed inset-0 z-[100] cursor-pointer overflow-hidden bg-[#540012]"
    >
      <span aria-hidden="true" className="bbm-blob bbm-blob-a" />
      <span aria-hidden="true" className="bbm-blob bbm-blob-b" />
      <span aria-hidden="true" className="bbm-blob bbm-blob-c" />

      <div className="relative h-full overflow-hidden">
        <div className="bbm-welcome-out flex min-h-full flex-col justify-end px-6 pb-[16vh] sm:justify-center sm:px-[8vw] sm:pb-0">
          <p className="bbm-welcome-line mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#FFE7EA]/80">
            ClassDesk · Academic Workspace
          </p>
          <h1
            role="status"
            aria-label={`Welcome ${first}`}
            className="font-semibold leading-none tracking-[-0.04em]"
          >
            <span
              aria-hidden="true"
              className="bbm-welcome-line block font-display text-[#FFE7EA]/90"
              style={{ fontSize: "clamp(38px, 6.2vw, 84px)" }}
            >
              Welcome,
            </span>
            <span
              aria-hidden="true"
              className="-mx-[0.08em] block overflow-hidden whitespace-nowrap px-[0.08em] pb-[0.24em] pt-[0.06em] text-white"
              style={{
                fontSize: `min(${Math.floor(136 / Math.max(letters.length, 5))}vw, 192px)`,
              }}
            >
              {letters.map((letter, idx) => (
                <span
                  key={`${letter}-${idx}`}
                  className="glacier-welcome-letter"
                  style={{ animationDelay: `${0.16 + idx * 0.055}s` }}
                >
                  {letter}
                </span>
              ))}
            </span>
          </h1>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="bbm-welcome-fill-auto pointer-events-none absolute inset-0 bg-[#FAF8F5]"
      />
    </div>
  );
}
