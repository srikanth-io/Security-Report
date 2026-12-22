/** Six-dot drag grip for a reorderable card. */
export function GripDots() {
  return (
    <span className="grid grid-cols-2 gap-[2px]">
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className="size-[2px] rounded-full bg-current" />
      ))}
    </span>
  );
}
