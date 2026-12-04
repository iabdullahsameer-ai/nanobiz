type LogoProps = {
  /** "onDark": white pan + lime diamond. "onLight": night pan + purple diamond. */
  tone?: "onDark" | "onLight";
  className?: string;
  title?: string;
};

export function LogoMark({ tone = "onLight", className, title }: LogoProps) {
  const pan = tone === "onDark" ? "#FFFFFF" : "#2B1A6B";
  const diamond = tone === "onDark" ? "#C6F432" : "#5B2EE5";
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path
        d="M18 52 C18 106 102 106 102 52"
        fill="none"
        stroke={pan}
        strokeWidth={11}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M60 12 L76 28 L60 44 L44 28 Z" fill={diamond} />
    </svg>
  );
}
