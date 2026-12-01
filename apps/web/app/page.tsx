import Link from "next/link";
import { ArrowRight, Bot, HeartPulse, Package, Sprout, Store, Truck } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#fbfcf8] text-zinc-900">
      <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-[#fbfcf8]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-emerald-950">
            <Sprout className="size-6 text-emerald-700" />
            <span>AGRI360 <span className="text-emerald-700">PLATEAU</span></span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-zinc-600 sm:flex" aria-label="Main navigation">
            <a href="#about" className="hover:text-emerald-800">About</a>
            <a href="#solutions" className="hover:text-emerald-800">Solutions</a>
            <a href="#how-it-works" className="hover:text-emerald-800">How it works</a>
            <a href="#stakeholders" className="hover:text-emerald-800">Who it serves</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-50">Log in</Link>
            <Link href="/register" className="rounded-lg bg-emerald-800 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-900">Get started</Link>
          </div>
        </div>
        <nav className="flex gap-4 overflow-x-auto border-t border-emerald-950/5 px-4 py-2 text-xs text-zinc-600 sm:hidden" aria-label="Mobile navigation">
          <a href="#about">About</a><a href="#solutions">Solutions</a><a href="#how-it-works">How it works</a><a href="#stakeholders">Stakeholders</a>
        </nav>
      </header>

      <section className="relative overflow-hidden bg-[#12392c] text-white">
        <div className="pointer-events-none absolute -right-20 -top-32 size-[32rem] rounded-full border border-emerald-100/20" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-32">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-100/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-emerald-100">
              <span className="size-2 rounded-full bg-lime-300" /> An agricultural technology platform for Plateau State
            </p>
            <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Transforming agriculture through intelligence and innovation.</h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-emerald-50/80 sm:text-lg">
              AGRI360 PLATEAU connects farmers, buyers, agricultural experts, storage facilities, logistics providers and authorized public administrators through one digital agricultural ecosystem.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className="inline-flex items-center gap-2 rounded-lg bg-lime-300 px-5 py-3 text-sm font-semibold text-emerald-950 hover:bg-lime-200">Get started <ArrowRight className="size-4" /></Link>
              <a href="#solutions" className="rounded-lg border border-white/25 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Explore solutions</a>
            </div>
            <p className="mt-5 text-xs text-emerald-100/60">AI assessments are indicative and are not confirmed laboratory diagnoses.</p>
          </div>
          <div className="mx-auto w-full max-w-lg rounded-[2rem] border border-white/15 bg-gradient-to-br from-emerald-700/70 to-[#102c23] p-5 shadow-2xl">
            <div className="flex aspect-square flex-col justify-between rounded-[1.5rem] border border-white/10 bg-[#0f3026]/70 p-5 sm:p-7">
              <div><p className="text-xs uppercase tracking-[0.2em] text-lime-200/80">Connected ecosystem</p><p className="mt-2 text-lg font-medium">From farm to market</p></div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ["AI crop support", HeartPulse],
                  ["Harvest records", Sprout],
                  ["Buyer access", Store],
                  ["Storage & transport", Truck],
                ].map(([label, Icon]) => (
                  <div key={label as string} className="rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4">
                    <Icon className="size-5 text-lime-200" />
                    <p className="mt-3 text-xs leading-5 text-white/80">{label as string}</p>
                  </div>
                ))}
              </div>
              <p className="border-t border-white/10 pt-4 text-xs text-white/55">Plateau State, Nigeria · Data-informed tools</p>
            </div>
          </div>
        </div>
      </section>

      <section id="about" className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[0.75fr_1.25fr] lg:py-20">
        <div><p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">About the platform</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">Practical tools across the agricultural journey.</h2></div>
        <div className="space-y-4 text-sm leading-7 text-zinc-600 sm:text-base">
          <p>AGRI360 PLATEAU is being developed to help participants keep useful agricultural records, seek informed support, find market connections and discover registered storage and transport services.</p>
          <p>The platform combines role-based workflows, Supabase-backed records and carefully bounded AI assistance. It does not claim government partnership, verified agricultural outcomes, live service availability or adoption figures.</p>
        </div>
      </section>

      <section id="solutions" className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl"><p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">Platform solutions</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">Tools for each step of the agricultural workflow.</h2><p className="mt-3 text-zinc-600">Availability depends on account role, database records and external service configuration.</p></div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["AI FarmDoctor", "Review crop photographs with an AI assessment that communicates uncertainty and encourages expert confirmation.", "/farmdoctor", HeartPulse],
              ["Smart Harvest Management", "Organize farm and crop records, expected harvest dates, and completed harvest information.", "/harvests", Sprout],
              ["SmartFarm Marketplace", "Let farmers publish produce listings and buyers discover available products and contact sellers.", "/marketplace", Store],
              ["Storage Finder", "Discover registered storage facilities and submit reservation requests when actual availability is listed.", "/storage", Package],
              ["Logistics Finder", "Connect with registered logistics providers and submit transport requests without invented routes or prices.", "/logistics", Truck],
              ["AI Farming Assistant", "Ask agricultural questions and receive cautious general guidance through a saved conversation.", "/assistant", Bot],
            ].map(([title, description, href, Icon]) => (
              <Link key={title as string} href={href as string} className="group rounded-2xl border border-zinc-200 bg-[#fdfefb] p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
                <span className="inline-flex size-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800"><Icon className="size-5" /></span>
                <h3 className="mt-4 font-semibold">{title as string}</h3>
                <p className="mt-2 min-h-12 text-sm leading-6 text-zinc-600">{description as string}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-emerald-800">Explore <ArrowRight className="size-4 transition group-hover:translate-x-1" /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">How it works</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight">A shared platform, with permissions suited to each role.</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-4">
          {[
            ["01", "Create an account", "Choose a role and complete account setup. Privileged access requires separate authorization."],
            ["02", "Record activity", "Farmers can register farms, crops and harvest records in their private workspace."],
            ["03", "Connect services", "Browse available listings and registered providers, then send enquiries or requests."],
            ["04", "Review information", "Experts and authorized administrators use scoped case and platform records."],
          ].map(([number, title, description]) => <li key={number} className="rounded-2xl bg-emerald-50/70 p-5"><span className="text-sm font-semibold text-emerald-700">{number}</span><h3 className="mt-3 font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-zinc-600">{description}</p></li>)}
        </ol>
      </section>

      <section id="stakeholders" className="bg-[#f0f5ef] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl"><p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">Who it serves</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">Different roles. Connected workflows.</h2></div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Farmers", "Manage farms, crops and harvests; request diagnosis help; reach buyers and registered services."],
              ["Buyers", "Browse active produce listings, send enquiries and follow orders."],
              ["Agricultural experts", "Review assigned diagnosis cases and contribute professional assessments."],
              ["Service providers", "Register storage or transport services and manage requests."],
              ["Government administrators", "Review authorized platform records, verification requests and aggregate analytics."],
            ].map(([title, description]) => <article key={title} className="rounded-xl border border-emerald-900/10 bg-white p-4"><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-zinc-600">{description}</p></article>)}
          </div>
          <p className="mt-5 text-xs text-zinc-500">The platform describes intended capabilities, not measured regional impact or official endorsement.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="rounded-3xl bg-emerald-900 px-6 py-10 text-white sm:px-10 lg:flex lg:items-center lg:justify-between">
          <div><h2 className="text-2xl font-semibold">Join the AGRI360 PLATEAU ecosystem</h2><p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50/75">Create an account to access features for your role. Some services require verification or external configuration.</p></div>
          <Link href="/register" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-lime-300 px-5 py-3 text-sm font-semibold text-emerald-950 hover:bg-lime-200 lg:mt-0">Create account <ArrowRight className="size-4" /></Link>
        </div>
      </section>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 text-sm text-zinc-500 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div><p className="font-semibold text-emerald-900">AGRI360 PLATEAU</p><p className="mt-1 text-xs">Empowering Farmers. Protecting Harvests. Transforming Agriculture.</p></div>
          <nav className="flex flex-wrap gap-4" aria-label="Footer navigation"><Link href="/privacy" className="hover:text-emerald-800">Privacy</Link><Link href="/terms" className="hover:text-emerald-800">Terms</Link><Link href="/login" className="hover:text-emerald-800">Log in</Link><Link href="/register" className="hover:text-emerald-800">Get started</Link></nav>
          <p className="text-xs">No contact or partnership claims are published without confirmation.</p>
        </div>
      </footer>
    </main>
  );
}
