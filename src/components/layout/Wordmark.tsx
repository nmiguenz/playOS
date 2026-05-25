export function Wordmark() {
  return (
    <h1 className="text-white text-2xl font-bold tracking-tight inline-flex pb-4">
      <span>PlayO</span>
      <span className="relative">
        S
        <span
          className="absolute left-0 top-[1.3em] text-sm font-semibold italic lowercase text-emerald-400 select-none pointer-events-none whitespace-nowrap"
          style={{
            textShadow: "0 0 4px #34d399, 0 0 9px #10b981, 0 0 16px #059669",
          }}
        >
          βeta
        </span>
      </span>
    </h1>
  );
}
