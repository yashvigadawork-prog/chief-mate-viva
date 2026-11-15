import Link from 'next/link';

export const metadata = { title: 'About VOYAGE · VOYAGE' };
export default function Page() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6 text-[15px] leading-relaxed">
      <h1 className="text-3xl font-bold">About VOYAGE</h1>
      <p>VOYAGE is a private job-search tool built for one person, a merchant navy deck officer. It helps him keep a list of shipping companies, write his own application emails, send them from his own Gmail account, and see replies.</p>
      <p>It is not a public service and has one user. Nothing is sent without him pressing Send on a specific email.</p>
      <p>Contact: warrenfernandes400@gmail.com</p>
      <p className="pt-4 text-sm text-neutral-500"><Link className="underline" href="/about">About</Link> · <Link className="underline" href="/privacy">Privacy policy</Link> · <Link className="underline" href="/terms">Terms of service</Link></p>
    </main>
  );
}
