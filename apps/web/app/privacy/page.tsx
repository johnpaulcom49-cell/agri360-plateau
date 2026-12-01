import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-12 sm:px-6">
      <Link href="/" className="text-sm font-medium text-emerald-800 hover:underline">← AGRI360 PLATEAU</Link>
      <h1 className="mt-8 text-3xl font-semibold">Privacy notice</h1>
      <p className="mt-2 text-sm text-amber-800">Implementation draft — not legal advice or a completed Nigeria Data Protection Act compliance assessment.</p>
      <p className="mt-6 leading-7 text-zinc-700">AGRI360 PLATEAU is being developed to support agricultural records and service workflows. Before launch, the project owner must identify the legal entity acting as data controller, confirm a privacy contact, and approve a final notice based on actual hosting, vendors, retention and operational practices.</p>
      <h2 className="mt-8 text-xl font-semibold">Information that may be processed</h2>
      <p className="mt-3 leading-7 text-zinc-700">Depending on features used, records may include account and contact details, role and verification records, farm and crop information, uploaded images or documents, marketplace and service requests, and technical/security logs. Do not enter sensitive personal information or upload government records unless the purpose, authority and safeguards have been confirmed.</p>
      <h2 className="mt-8 text-xl font-semibold">Purposes and service providers</h2>
      <p className="mt-3 leading-7 text-zinc-700">The intended purposes include account access, platform workflows, security, service support and authorized administration. Supabase, hosting providers, Google Maps, Gemini and WhatsApp may process data only if the corresponding integration is configured and used. Their production configuration, data locations, transfer conditions and contracts have not been independently verified here.</p>
      <h2 className="mt-8 text-xl font-semibold">Your choices and requests</h2>
      <p className="mt-3 leading-7 text-zinc-700">The production operator must publish a verified contact for access, correction, deletion, objection and complaint requests; establish response procedures; explain lawful bases and retention periods; and define how account closure, backups and legal holds are handled. These operational commitments remain to be confirmed.</p>
      <h2 className="mt-8 text-xl font-semibold">Security and retention</h2>
      <p className="mt-3 leading-7 text-zinc-700">Access controls and private storage policies are implemented in code, but a live configuration and independent privacy/security assessment have not been verified. Retention and deletion schedules must be adopted before production data is collected.</p>
      <p className="mt-8 border-t border-zinc-200 pt-5 text-sm text-zinc-500">This draft is not proof of compliance with the Nigeria Data Protection Act 2023 or NDPC guidance. Obtain qualified Nigerian privacy advice and replace this draft before public launch.</p>
    </main>
  );
}
