import Link from "next/link";

export default function TermsPage() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-12 sm:px-6">
      <Link href="/" className="text-sm font-medium text-emerald-800 hover:underline">← AGRI360 PLATEAU</Link>
      <h1 className="mt-8 text-3xl font-semibold">Terms of use</h1>
      <p className="mt-2 text-sm text-amber-800">Implementation draft — requires approval by the platform operator and qualified counsel before launch.</p>
      <p className="mt-6 leading-7 text-zinc-700">AGRI360 PLATEAU is a software platform in development. Features may be incomplete, unavailable or changed. Registration does not guarantee identity, provider, product, service or government verification unless the platform displays a completed review.</p>
      <h2 className="mt-8 text-xl font-semibold">Accounts and information</h2>
      <p className="mt-3 leading-7 text-zinc-700">Use an account you are authorized to control, provide accurate information, protect your credentials and promptly report suspected unauthorized access. Do not upload personal or official records unless you have authority and a lawful purpose to do so.</p>
      <h2 className="mt-8 text-xl font-semibold">AI and agricultural information</h2>
      <p className="mt-3 leading-7 text-zinc-700">AI-generated crop assessments and assistant responses may be incomplete or incorrect. They are informational only, not a confirmed diagnosis, laboratory result, pesticide prescription, financial guarantee or substitute for qualified local advice. Verify high-impact decisions with an appropriate expert.</p>
      <h2 className="mt-8 text-xl font-semibold">Market and provider interactions</h2>
      <p className="mt-3 leading-7 text-zinc-700">Listings, prices, capacity and provider details are supplied by users unless explicitly verified. The platform does not hold payment, guarantee a transaction or independently confirm a service unless a separate feature and agreement say otherwise. Users should agree terms directly and exercise appropriate care.</p>
      <h2 className="mt-8 text-xl font-semibold">Availability and conduct</h2>
      <p className="mt-3 leading-7 text-zinc-700">Do not misuse the service, bypass access controls, upload unlawful content or interfere with other users. The operator may restrict access for security, legal or operational reasons in accordance with final approved terms.</p>
      <p className="mt-8 border-t border-zinc-200 pt-5 text-sm text-zinc-500">These draft terms do not establish the platform operator&apos;s legal identity, liability allocation, dispute forum or consumer-rights disclosures. Those details require owner and counsel approval before launch.</p>
    </main>
  );
}
