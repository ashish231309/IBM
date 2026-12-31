# Testing Shortgrain on the live test site

Test the app at **https://ashish231309.github.io/IBM/**. You do not need to install anything. Work through the checklist in section 3. Each check says what to do and what you should see. Write down anything that differs and send it back with the template at the end.

## 1. Before you start

- **Use a current build.** The site is rebuilt on each push to the branch `arena/2cfef88f-ibm`. Each build runs the unit tests before it publishes. The latest run is listed at https://github.com/ashish231309/IBM/actions. A green run means the site matches the last push. A red run means the site has not changed.
- **Each browser keeps its own data.** Data saved on the live site stays in that browser, for that address. Data from another copy of the app is not shared with it.
- **Use a fresh tab after each new build.** If a page looks old, hard-reload it (Ctrl+Shift+R, or Cmd+Shift+R on a Mac).
- **Use a real AI key only if you want to test AI.** Use a key with a low spending limit. The app sends the key to the provider you choose and nowhere else. Section 3E explains the AI checks.

## 2. Test data

Download from the Google Drive folder "Shortgrain test data" (`https://drive.google.com/drive/folders/1jP9jNYFpEImcrt73zyW__SGhgWyTK9uH`):

- `resumes-70-synthetic.zip`: 70 fake resumes, for batch testing
- `jobs-5-synthetic.zip`: 5 fake job descriptions

Unzip them on your computer. The data is synthetic, so do not use its labels to judge accuracy.

## 3. Checklist

Tick each line. "Expected" is what a correct app does. Unless a line says otherwise, every step starts at the live site address above.

### A. Start, roles and the passphrase

- [ ] **A1 Landing.** Open the site. The text above the fold says what Shortgrain is, who it is for, why it matters and the next step.
- [ ] **A2 Role pop-up.** Click "I'm hiring". A passphrase pop-up appears. The landing page does not show it.
- [ ] **A3 Close with ×.** Close the pop-up with the × at the top right. You stay in recruiter mode and the lock is off. Reload the workspace: the question returns. It never appears on the landing page.
- [ ] **A4 Lock.** In Settings, turn on the passphrase lock with 8 or more characters. Reload. The lock screen appears. A wrong passphrase is refused. The right one opens the data.
- [ ] **A5 Forgotten passphrase.** There is no recovery. Do not test this on data you need.

### B. Recruiter mode

- [ ] **B1 Job.** Paste a job description (use one from `jobs-5-synthetic.zip`) and click "Analyse job". Must-have and nice-to-have skills appear as chips. Add and remove a chip. The ranking updates.
- [ ] **B2 Upload.** Upload about 10 resumes from the zip. A file with no readable text is listed as failed, with the reason.
- [ ] **B3 Ranking.** Candidates are sorted by score. Blind mode is on by default: names and filenames are hidden and labels such as "Candidate A" appear.
- [ ] **B4 Hard filter.** In Customise, turn on the hard filter. Candidates missing a must-have move to the end and are marked "Filtered".
- [ ] **B5 Detail.** Open a candidate. You see the score breakdown, matched skills, missing must-haves and "Where each match was found". Each matched skill shows the resume line it came from. A skill with no line is not listed as matched.
- [ ] **B6 Compare.** Select two candidates and open the comparison page. The differences are written as plain sentences.
- [ ] **B7 Bias check.** Click "Run bias check". The result states whether the largest score gap between groups is 2 or less.
- [ ] **B8 Export.** Click "Export CSV" and "Export JSON". Open each file. In blind mode, neither file has names or filenames.
- [ ] **B9 Remove all.** "Remove all resumes" clears the batch after a confirmation.

### C. Match skills by meaning (optional, off by default)

- [ ] **C1 Switch.** In Settings, turn on "Match skills by meaning". Rank a batch.
- [ ] **C2 Loading.** A message says the model is loading. The first load downloads about 28 MB of runtime from the site, plus the model file from Hugging Face. Note how long it takes.
- [ ] **C3 Success path.** If the model loads, some matches show "(by meaning)" with a source line. Read each one. Write down any match you would reject.
- [ ] **C4 Failure path.** If the model cannot load (for example, Hugging Face is blocked on your network), a message says meaning matching is unavailable and keyword matching is used. The ranking must still appear.
- [ ] **C5 Off again.** Turn the switch off. Only keyword matches remain, with no "(by meaning)" labels.
- [ ] **C6 Speed.** Note how long a 10-resume and a 70-resume batch take with the switch on and off. Large batches may feel slow, because the model runs on the page.

### D. Candidate mode

- [ ] **D1 Readiness.** Paste or upload your resume and open the candidate tools. You see ten readiness checks, each marked Pass or Fix with a reason.
- [ ] **D2 Job match.** Save a job description. A match score, tips and interview questions appear.
- [ ] **D3 Builder.** Open the resume builder and click "Start from my saved resume". The fields fill in. Edit a field and check the preview updates.
- [ ] **D4 Include switches.** Turn off the summary, skills, certifications, one role and one education entry. The preview drops each one. Turn them back on. The text you typed is still there.
- [ ] **D5 Download.** Download the PDF and the DOCX. Open each. The PDF is one page. The contents match the switches, and nothing from a switched-off section appears.
- [ ] **D6 Length warning.** Add a very long role. A warning appears before download if it will not fit on one page.

### E. AI features (needs your own provider key)

Use an OpenAI-compatible provider. The default base URL is `https://api.openai.com/v1`. Some providers block requests made from a web page. If AI calls fail in every case, that is a provider limit, not an app bug. Write it down.

- [ ] **E1 Key needs the lock.** With the lock off, go to Settings and try to save an API key. You are told to turn on the lock first.
- [ ] **E2 Save key.** With the lock on, paste your key, keep or change the base URL, turn on "Use AI tips", and save.
- [ ] **E3 Key storage.** Lock the data, reload the page, and open the browser's storage viewer for this site. The key must not appear in plain text.
- [ ] **E4 AI import.** In the builder, click "Start from my saved resume". With AI on, a message says how many skills AI found. Any skill that is not in your resume text is dropped and counted.
- [ ] **E5 Suggest rewrite.** Click "Suggest rewrite" for one line. A card shows the original and the rewrite, and says that every number and skill in the rewrite also appears in the original.
- [ ] **E6 Accept and keep.** "Use this line" changes the line in the editor. "Keep my line" closes the card and changes nothing.
- [ ] **E7 Blocked rewrite.** Ask for rewrites on several lines. If the provider adds a number or skill that is not in the original line, the app shows "Rewrite not shown" with the reason, and the text itself is not shown. Note whether this happened. A provider may never invent a fact, and that is a result too.
- [ ] **E8 Provider down.** In Settings, change the base URL to `https://example.invalid/v1` and save. Try an AI action. A clear message appears, the rule-based result is used, and nothing crashes. Change the URL back afterwards.
- [ ] **E9 Counts.** Settings shows local counts: rewrites shown, blocked, and fallbacks. The counts change as you test.
- [ ] **E10 Lock off clears the key.** Turn the lock off. Check Settings: the key is gone and AI is off. Then delete the key at your provider.

### F. Motion and performance

- [ ] **F1 Smooth scroll and hover.** Scroll a long page. It should scroll smoothly. Hover over buttons and cards to see the effects.
- [ ] **F2 Reduced motion.** Turn on "reduce motion" in your operating system and reload. Smooth scrolling and most animations should stop.
- [ ] **F3 Lightweight start.** Open the browser's network panel and reload the landing page. No Hugging Face request should appear until you turn on meaning matching.

### G. Privacy

- [ ] **G1 Network.** Use the app without AI and without meaning matching. The network panel shows only requests to `ashish231309.github.io`.
- [ ] **G2 AI requests.** With AI on, the only extra requests go to the provider you entered.
- [ ] **G3 Privacy page.** Open `#/privacy` on the site. Check that it matches what you saw in G1 and G2.

### H. Deployed build

- [ ] **H1 Latest build.** The latest run on the Actions page is green, and its commit is the one you expect.
- [ ] **H2 Errors.** Open the browser console on the landing page and go through A1 to B3. No red errors appear, apart from the expected failure in C4.
- [ ] **H3 Deep links.** Open `#/settings` and `#/privacy` directly in a new tab. Both pages load.

## 4. Known limits to expect

- The meaning model has not been run yet. Section C is the first real test of it.
- The 0.85 similarity threshold is a starting value. Judge the matches in C3 yourself.
- Vectors are kept in memory only, so meaning matching recalculates after each reload.
- The AI checks on numbers and dictionary skills do not cover every fact in a line.
- Some AI providers block browser requests. That shows up as failed AI calls, and the app falls back to rules.

## 5. Reporting a problem

Send one line per problem:

```
Check: (for example, C4)
Browser and version:
Site build (Actions run or commit, if you know it):
What I did:
What I expected:
What happened:
Screenshot or console error (optional):
```
