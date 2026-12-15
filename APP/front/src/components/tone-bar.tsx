export function ToneBar({ className = "" }: { className?: string }) {
  return (
    <span className={`flex h-1.5 overflow-hidden rounded-full ${className}`} aria-hidden="true">
      <span className="w-1/2 bg-primary-500" />
      <span className="w-1/2 bg-secondary-500" />
    </span>
  );
}
