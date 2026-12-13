# UGC NET–JRF English mock papers

Six full-length practice papers for English subject code 030, with 900 questions altogether.

| Per mock | Questions | Marks | Time |
|---|---:|---:|---|
| Paper I · General aptitude | 50 | 100 | One shared timer |
| Paper II · English | 100 | 200 | One shared timer |
| Combined sitting | 150 | 300 | 180 minutes |

Award 2 marks for a correct answer and 0 for an incorrect or blank response. Each question has exactly one correct option. The texts and questions were written for these practice mocks. The mix follows the recurring patterns observed in the study guide. For the test layout and marking scheme, see the [NTA information bulletin](https://ugcnet.nta.ac.in/images/information-bulletin-for-ugc-net-june-2025-16042025.pdf#page=13) and the [PYQ study guide](https://chatgpt.com/library?file_id=libfile_c6b426bac2f48191a7b4c8f5591e192f&account_id=personal).

## What’s in the question pack

- `markdown/mock-01.md` through `markdown/mock-06.md` are readable question papers; each has a separate Markdown answer key.
- `json/mock-01.json` through `json/mock-06.json` are UTF-8 exam records. Each file is self-contained. Per-mock answer keys are in `json/mock-XX-answer-key.json`.
- `json/question-paper.schema.json` and `json/answer-key.schema.json` describe the two JSON formats in JSON Schema Draft 2020-12.
- `UGC-NET-JRF_English_Answer_Key.md` and `UGC-NET-JRF_English_Answer_Key.json` contain the combined keys for Mock 01–05. Mock 06 has its own key files beside the question files.

## Question design

Paper I puts a table with five data interpretation items at Q1–5 and a passage with five reading items at Q46–50. Its middle 40 questions cover eight units, five questions each. They include recurring tasks such as coding, number series, categorical logic, Indian logic, research statistics and computing.

In each English paper, the 90 stand-alone questions cover the ten syllabus units and mix direct and applied questions with 12 matching, eight sequence and ten assertion–reason or statement-pair items. Q91–100 are two five-question sets based on an original prose passage and poem. Chronology prompts specify whether to use publication, first performance or birth where relevant.

## Take the mock tests locally

From the repository root, run the following with Node.js 24 and Python 3 installed.

```sh
node scripts/build-pages.mjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Select a mock, read the instructions and start the timer. Use **Save & Next** or **Mark for Review & Next** to record an answer. **Clear Response** removes the saved answer and review mark. Clicking a question number, paper tab or **Previous** discards any unsaved change. At zero the test submits automatically. Results show raw marks by paper and an answer review with explanations where the source key includes them.

Saved attempts and their deadlines stay in the current browser. Reloading or leaving the exam does not stop the timer. Each mock keeps its latest attempt for that version of the question paper and answer key. A retake replaces the saved result after confirmation.

## Publish to GitHub Pages

1. In the repository on GitHub, open **Settings → Pages** and select **GitHub Actions** under **Build and deployment → Source**.
2. Commit the site, workflow and mock data, then push to `main`. From this working copy, the following stages the site files, papers and key used by the build.

   ```sh
   git add -- .github/workflows/pages.yml .gitignore site scripts json markdown UGC-NET-JRF_English_Answer_Key.json README.md
   git commit -m "Add timed UGC NET English mock tests"
   git push origin main
   ```

3. Open **Actions → Publish mock tests** to check the deployment. GitHub lists the live URL under **Settings → Pages**. If the files were already pushed when you enabled Pages, use **Run workflow** under **Publish mock tests**.

The workflow builds and publishes only the site, question papers and JSON grading data. Grading runs in the browser, so visitors to the published site can inspect the answer keys. Reference PDFs and ZIP files are outside the site build.

## Add another mock

1. Add `json/mock-06.json` using the question-paper format and a new mock ID. The build discovers it automatically.
2. Add `json/mock-06-answer-key.json` with the standard `mocks` wrapper, or append the entry to `UGC-NET-JRF_English_Answer_Key.json`. Use one source per mock.
3. Optionally add `markdown/mock-06.md` to display a question-paper download. Run the build and push the new files to `main` to publish them.

## JSON format for website imports

1. Validate each mock against `question-paper.schema.json`. Use `id` to select the mock and `sections` to render the two papers in order. Use a single timer from `duration_minutes`.
2. Render each question’s `stem`, any `blocks`, and the four `options`. For `labeled_list`, render the stored labels with their text. For `matching_lists`, render the two independently labelled lists. Show the selected option by its ID.
3. When a question has `stimulus_id`, look it up in that mock’s `stimuli`. Tables supply `columns` and `rows`. Prose and poems supply `text`. Preserve poem line breaks. Display the shared stimulus with every question that refers to it, including when jumping directly to a question.
4. Validate the companion JSON key against `answer-key.schema.json`. Match `mock_id` to the mock’s `id` and each `question_id` to the question’s `id`. Grade by comparing the saved option `id` with `correct_option_id`. A selected option is unique within its question, so store it with that question’s ID. Key fields such as `rationale` are optional.
5. Load the answer key to grade the submitted attempt. Use the correct option and any `rationale` for review.

The mock IDs and complete question IDs distinguish each item across all six papers. The displayed `number` starts again at 1 in Paper II. Treat `number` and the displayed option label as presentation fields. For Markdown review, use the supplied option order so its letters line up with the readable key.

## References for selected items

- [Oxford Handbook of Charles Dickens chronology](https://academic.oup.com/edited-volume/34631/chapter/295044354)
- [University of North Bengal archive on Rammohun Roy](https://ir.nbu.ac.in/server/api/core/bitstreams/9df371a5-66e0-4bc8-9f27-86dd2ef723f8/content#page=170)
- [First-edition record for The Big Heart](https://openlibrary.org/books/OL18625238M/The_big_heart)
- [Chandalika by Rabindranath Tagore](https://www.ncertbooks.net/textbook/pdf/lekl131.pdf)
