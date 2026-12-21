import { ArrowUpRight, MessagesSquare, PackageOpen, Route } from "lucide-react";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col justify-between gap-12 px-6 py-9 sm:px-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <span className="flex items-center gap-2 text-xl font-bold"><Route /> RescueFlow AI</span>
        <span className="rounded-full border px-4 py-2 font-mono text-xs">01 / Development foundation</span>
      </header>
      <section className="grid items-center gap-10 md:grid-cols-[3fr_2fr]">
        <div>
          <h1 className="text-5xl leading-[1.03] font-semibold tracking-tight sm:text-7xl">A second chance<br/>for failed deliveries.</h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed">RescueFlow AI will help customers correct an address, choose a new slot or switch to prepaid in their own language. Chat and dispatch are still in development.</p>
          <a href="/api/health" className="mt-8 inline-flex items-center gap-4 rounded-full bg-teal-950 px-6 py-3 text-white hover:bg-teal-800">Check app health <ArrowUpRight size={18}/></a>
        </div>
        <div aria-hidden className="relative aspect-[5/4] overflow-hidden rounded-[2rem] bg-[#124942] text-teal-950">
          <svg viewBox="0 0 300 240" className="absolute inset-0 size-full">
            <defs><pattern id="grid" width="15" height="15" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="1" fill="#ffffff33"/></pattern></defs>
            <rect width="300" height="240" fill="url(#grid)"/>
            <path d="M60 170 H190 A25 25 0 0 0 190 120 H110 A25 25 0 0 1 110 70 H240" fill="none" stroke="#d6fc8c" strokeWidth="3" strokeDasharray="6 5"/>
          </svg>
          <PackageOpen className="absolute bottom-[17%] left-[10%] size-[25%] rounded-xl bg-orange-300 p-3"/>
          <MessagesSquare className="absolute top-[17%] right-[10%] size-[25%] rounded-xl bg-[#d6fc8c] p-3"/>
        </div>
      </section>
      <footer className="border-t border-teal-900/20 pt-5 text-sm">Planned languages · English / Hindi / Hinglish / Tamil</footer>
    </main>
  );
}
