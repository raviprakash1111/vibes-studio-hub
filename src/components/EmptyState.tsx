import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  className?: string;
}

/**
 * Centered empty-state placeholder — replaces repeated
 * "No data yet" div patterns across route files.
 */
export function EmptyState({ icon: Icon, title, subtitle, className = "p-12" }: EmptyStateProps) {
  return (
    <div className={`${className} text-center space-y-2`}>
      {Icon && <Icon className="w-10 h-10 mx-auto text-muted-foreground/40" />}
      <p className="text-muted-foreground font-medium">{title}</p>
      {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
