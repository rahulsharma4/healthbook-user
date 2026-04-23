export function Loader({ label = "Loading..." }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-600">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
      <span>{label}</span>
    </div>
  );
}

