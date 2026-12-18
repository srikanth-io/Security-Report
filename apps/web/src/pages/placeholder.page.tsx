// Transient placeholder for routes whose dedicated page lands in a later slice.
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="p-8">
      <h1 className="font-display text-3xl font-semibold">{title}</h1>
      <p className="text-muted-foreground mt-2">This screen is on the roadmap. The API is ready behind it.</p>
    </div>
  );
}
