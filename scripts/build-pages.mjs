import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, process.argv[2] ?? 'dist');
const mockName = /^mock-(?:0[1-9]|[1-9][0-9]+)\.json$/;
const keyName = /^mock-(?:0[1-9]|[1-9][0-9]+)-answer-key\.json$/;
const readJson = async (path) => JSON.parse(await readFile(join(root, path), 'utf8'));
const sourceFiles = await readdir(join(root, 'json'));
const markdownFiles = new Set(await readdir(join(root, 'markdown')));
const mockFiles = sourceFiles.filter((name) => mockName.test(name));
assert(mockFiles.length, 'No mock papers found in json/.');

const keys = new Map();
for (const file of ['UGC-NET-JRF_English_Answer_Key.json', ...sourceFiles.filter((name) => keyName.test(name)).map((name) => `json/${name}`)]) {
  const key = await readJson(file);
  assert(key.schema_version === '1.0' && Array.isArray(key.mocks), `${file}: invalid answer-key format.`);
  for (const entry of key.mocks) {
    assert(!keys.has(entry.mock_id), `${file}: duplicate answer key for ${entry.mock_id}.`);
    keys.set(entry.mock_id, entry);
  }
}

function validate(paper, key, id) {
  assert(paper.id === id && paper.schema_version === '1.0' && paper.subject_code === '030' && paper.language === 'en' && paper.title, `${id}: invalid mock metadata.`);
  assert(paper.duration_minutes === 180 && paper.maximum_marks === 300, `${id}: expected 180 minutes and 300 marks.`);
  assert.deepEqual(paper.scoring, { correct: 2, incorrect: 0, unanswered: 0 }, `${id}: invalid marking scheme.`);
  assert(key, `${id}: add an answer key before publishing this mock.`);
  assert(paper.sections?.length === 2 && key.sections?.length === 2, `${id}: expected two papers in the mock and its key.`);
  const stimuli = new Set(paper.stimuli.map((item) => item.id));
  assert(stimuli.size === paper.stimuli.length, `${id}: duplicate stimulus IDs.`);
  for (const item of paper.stimuli) {
    assert(item.id && item.title, `${id}: each stimulus needs an ID and title.`);
    if (item.type === 'table') {
      assert(item.columns?.length && item.rows?.length && item.rows.every((row) => row.length === item.columns.length), `${id}: invalid stimulus table ${item.id}.`);
    } else {
      assert(['prose', 'poem'].includes(item.type) && typeof item.text === 'string' && item.text.trim(), `${id}: invalid stimulus text ${item.id}.`);
    }
  }

  for (const [index, count] of [50, 100].entries()) {
    const sectionId = `paper-${index + 1}`;
    const section = paper.sections[index];
    const answers = key.sections.find((item) => item.id === sectionId)?.answers;
    assert(section.id === sectionId && section.title && section.question_count === count && section.questions?.length === count && section.max_marks === count * 2, `${id}: invalid ${sectionId} layout.`);
    assert(answers?.length === count, `${id}: incomplete answer key for ${sectionId}.`);
    const answersById = new Map(answers.map((answer) => [answer.question_id, answer]));

    for (const [offset, question] of section.questions.entries()) {
      const number = offset + 1;
      const questionId = `${id}-${sectionId}-q${String(number).padStart(3, '0')}`;
      assert(question.id === questionId && question.number === number && question.stem, `${questionId}: invalid ID, number or stem.`);
      assert(!question.stimulus_id || stimuli.has(question.stimulus_id), `${questionId}: missing stimulus.`);
      for (const block of question.blocks ?? []) {
        assert(['labeled_list', 'matching_lists'].includes(block.type), `${questionId}: unsupported question block.`);
        const lists = block.type === 'labeled_list' ? [block.items] : [block.left, block.right];
        assert(lists.every((list) => Array.isArray(list) && list.length && list.every((item) => item.label && item.text)), `${questionId}: invalid labels or items.`);
      }
      assert.deepEqual(question.options.map((option) => option.id).sort(), ['o1', 'o2', 'o3', 'o4'], `${questionId}: invalid option IDs.`);
      assert.deepEqual(question.options.map((option) => option.label).sort(), ['A', 'B', 'C', 'D'], `${questionId}: invalid option labels.`);
      assert(question.options.every((option) => typeof option.text === 'string' && option.text.trim()), `${questionId}: empty option.`);
      const answer = answersById.get(questionId);
      const correct = question.options.find((option) => option.id === answer?.correct_option_id);
      assert(correct && answer.number === number && correct.label === answer.correct_label && correct.text === answer.correct_text, `${questionId}: answer key does not match the options.`);
    }
  }
}

const mocks = [];
const assets = [];
for (const file of mockFiles.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
  const id = file.slice(0, -5);
  const paper = await readJson(`json/${file}`);
  const key = keys.get(id);
  validate(paper, key, id);
  const questionJson = JSON.stringify(paper);
  const answerJson = JSON.stringify(key);
  const revision = createHash('sha256').update(questionJson).update(answerJson).digest('hex').slice(0, 16);
  const questions = `data/${id}-${revision}.json`;
  const answers = `data/${id}-${revision}-key.json`;
  const markdown = markdownFiles.has(`${id}.md`) ? `papers/${id}.md` : null;
  mocks.push({ id, title: paper.title, revision, questions, answers, markdown });
  assets.push([questions, questionJson], [answers, answerJson]);
  if (markdown) assets.push([markdown, await readFile(join(root, 'markdown', `${id}.md`))]);
}

assets.push(['data/mocks.json', JSON.stringify(mocks)]);
await mkdir(output, { recursive: true });
for (const name of ['index.html', 'styles.css', 'app.js', 'exam.js']) {
  await copyFile(join(root, 'site', name), join(output, name));
}
for (const [file, contents] of assets) {
  const destination = join(output, file);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, contents);
}
console.log(`Built ${mocks.length} validated mocks (${mocks.length * 150} questions) in ${output}`);
