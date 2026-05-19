import { twMerge } from "tailwind-merge";

export function Button({
  children,
  type = "button",
  onClick,
  disabled,
  loading,
  loadingText,
  variant = "primary",
  size = "md",
  fullWidth = true,
  className = "",
  leftIcon,
  rightIcon,
  iconOnly = false,
}) {
  const base =
    "inline-flex items-center justify-center rounded-xl font-semibold transition-[transform,box-shadow,colors,opacity] duration-200 ease-out focus:outline-none focus:ring-4 cursor-pointer select-none active:scale-[0.98] disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100";
  const sizes = {
    sm: iconOnly ? "h-9 w-9 text-sm" : "h-9 px-3 text-sm",
    md: iconOnly ? "h-10 w-10 text-sm" : "h-10 px-4 text-sm",
    lg: iconOnly ? "h-11 w-11 text-sm" : "h-11 px-5 text-sm",
  };
  const variants = {
    primary: "btn-premium focus:ring-violet-100 disabled:opacity-60",
    secondary: "bg-white text-slate-900 border border-slate-200 hover:bg-slate-50 focus:ring-slate-100 disabled:opacity-60",
    outline: "bg-white text-slate-900 border border-slate-200 hover:bg-slate-50 focus:ring-slate-100 disabled:opacity-60",
    subtle: "bg-slate-100 text-slate-800 hover:bg-slate-200 focus:ring-slate-100 disabled:opacity-60",
    danger: "bg-hb-danger text-white hover:opacity-95 focus:ring-hb-danger-subtle disabled:opacity-60",
    ghost: "btn-ghost",
    link: "btn-link",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={twMerge(
        base,
        sizes[size] || sizes.md,
        variants[variant] || variants.primary,
        fullWidth ? "w-full" : "",
        className
      )}
    >
      {loading ? (
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          {loadingText !== null && loadingText !== "" ? (
            <span>{loadingText || "Please wait..."}</span>
          ) : null}
        </span>
      ) : (
        <span className="inline-flex items-center gap-2">
          {leftIcon ? <span className="shrink-0">{leftIcon}</span> : null}
          {!iconOnly ? <span>{children}</span> : null}
          {rightIcon ? <span className="shrink-0">{rightIcon}</span> : null}
        </span>
      )}
    </button>
  );
}

