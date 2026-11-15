import Link from 'next/link';

export const metadata = { title: 'Privacy policy · VOYAGE' };
export default function Page() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6 text-[15px] leading-relaxed">
      <h1 className="text-3xl font-bold">Privacy policy</h1>
      <p>Last updated: 15 November 2026.</p>
      <p>VOYAGE is a private tool used by one person. This page explains what it does with Google data.</p>
      <h2 className="text-xl font-semibold">What it accesses</h2>
      <p>When the user connects Gmail, VOYAGE asks Google for permission to (1) send emails that the user writes and presses Send on, and (2) read mail so it can show replies to those application emails. It also reads the Gmail address of the connected account.</p>
      <h2 className="text-xl font-semibold">What it does with it</h2>
      <p>Sent emails and matched replies are stored in the app&apos;s private database so the user can see his history. The Google sign-in token is stored encrypted. Nothing is sold, shared with third parties, used for advertising, or used to train AI models. No person other than the user reads his mail through this app.</p>
      <p>VOYAGE&apos;s use of information received from Google APIs follows the Google API Services User Data Policy, including the Limited Use requirements.</p>
      <h2 className="text-xl font-semibold">Control and deletion</h2>
      <p>The user can disconnect Gmail inside the app at any time, which deletes the stored token, and can also remove access at myaccount.google.com/permissions. He can ask for his stored data to be deleted by emailing the contact below.</p>
      <p>Contact: warrenfernandes400@gmail.com</p>
      <p className="pt-4 text-sm text-neutral-500"><Link className="underline" href="/about">About</Link> · <Link className="underline" href="/privacy">Privacy policy</Link> · <Link className="underline" href="/terms">Terms of service</Link></p>
    </main>
  );
}
