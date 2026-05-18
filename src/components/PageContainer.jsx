export function PageContainer({ children, className = "", size = "xl" }) {
  const widths = {
    sm: "max-w-3xl",
    md: "max-w-5xl",
    /** Default: full width of shell main — consistent across dashboard pages */
    xl: "max-w-none",
  };
  return (
    <div className={["mx-auto w-full", widths[size] || widths.xl, className].join(" ").trim()}>
      {children}
    </div>
  );
}

