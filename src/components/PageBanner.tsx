import type { LucideIcon } from "lucide-react";

interface PageBannerProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
}

/**
 * Reusable gradient banner header used at the top of major pages.
 * Replaces the repeated rounded-2xl gradient div pattern.
 */
export function PageBanner({ icon: Icon, title, subtitle }: PageBannerProps) {
  return (
    <div
      className="rounded-2xl p-6 text-white"
      style={{ background: "var(--gradient-vibes)" }}
    >
      <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
        <Icon className="w-6 h-6 animate-pulse" />
        {title}
      </h1>
      <p className="opacity-90 mt-1">{subtitle}</p>
    </div>
  );
}
