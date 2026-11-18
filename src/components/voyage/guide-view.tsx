'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { GettingStarted } from './getting-started';

// Plain-language manual. Static text: every statement here describes how VOYAGE behaves today.
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="font-bold underline">{children}</Link>;
const Sec = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => <section id={id} className="v-card scroll-mt-20 space-y-3 p-5 text-[15px] leading-relaxed"><h2 className="text-2xl">{title}</h2>{children}</section>;
const H = ({ children }: { children: React.ReactNode }) => <h3 className="pt-1 text-lg">{children}</h3>;
const UL = ({ children }: { children: React.ReactNode }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
const Note = ({ children }: { children: React.ReactNode }) => <p className="rounded-2xl bg-[#eef7fb] p-3 text-sm">{children}</p>;
const SECTIONS: [string, string][] = [['start', 'Start here'], ['setup', 'Setup: what you can change'], ['templates', 'Your message templates'], ['contacts', 'Finding contacts'], ['contacting', 'Contacting a company'], ['calls', 'Phone numbers and calls'], ['tasks', 'Tasks'], ['network', 'People you know'], ['status', 'Statuses and the Today page'], ['help', 'If something goes wrong']];

export function GuideView() {
  useEffect(() => { const h = window.location.hash.slice(1); if (h) setTimeout(() => document.getElementById(h)?.scrollIntoView(), 100); }, []);
  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-6">
      <div><h1 className="text-4xl">How to use VOYAGE</h1><p className="mt-1 text-[#4c7a94]">Short and simple. Nothing here sends anything by itself.</p></div>
      <GettingStarted where="guide" />
      <nav aria-label="Sections" className="v-card p-4"><p className="text-sm font-bold">Jump to</p><ul className="mt-2 flex flex-wrap gap-2">{SECTIONS.map(([id, t]) => <li key={id}><a href={`#${id}`} className="inline-flex min-h-11 items-center rounded-full bg-[#eaf7fd] px-4 text-sm font-bold">{t}</a></li>)}</ul></nav>

      <Sec id="start" title="Start here">
        <p>VOYAGE helps you apply to shipping companies as a Second Officer. It keeps your list of companies, helps you find the right person, writes the email from your template, and reminds you when to follow up.</p>
        <Note><b>You are always in control.</b> VOYAGE never sends anything by itself. You read the email, change any word you like, press Send, and then confirm.</Note>
        <H>The tabs</H>
        <UL><li><b>Today</b>: the one thing to do next, anything waiting for you, and your progress.</li><li><b>Tasks</b>: your to-do list with deadlines.</li><li><b>Companies</b>: your list. Open a company to research it, find a contact, then email or call.</li><li><b>Network</b>: people you know who may hear of a job.</li><li><b>Setup</b>: things you change once in a while (CV, preferences, templates, Gmail).</li><li><b>Guide</b>: this page. The <b>?</b> button at the top of a phone screen also opens it.</li></UL>
        <p>The checklist above tells you what to do first. Each line is a link to the place where you do it. Items tick themselves when the app can see you have done them. The two with a circle you can tap are for you to tick yourself.</p>
      </Sec>

      <Sec id="setup" title="Setup: what you can change">
        <p>Open <A href="/voyage/setup">Setup</A>. Each box below saves on its own button.</p>
        <UL>
          <li><b>CV</b> (<A href="/voyage/setup#cv">open</A>): upload one CV. The same file is attached to every email. If you replace it, emails already sent keep a record of the version they carried.</li>
          <li><b>Job preferences</b> (<A href="/voyage/setup#preferences">open</A>): minimum pay, contract length, leave ratio, trading area, vessel age, companies to avoid and locations to avoid (for example the Gulf). When you save, every company is checked again and marked as meeting, failing or not yet known.</li>
          <li><b>Message templates</b> (<A href="/voyage/setup#templates">open</A>): the words of your emails and LinkedIn message. See the next section.</li>
          <li><b>Gmail</b> (<A href="/voyage/setup#gmail">open</A>): connect once. Emails go out from your own Gmail, and replies are picked up from it.</li>
          <li><b>Hunter</b> (<A href="/voyage/setup#services">open</A>): optional. It finds and checks company email addresses. It has limited credits.</li>
          <li><b>VOYAGE password</b> (<A href="/voyage/setup#password">open</A>): the lock for this part of the app. Use &quot;Lock VOYAGE&quot; to lock it again.</li>
        </UL>
      </Sec>

      <Sec id="templates" title="Your message templates">
        <p>Every email is your template, word for word. The app only fills in the parts in curly brackets. Nothing else changes, so you can trust what goes out.</p>
        <H>The five templates</H>
        <UL><li><b>First email</b>: the first line, <code>Subject: ...</code>, is the subject. Everything below it is the email.</li><li><b>Follow-up 1</b> (about day 7) and <b>Follow-up 2</b> (about day 21).</li><li><b>Quarterly reminder</b>.</li><li><b>LinkedIn message</b>: keep it under 300 characters.</li></UL>
        <H>The parts that get filled in</H>
        <UL><li><b>{'{Name}'}</b>: the contact&apos;s first name, or &quot;Crewing Team&quot; if you did not pick a person.</li><li><b>{'{Company}'}</b>: the company name.</li><li><b>{'{Anglo-Eastern}'}</b>: becomes &quot;Anglo-Eastern&quot;, or &quot;your company&quot; when you write to Anglo-Eastern itself.</li><li><b>{'{Company line}'}</b>: one warm sentence about the company (first email only). The app writes it from facts found in its research and shows you which fact and source it used. If it finds nothing solid, it writes a plain line that says nothing about the company. Use &quot;Write a different company line&quot; for another one, or edit it by hand.</li></UL>
        <H>What you can change</H>
        <UL><li>Any wording: your experience numbers, skills, availability, the signature, the phone number.</li><li>Delete a line you do not want. Keep the curly-bracket parts where you want the company details to appear.</li><li>&quot;Restore the original&quot; brings back the starting wording for that template.</li></UL>
        <Note>Changes apply to <b>new</b> drafts. A draft you already opened keeps its old words. You can edit every draft before sending as well. The app will not send while a <code>{'{curly bracket}'}</code> is still in the text.</Note>
      </Sec>

      <Sec id="contacts" title="Finding contacts">
        <p>Open a company from <A href="/voyage/companies">Companies</A> and go to step 2, <b>Find a contact</b>.</p>
        <UL>
          <li><b>Search the company website</b>: reads the company&apos;s own contact, careers and crewing pages and keeps only the emails and phone numbers that are actually written there. Each one gets a label: <b>Seafarer recruitment</b> or <b>Not recruitment</b>, and <b>India</b>, <b>Outside India</b> or <b>Office unknown</b>. Open <b>How do we know?</b> to see the exact words and the page. If nothing says what it is for, it stays &quot;unknown&quot;. The best ones are listed first.</li>
          <li><b>Hunter</b>: asks Hunter for public email addresses at the company&apos;s domain. It needs the Hunter key and uses credits.</li>
          <li><b>LinkedIn</b>: you do this yourself. In step 3, open the LinkedIn tab. VOYAGE writes the message and gives you a search link. You send it on LinkedIn, then press &quot;I sent this on LinkedIn&quot;. VOYAGE never logs in to LinkedIn.</li>
          <li><b>Add by hand</b>: type a name, position, email, phone and LinkedIn link yourself. If you are sure it is the Indian officer recruitment desk, say so in the last box.</li>
          <li><b>Your word beats the label.</b> Press &quot;This is the Indian officer recruitment desk&quot; or &quot;Not useful&quot; on any contact. When you log a call and you spoke to someone, you can tick that it was the recruitment desk. &quot;Undo my choice&quot; goes back to the automatic label.</li>
        </UL>
        <H>How much to trust an email address</H>
        <UL><li><b>verified</b>: checked and confirmed.</li><li><b>reported by a source</b>: found somewhere, not checked.</li><li><b>unverified</b>: typed in by you, not checked.</li><li><b>GUESSED</b>: made up from a pattern. The app will <b>not</b> let you send to it until you confirm it.</li></UL>
        <p>Press <b>Verify (Hunter)</b> to check an address, or <b>I have confirmed it</b> if you know it is right. Nothing is ever invented: if the app finds nobody, it says so.</p>
        <Note>Some big ship managers only take applications through a careers page, not by email. Check the company&apos;s website for a careers or crew page before you email.</Note>
      </Sec>

      <Sec id="contacting" title="Contacting a company">
        <H>1. Pick a company</H>
        <p>Your list is in <A href="/voyage/companies">Companies</A> as a table, with a Board view if you prefer. &quot;Find more companies&quot; shows everything it found as one list. Tick the ones you want and press Add selected, or Dismiss selected. Dismiss can be undone right away.</p>
        <H>2. Check the fit</H>
        <p>On the company page, step 1 has <b>Research this company</b>. It collects sourced facts about pay, safety, stability and welfare, and compares them with your preferences. Where a fact is missing, it says &quot;unknown&quot; and does not guess.</p>
        <H>3. Email or call</H>
        <UL>
          <li>Step 3 on the company page, <b>Reach out</b>. Choose a contact, then <b>First email</b>.</li>
          <li>The draft is your template with the company details filled in. Edit anything you like.</li>
          <li>The yellow box lists anything to fix. Your CV is attached automatically.</li>
          <li>Press <b>Send</b>. A window shows who it goes to, the subject, the attachment and your Gmail address. Press <b>Yes, send</b> to send, or <b>Cancel, go back</b>.</li>
          <li>You cannot send without a CV, a connected Gmail, a valid address, or while a <code>{'{curly bracket}'}</code> is left in the text. The screen tells you which one is missing.</li>
          <li>After sending, the company moves to <b>Contacted</b>, and the app shows how many emails you have sent in the last 24 hours. A few a day, to the right people, is better than a big batch.</li>
        </UL>
        <H>4. Follow-ups</H>
        <p>Follow-ups are due <b>7 days</b> and <b>21 days</b> after the first email, then about every <b>3 months</b> (quarterly). They appear on <A href="/voyage">Today</A>. The app prepares the draft in the same email thread. You check it and press Send. After the second follow-up with no reply, the company moves to <b>Quarterly re-touch</b> by itself.</p>
        <H>5. Replies</H>
        <p>When Today opens, or when you press <b>Check replies and dates</b>, VOYAGE looks at your Gmail. A reply that clearly belongs to one of your emails moves the company to <b>Replied</b>. If it is not sure, it puts the message under &quot;Waiting for you&quot; so you decide. You can also record a phone call, WhatsApp or interview with <b>Record a call</b> in step 3.</p>
        <H>Stop or park a company</H>
        <p>On the company page, the <b>...</b> button has <b>Stop follow-ups</b>, <b>Deprioritised</b> and <b>Previously approached</b>.</p>
      </Sec>

      <Sec id="calls" title="Phone numbers and calls">
        <UL>
          <li>At the top of step 2 on a company page is the <b>company phone</b> (switchboard or crewing desk). Each person can also have a phone or WhatsApp number.</li>
          <li><b>Search the company website</b> and <b>Hunter</b> may find numbers. Anything found by search is marked &quot;not confirmed&quot;. Check it before you call.</li>
          <li>&quot;Where to look for a phone number&quot; gives search links. Only add numbers you can see for yourself, with the country code (for example +91) so the WhatsApp button works.</li>
          <li>Step 3 has a <b>Call</b> tab. Tap <b>Call</b> to open your phone&apos;s dialler, then save what happened: <b>Spoke to someone</b>, <b>No answer</b> (or left a message) or <b>Wrong or dead number</b>. A call-back date is optional and adds a task.</li>
          <li>A logged call starts the Day 7 and Day 21 follow-up reminders, just like a first email. VOYAGE never dials or sends anything for you.</li>
        </UL>
      </Sec>

      <Sec id="tasks" title="Tasks">
        <UL>
          <li><A href="/voyage/tasks">Tasks</A> is your to-do list. Every task can have a deadline and a link to the place where the work is done. Tap the task to go there.</li>
          <li><b>Suggested</b> tasks come from your real records, such as a follow-up that is due or a company with no contact. Nothing joins your list until you press <b>Add to my list</b>. Change the deadline first if you like, or Dismiss.</li>
          <li>Tasks made from suggestions tick themselves when the work is done. Your own tasks you tick yourself.</li>
          <li>Overdue and due-today tasks show on <b>Today</b>, and the number shows on the Tasks tab.</li>
        </UL>
      </Sec>

      <Sec id="network" title="People you know">
        <UL>
          <li><A href="/voyage/network">Network</A> is for people you know who might hear of a Second Officer job: ex-shipmates, seniors, batchmates, crewing contacts, friends and family.</li>
          <li>Use <b>Paste a list</b> to add many names at once, then add phone numbers later.</li>
          <li>The message wording is in Setup, under Message templates. <b>WhatsApp with message</b> opens WhatsApp with it typed in. You press Send yourself, then press <b>I have messaged them</b>.</li>
          <li>Link a person to a company on your list and that company is marked as a warm approach, with their name on the company page.</li>
          <li>Use <b>Next step</b> to add a task with a date. VOYAGE also suggests a check-in about 3 months after your last contact, and a thank-you when someone gives you a lead.</li>
        </UL>
      </Sec>

      <Sec id="status" title="Statuses and the Today page">
        <p>Every company has one status. You can change it yourself at any time, in any order, from the company page. A small message lets you undo it.</p>
        <UL><li><b>New</b>: on your list, not contacted yet.</li><li><b>Contacted</b>: first email sent.</li><li><b>Follow-up 1 / Follow-up 2</b>: those follow-ups sent.</li><li><b>Quarterly re-touch</b>: waiting, with a reminder every three months.</li><li><b>Replied</b>: they wrote back.</li><li><b>Interview</b>: an interview is arranged or done.</li><li><b>Placed</b>: you got the job.</li><li><b>Declined</b>: closed, by them or you.</li></UL>
        <p>Sending an email and receiving a reply move the status for you. Your own change always wins.</p>
        <H>Today</H>
        <UL><li><b>Next best action</b>: the single most useful thing to do now.</li><li><b>Waiting for you</b>: replies to check, follow-ups due, and unsent drafts.</li><li><b>Badges and Captain&apos;s Log</b>: these only record things that really happened.</li></UL>
      </Sec>

      <Sec id="help" title="If something goes wrong">
        <UL>
          <li><b>My email went to spam.</b> Open it, press &quot;Not spam&quot;, and reply to it. Send a few a day, only to checked addresses, and keep the wording plain. Nobody can promise it will reach the inbox. First emails from a new sender are often filtered.</li>
          <li><b>&quot;Cannot send yet&quot;.</b> Read the list on the screen. It is one of: no CV, Gmail not connected, no valid address, a guessed address, or a curly-bracket part still in the text.</li>
          <li><b>Google says the app is not verified.</b> This is normal for a private app. Press <b>Advanced</b>, then continue. It appears once.</li>
          <li><b>Replies are not showing.</b> Go to Setup, Gmail, and press <b>Check for replies now</b>. If it shows an error, connect Gmail again.</li>
          <li><b>The company line is plain (&quot;I would value the opportunity to grow with...&quot;).</b> The research found no solid fact to use. Try <b>Research again</b>, or edit the line yourself.</li>
          <li><b>&quot;Fit unknown: No preferences set&quot;.</b> Fill in your <A href="/voyage/setup#preferences">job preferences</A>.</li>
          <li><b>A draft has the wrong wording.</b> Edit the template in <A href="/voyage/setup#templates">Setup</A>, then open a new draft.</li>
        </UL>
      </Sec>
    </div>
  );
}
