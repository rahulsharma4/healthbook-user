export function Loader({ label = "Loading...", size = "md", className = "" }) {
  const sizes = {
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-6 w-6",
  };
  return (
    <div className={["flex items-center gap-2 text-sm text-slate-600", className].join(" ").trim()}>
      <span className={["inline-block animate-spin rounded-full border-2 border-slate-200 border-t-blue-600", sizes[size] || sizes.md].join(" ")} />
      {label ? <span>{label}</span> : null}
    </div>
  );
}

