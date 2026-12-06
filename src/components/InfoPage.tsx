export function InfoPage({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-3xl font-extrabold text-white">{title}</h1>
      {intro && <p className="mt-3 text-gray-300">{intro}</p>}
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-gray-300 [&_h2]:mb-2 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_section]:rounded-2xl [&_section]:border [&_section]:border-line [&_section]:bg-panel [&_section]:p-5">
        {children}
      </div>
    </main>
  );
}
