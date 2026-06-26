import { SystemBar } from "./SystemBar";

export function PageHeader({
  title,
  subtitle,
  kicker = "library",
}: {
  title: string;
  subtitle?: string;
  kicker?: React.ReactNode;
}) {
  return (
    <header className="px-8 pt-10 pb-6 border-b border-border">
      <div className="flex items-center justify-between gap-4">
        <div className="text-[10px] uppercase tracking-[0.3em] text-fg-dim">
          {kicker}
        </div>
        <SystemBar />
      </div>
      <div className="mt-2 flex items-baseline gap-4">
        <h1 className="text-3xl font-mono font-bold text-fg truncate">
          {title}
        </h1>
        {subtitle && (
          <span className="text-fg-muted text-xs font-mono shrink-0">
            {subtitle}
          </span>
        )}
      </div>
    </header>
  );
}
