// The examiner model sometimes WRITES its function call as text ("<tools><call:next_question/></tools>") instead of making it, so the exam software never sees it:
// no question arrives, the examiner invents one from memory, and the report cannot mark it. These helpers spot that text and clean it out of the transcript.
// No imports on purpose: the browser uses it and the tests run it.

// Which command the examiner wrote as text (only the two that change the exam), or null.
export const leakedCall = (t: string): 'next_question' | 'end_exam' | null =>
  (t.match(/(?:<call:\s*|function_callname\s*=\s*"?)(next_question|end_exam)\b/)?.[1] as 'next_question' | 'end_exam' | undefined) ?? null;

// The same text with every written-out command removed, including one still being typed (cut off at the end).
export const stripLeak = (t: string) => t
  .replace(/<tools>[\s\S]*?<\/tools>/g, '').replace(/<function_calls>[\s\S]*?<\/function_calls>/g, '')
  .replace(/<call:[^>]*>/g, '').replace(/<function_call[^>]*>/g, '').replace(/<\/?(?:tools|function_calls)>/g, '')
  .replace(/<(?:tools|function_calls|call:|function_call)[\s\S]*$/, '') // a command still arriving, cut off mid-way
  .replace(/(?:\\n\s*)+/g, ' ').replace(/\(No response required\)/gi, '') // 24 Nov: pages of a literal backslash-n, then "(No response required)"
  .replace(/[*\s]*`(?:next_question|end_exam|lookup_material|web_search|tone_check|request_nudge)`[^.\n]*\.?\**/g, '') // ...and a narrated "`next_question` call for Question 1 starts."
  .replace(/[ \t]+\n/g, '\n').replace(/\s+/g, ' ').trim();

// "Next." / "Hm. Next." and nothing else: the examiner told the candidate to move on but asked nothing. A long line is a real question, even without a question mark.
export const bareMoveOn = (t: string) => { const s = stripLeak(t); return !!s && s.split(/\s+/).length <= 6 && /\b(next|move on|moving on)\b/i.test(s) && !s.includes('?'); };
