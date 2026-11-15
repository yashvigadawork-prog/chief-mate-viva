import Link from 'next/link';

export const metadata = { title: 'Terms of service · VOYAGE' };
export default function Page() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6 text-[15px] leading-relaxed">
      <h1 className="text-3xl font-bold">Terms of service</h1>
      <p>Last updated: 15 November 2026.</p>
      <p>VOYAGE is a private, personal tool provided as is, without warranty, for use by its owner only. It is not offered to the public.</p>
      <p>The user is responsible for every email he chooses to send and for the accuracy of what he writes. The app drafts text only from facts the user supplies and never sends anything on its own.</p>
      <p>Access can be withdrawn at any time. Contact: warrenfernandes400@gmail.com</p>
      <p className="pt-4 text-sm text-neutral-500"><Link className="underline" href="/about">About</Link> · <Link className="underline" href="/privacy">Privacy policy</Link> · <Link className="underline" href="/terms">Terms of service</Link></p>
    </main>
  );
}
