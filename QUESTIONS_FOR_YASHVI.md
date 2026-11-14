# Things the app could not read or sort (for you to review)

Everything else in your folder was read: PDFs by text, picture pages by Apple's text reader (OCR), photos by hand.

## 1. Pages with almost no readable text (83)
These are diagrams, photos, tables drawn as pictures, or blank slides. The app cannot understand a picture. If any page matters for the exam, tell me the document and page and what it shows, and I will add it as a typed note.

- **10. Dock Workers (Safety- Health - Welfare) Regulations- 1990**: pages 15, 44
- **11. CHAIN REGISTER- REGISTER OF LIFTING APPLIANCES and ITEMS OF LOOSE**: pages 35
- **14. CARGO RELATED DOCUMENTS**: pages 44, 54, 56
- **16. HEAVY LIFT OPERATIONS-1**: pages 8, 14, 16-17
- **17. REFRIGERATED CARGOES**: pages 67, 88
- **18. CONTAINERISED CARGO**: pages 93-94, 101, 107, 168-169
- **19. RO-RO SHIPS**: pages 43, 64
- **24. (Grain) The International Code for the Safe Carriage of Grain**: pages 21, 23, 59, 63, 82-83
- **25. THE CODE OF SAFE PRACTICE FOR SHIPS CARRYING TIMBER DECK CARGOES**: pages 13-14, 90
- **484966194-Advanced-Training-for-Oil-Tanker-Cargo-Operations-Model-Course-1-02**: pages 2
- **Bills of Lading**: pages 23
- **CHARTER PARTIES**: pages 25
- **Common Structural Rules (CSR) for Bulk Carriers**: pages 11
- **Compatibility groups and classification codes**: pages 12
- **HIMT adv oil tanker**: pages 44-45, 71, 81, 100-103, 110, 116-117, 126-127, 206-208, 211-212, 215, 230-231, 236, 239-241, 247-248, 264, 269-270, 275, 287-289, 291, 295, 297-298
- **HTW 2-3-1_Model course - Advanced Training for Chemical Tanker Cargo Operations**: pages 2, 288
- **HTW 2-3-3_Model Course - Advanced Training for Liquefied Gas Tanker Cargo Operations**: pages 2
- **International Convention for Safe Containers (CSC)**: pages 33-38
- **Mate-s Receipts**: pages 7-8

## 2. How the 869 unsorted questions were handled (done)
- **148 side remarks switched off** (exam centre names, dates, "he said...", "can't recall"). They are not deleted. Review them in `data/dropped-remarks.txt`; tell me any that are real questions.
- **189 tagged "Off-syllabus"** (load lines, mooring, SOLAS and ISM, OCIMF, fire, welfare and so on). They can be asked, show on the dashboard under "Off-syllabus", and count toward mastery like any topic.
- **About 490 placed in syllabus topics** by new rules for the vague ones (typos like "naptha" and "angle of lol", abbreviations like NOP, SF, LD, COF, and so on).
- **21 still unsorted**, listed in `data/untagged-questions.txt`. They are mostly questions that make no sense alone ("How many types?", "If yes how?") or are unclear (APCS code, "Contains of supplement"). Tell me what they refer to, or whether to drop them.
- Tagging is by keyword rules, so a few questions may sit under a loosely matching topic.

## 3. Syllabus topics with few or no real surveyor questions
Only syllabus-built questions exist for these, so they will feel less like the real exam: 12.2.2 (2 real), 12.3.1 (0), 13.1 (0), 13.2 (1), 14.1.4 (0). Do you have more real questions for them?

## 4. Quality of the question lists
- The two question PDFs are informal recollections. A "question" is one line, so some lines hold several questions and a few lines are fragments ("Nop.", names of surveyors). I removed an obvious list of these but some remain. Say if you want a stricter clean-up.
- 32 questions carry an answer that another candidate wrote down. They are stored as unverified hints and are never used to judge you right or wrong.

## 5. Reading errors
About 550 pages were read by OCR (Apple's text reader): all 303 pages of `HIMT adv oil tanker.pdf` and the picture slides of the other files. OCR can misread words and numbers. If a figure matters (a limit, a percentage, a regulation number), the examiner should be checked against the original page.

## 6. Missing from your material
There is no text of the IMSBC Code, ISGOTT, IMDG Code, SOLAS, MARPOL, the IGC and IBC Codes or the Grain Code supplement, and no definitions of basics such as stowage factor. The examiner will search the web for these and the report will say "Sourced from web". Search gives short snippets from web pages, not the full page text.

## 7. Syllabus photos
The photos cut off at the page edges in a few places. No missing line was guessed. If your syllabus has items I did not transcribe, tell me.

## 8. Decisions still waiting on you
- Listen to the voices at `/voices` and pick the examiner's voice.
