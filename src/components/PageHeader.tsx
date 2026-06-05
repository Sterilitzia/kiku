export function PageHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="px-8 pt-10 pb-6 border-b border-border">
      <div className="text-[10px] uppercase tracking-[0.3em] text-fg-dim">
        library
      </div>
      <div className="mt-2 flex items-baseline gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-fg">
          {title}
        </h1>
        {subtitle && (
          <span className="text-fg-muted text-xs">{subtitle}</span>
        )}
      </div>
    </header>
  );
}
