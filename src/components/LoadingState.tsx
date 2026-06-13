interface LoadingStateProps {
  label?: string;
  className?: string;
}

/**
 * Centered loading placeholder — replaces repeated
 * `<div className="p-12 text-center text-muted-foreground">Loading...</div>` blocks.
 */
export function LoadingState({ label = "Loading...", className = "p-12" }: LoadingStateProps) {
  return (
    <div className={`${className} text-center text-muted-foreground`}>
      {label}
    </div>
  );
}
