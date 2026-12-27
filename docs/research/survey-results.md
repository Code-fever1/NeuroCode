# Survey results (n = 17)

Source: NeuroCode SRS v1.9, section 1.1. Google Form, November 2026. The form was shared by the team with classmates and contacts. Collection stopped at 17 responses so the Phase 1 document could use this sample. It is a convenience sample, not a random or representative one. Nine of the 17 respondents were student developers.

Closed questions are counts out of 17. Percentages in the SRS are count ÷ 17, rounded to the nearest percent, so a set of shares may not add to 100%. Questions that allowed more than one answer can add up to more than 100%. Interviews and observation sessions were not conducted. No interview findings are recorded here.

The live form split the original combined privacy question into Q12 (concern) and Q13 (preferred AI option), so the instrument has 16 items (Q1 to Q16), not the 15 in the earlier plan.

## Who answered (Q1 to Q3)

| Question      | Answer                     | Count | Share of 17 |
| ------------- | -------------------------- | ----- | ----------- |
| Q1 Role       | Student developer          | 9     | 53%         |
| Q1 Role       | Professional developer     | 4     | 24%         |
| Q1 Role       | QA / tester                | 1     | 6%          |
| Q1 Role       | Team lead / instructor     | 1     | 6%          |
| Q1 Role       | Other (software engineer)  | 1     | 6%          |
| Q1 Role       | Other (solution architect) | 1     | 6%          |
| Q1 Role       | Freelancer                 | 0     | 0%          |
| Q2 Experience | Less than 1 year           | 4     | 24%         |
| Q2 Experience | 1 to 2 years               | 5     | 29%         |
| Q2 Experience | 3 to 5 years               | 5     | 29%         |
| Q2 Experience | More than 5 years          | 3     | 18%         |

Q3 (more than one answer allowed): React/Next.js 8 of 17 (47%), mobile apps 6 (35%), other web frameworks 5 (29%), REST APIs 3 (18%), desktop/Electron 2 (12%). Write-ins: Node.js (1), Test Fintech Services (1), Java (2), Core backend (1), Backend services and APIs (1). These figures should not be added into a single total. Only 3 of 17 respondents build REST APIs, so the sample under-represents the API audience Phase 1 is built for.

## Current testing practice (Q4, Q5, Q6, Q8)

Q4, more than one answer allowed (SRS Figure 3):

| Method                                | Count | Share |
| ------------------------------------- | ----- | ----- |
| Manual clicking in the browser        | 12    | 71%   |
| Unit tests                            | 11    | 65%   |
| Manual requests in Postman or similar | 9     | 53%   |
| Automated end-to-end tests            | 6     | 35%   |
| Automated API tests                   | 4     | 24%   |
| No structured testing                 | 2     | 12%   |

Q5, how often each kind of case is tested (SRS Table 9):

| Case                      | Never | Rarely | Sometimes | Often | Always | Often or always |
| ------------------------- | ----- | ------ | --------- | ----- | ------ | --------------- |
| Invalid / negative inputs | 1     | 0      | 3         | 8     | 5      | 13 (76%)        |
| Boundary values           | 1     | 1      | 1         | 8     | 6      | 14 (82%)        |
| Regression after a change | 1     | 2      | 5         | 6     | 3      | 9 (53%)         |
| Navigation between pages  | 2     | 2      | 4         | 2     | 7      | 9 (53%)         |

These self-reported frequencies are more optimistic than the informal discussions recorded while writing the proposal. The SRS does not treat Q5 as an observed measure of practice, and it does not treat the informal notes as disproved.

Q6, planning time for one feature: 9 of 17 (53%) spend less than 15 minutes, 2 (12%) do not plan, 3 spend 15 to 30 minutes, 2 spend 30 to 60 minutes, nobody chose 1 to 2 hours, and 1 spends more than 2 hours. Together, 11 of 17 (65%) either do not plan or plan for under 15 minutes.

Q8, who usually finds the bugs: 12 of 17 (71%) find them themselves during development, 2 said a supervisor or client finds them in a demo, and 1 each said a teammate, end users after release, or automated tests. The 17 answers add up to 17.

## Barriers (Q7)

Up to three answers (SRS Figure 4):

| Barrier                              | Count | Share |
| ------------------------------------ | ----- | ----- |
| Time pressure                        | 11    | 65%   |
| Not sure what to test                | 7     | 41%   |
| Tool set-up effort                   | 5     | 29%   |
| Writing test scripts is hard         | 4     | 24%   |
| No QA person in the team             | 4     | 24%   |
| Testing tools are outside the editor | 3     | 18%   |
| Flaky tests                          | 0     | 0%    |

## AI tools, trust, and privacy (Q9, Q10, Q12, Q13, Q14)

Q9: 3 of 17 said no, 6 chose ChatGPT or similar chat tools, nobody chose GitHub Copilot, and 8 chose Other. The Other write-ins included Claude (mentioned twice), Claude Code, ChatGPT, Playwright, Jira, DeepSeek (for writing a script), Cloud, and non-answers (NA, No Comments). The SRS does not force those write-ins into one total.

Q10, trust in AI-written tests without review (1 = not at all, 5 = completely; SRS Figure 5): scores 1 to 5 received 0, 3, 6, 5, and 3 responses. Median 3. Nobody chose 1.

Q12, concern about sending code or structure to a cloud AI service: scores 1 to 5 received 1, 2, 7, 4, and 3 responses. Median 3.

Q13, preferred AI option (SRS Figure 6): cloud model 7 of 17 (41%), local model 5 (29%), not sure 4 (24%), send only structure and no source code 1 (6%).

Q14, where to run and view tests: inside VS Code 11 of 17 (65%), no preference 5 (29%), a separate web dashboard 1, only in CI 0.

## Usefulness of planned features (Q11)

Ratings from 1 (not useful) to 5 (essential). SRS Figure 7 and Table 10.

| Feature                      | 1   | 2   | 3   | 4   | 5   | Rated 4 or 5 | Median |
| ---------------------------- | --- | --- | --- | --- | --- | ------------ | ------ |
| Exportable QA report         | 1   | 1   | 1   | 8   | 6   | 14 (82%)     | 4      |
| Review and edit cases        | 1   | 1   | 2   | 5   | 8   | 13 (76%)     | 4      |
| Regression suggestions       | 1   | 1   | 2   | 7   | 6   | 13 (76%)     | 4      |
| One-click execution          | 1   | 2   | 3   | 2   | 9   | 11 (65%)     | 5      |
| AI test suggestions          | 1   | 1   | 4   | 4   | 7   | 11 (65%)     | 4      |
| Screenshots / traces         | 1   | 2   | 3   | 4   | 7   | 11 (65%)     | 4      |
| Plain-language bug summaries | 1   | 2   | 3   | 5   | 6   | 11 (65%)     | 4      |
| Rerun failed tests           | 1   | 2   | 4   | 2   | 8   | 10 (59%)     | 4      |
| Automatic project scan       | 1   | 1   | 6   | 3   | 6   | 9 (53%)      | 4      |

Every feature was rated 4 or 5 by at least 9 of 17 people. The SRS does not rank these as a final priority list.

## Pilot interest (Q15) and open comments (Q16)

Q15 (SRS Figure 8): 5 of 17 (29%) would join a pilot, 3 (18%) would try the extension but not as part of a pilot, 7 (41%) said maybe, and 2 (12%) said no. That is 8 of 17 who said yes in some form, plus 7 who might. Nobody has been contacted from this form for the SRS.

Q16, nine people answered the optional question about a recent bug that reached a demo, client, or user. Answers that described a problem mentioned front-end bugs, a regression issue, an invalid-date form bug (the respondent suggested unit testing), a login bug missed because of too little negative testing, and invalid search results. The other answers were non-answers such as "No issues" or "NA". Those non-answers are not counted as evidence for or against late bugs.

## What the SRS kept because of this

No backlog items were added or removed. The results are used as a check on decisions already made:

- Human review stays. Trust without review has median 3, and review/edit was rated 4 or 5 by 13 of 17.
- Run and view tests inside VS Code. 11 of 17 prefer this. Nobody chose only CI. One person preferred a separate web dashboard.
- One-click execution had the most "essential" ratings (9 of 17) and the only median of 5. Rerun of failed tests was rated 5 by 8 of 17.
- The exportable report was rated 4 or 5 by 14 of 17. Screenshots/traces and plain-language summaries were each rated 4 or 5 by 11 of 17.
- Negative and boundary categories stay in the generator, unit cases first. Regression suggestions were rated 4 or 5 by 13 of 17.
- Both a cloud model and a local model stay. Preferences were split (cloud 7, local 5, not sure 4, structure only 1) and concern had median 3.

## Questionnaire and interview guide

The questions are SRS Table 11 (Q1 to Q16) and Table 12 (I1 to I10). The interview guide is included in the SRS for completeness. Those interviews have not been conducted, so this folder does not contain interview notes.
