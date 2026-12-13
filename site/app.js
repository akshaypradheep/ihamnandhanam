import { clock, grade, questionStatus, statuses, timeRemaining } from './exam.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#confirm-dialog');
const memory = new Map();
let storageAvailable = true;
let mocks = [];
let routeVersion = 0;
let session;
let timer;

try {
  const probe = 'net-english:probe';
  localStorage.setItem(probe, '1');
  localStorage.removeItem(probe);
} catch {
  storageAvailable = false;
}

function element(tag, className = '', value = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== '') node.textContent = value;
  return node;
}

function button(text, style, action) {
  const control = element('button', `button ${style}`, text);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

function link(text, style, href) {
  const anchor = element('a', style, text);
  anchor.href = href;
  return anchor;
}

async function fetchJson(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status}).`);
  return response.json();
}

function storageKey(mock) {
  return `net-english:${location.pathname.replace(/index\.html$/, '')}:${mock.id}`;
}

function savedAttempt(mock) {
  const key = storageKey(mock);
  let saved;
  try {
    saved = storageAvailable ? JSON.parse(localStorage.getItem(key)) : memory.get(key);
  } catch {
    return null;
  }
  return saved?.revision === mock.revision ? saved : null;
}

function storeAttempt(mock, attempt) {
  const key = storageKey(mock);
  memory.set(key, attempt);
  if (storageAvailable) {
    try {
      localStorage.setItem(key, JSON.stringify(attempt));
    } catch {
      storageAvailable = false;
      const warning = document.querySelector('#storage-warning');
      if (warning) warning.hidden = false;
    }
  }
}

function practiceName(mock) {
  return `Mock ${mock.id.slice(5)}`;
}

function show(...nodes) {
  app.replaceChildren(...nodes);
  app.setAttribute('aria-busy', 'false');
}

function focusHeading(heading) {
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function infoNote() {
  const note = element('p', 'storage-note', 'Attempts stay in this browser. The clock keeps running if you leave the test.');
  if (!storageAvailable) note.textContent = 'Browser storage is unavailable. Keep this page open to retain your attempt.';
  return note;
}

function renderHome(shouldFocus = false) {
  const hero = element('section', 'hero');
  const introduction = element('div', 'hero-copy');
  const heading = element('h1', '', 'UGC NET English');
  introduction.append(element('p', 'eyebrow', 'NET–JRF PRACTICE'), heading,
    element('p', 'intro', 'Take a full-length mock under exam conditions. Review your score and answers after you submit.'));

  const format = element('div', 'format');
  const formatTitle = element('h2', '', 'Exam format');
  const formatList = element('dl');
  for (const [label, value] of [['Paper I · General aptitude', '50 questions'], ['Paper II · English', '100 questions'], ['Shared timer', '180 minutes']]) {
    const row = element('div', 'format-row');
    row.append(element('dt', '', label), element('dd', '', value));
    formatList.append(row);
  }
  format.append(formatTitle, formatList, element('p', 'format-note', '+2 per correct answer · No negative marking'));
  hero.append(introduction, format);

  const collection = element('section', 'collection');
  const collectionHeading = element('div', 'collection-heading');
  collectionHeading.append(element('h2', '', 'Mock papers'), infoNote());
  const cards = element('div', 'cards');
  for (const mock of mocks) {
    const saved = savedAttempt(mock);
    const done = saved && (saved.submittedAt || !timeRemaining(saved));
    const card = element('article', 'mock-card');
    const top = element('div', 'mock-card-top');
    top.append(element('h3', '', practiceName(mock)));
    if (saved) top.append(element('span', `badge ${done ? 'complete' : 'in-progress'}`, done ? (saved.submittedAt ? 'Submitted' : 'Time expired') : 'In progress'));
    const actions = element('div', 'mock-actions');
    actions.append(link(done ? 'View results' : saved ? 'Resume test' : 'Open mock', 'button primary', `#${mock.id}`));
    actions.firstElementChild.setAttribute('aria-label', `${actions.firstElementChild.textContent} for ${practiceName(mock)}`);
    if (mock.markdown) {
      const download = link('Download paper', 'text-link', new URL(mock.markdown, import.meta.url));
      download.download = `${mock.id}.md`;
      actions.append(download);
    }
    card.append(top, actions);
    cards.append(card);
  }
  collection.append(collectionHeading, cards);
  show(hero, collection);
  if (shouldFocus) focusHeading(heading);
}

function createAttempt(mock, paper) {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    revision: mock.revision,
    startedAt: now,
    deadline: now + paper.duration_minutes * 60_000,
    submittedAt: null,
    expired: false,
    index: 0,
    positions: {},
    responses: {},
    flagged: {},
    visited: { [paper.sections[0].questions[0].id]: true },
  };
}

function renderReady() {
  const { mock, paper } = session;
  const panel = element('section', 'ready panel');
  const heading = element('h1', '', practiceName(mock));
  const instructions = element('ul', 'instructions');
  for (const line of [
    `You have ${paper.duration_minutes} minutes to complete both papers. The test submits automatically when time runs out.`,
    'Select an option, then use Save & Next or Mark for Review & Next to record it. Switching questions through the palette or paper buttons discards unsaved selections.',
    'Each correct answer earns 2 marks. Incorrect and blank answers earn 0 marks.',
  ]) instructions.append(element('li', '', line));
  panel.append(element('p', 'eyebrow', 'EXAM INSTRUCTIONS'), heading, instructions,
    button('Start timed test', 'primary', () => {
      session.attempt = savedAttempt(mock) ?? createAttempt(mock, paper);
      storeAttempt(mock, session.attempt);
      openAttempt(true);
    }), infoNote());
  show(panel);
  focusHeading(heading);
}

function stimulusView(stimulus) {
  const box = element('section', 'stimulus');
  box.append(element('h3', '', stimulus.title));
  if (stimulus.type !== 'table') {
    box.append(element('p', 'preserve-lines', stimulus.text));
    return box;
  }
  const wrapper = element('div', 'table-scroll');
  const table = element('table', 'data-table');
  table.setAttribute('aria-label', stimulus.title);
  const header = table.createTHead().insertRow();
  for (const column of stimulus.columns) {
    const cell = element('th', '', column);
    cell.scope = 'col';
    header.append(cell);
  }
  const body = table.createTBody();
  for (const row of stimulus.rows) {
    const tr = body.insertRow();
    row.forEach((value) => tr.append(element('td', '', String(value))));
  }
  wrapper.append(table);
  box.append(wrapper);
  return box;
}

function contentList(items) {
  const list = element('ul', 'content-list');
  for (const item of items) {
    const row = element('li');
    row.append(element('b', '', item.label), element('span', '', item.text));
    list.append(row);
  }
  return list;
}

function questionContent(question, paper, headingTag) {
  const content = element('div', 'question-content');
  if (question.stimulus_id) content.append(stimulusView(paper.stimuli.find((item) => item.id === question.stimulus_id)));
  const heading = element(headingTag, 'stem preserve-lines', question.stem);
  heading.id = `stem-${question.id}`;
  content.append(heading);
  for (const block of question.blocks ?? []) {
    if (block.type === 'labeled_list') content.append(contentList(block.items));
    if (block.type === 'matching_lists') {
      const lists = element('div', 'matching');
      for (const [title, items] of [['List I', block.left], ['List II', block.right]]) {
        const list = element('div');
        list.append(element('p', 'list-title', title), contentList(items));
        lists.append(list);
      }
      content.append(lists);
    }
  }
  return content;
}

function confirmAction(title, message, label, action) {
  dialog.querySelector('#confirm-title').textContent = title;
  dialog.querySelector('#confirm-message').textContent = message;
  dialog.querySelector('#confirm-action').textContent = label;
  dialog.showModal();
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'confirm') action();
  }, { once: true });
  dialog.returnValue = 'cancel';
}

function renderExam(shouldFocus = false) {
  const { paper, mock, attempt, items } = session;
  const { sectionIndex, question } = items[attempt.index];
  const section = paper.sections[sectionIndex];
  const savedCount = Object.keys(attempt.responses).length;
  const heading = element('h1', '', practiceName(mock));
  const examHeader = element('div', 'exam-header');
  const titleGroup = element('div');
  titleGroup.append(element('p', 'eyebrow', 'UGC NET ENGLISH'), heading);
  const time = element('div', 'time');
  const digits = element('span', 'digits');
  digits.id = 'countdown';
  digits.setAttribute('role', 'timer');
  digits.setAttribute('aria-label', 'Time remaining');
  time.append(element('span', '', 'Time left'), digits);
  examHeader.append(titleGroup, time);

  const papers = element('nav', 'paper-nav');
  papers.setAttribute('aria-label', 'Papers');
  paper.sections.forEach((item, index) => {
    const control = button(item.title, 'paper-tab', () => navigate(attempt.positions[index] ?? session.offsets[index]));
    control.setAttribute('aria-current', index === sectionIndex ? 'true' : 'false');
    papers.append(control);
  });

  const layout = element('div', 'exam-layout');
  const panel = element('section', 'question panel');
  const questionHeader = element('div', 'question-header');
  questionHeader.append(element('p', 'question-number', `Question ${question.number} of ${section.question_count}`), element('span', 'question-weight', '+2 marks'));
  const questionBody = questionContent(question, paper, 'h2');
  const options = element('fieldset', 'options');
  options.append(element('legend', 'visually-hidden', 'Choose one answer'));
  for (const option of question.options) {
    const label = element('label', 'option');
    const input = element('input');
    input.type = 'radio';
    input.name = 'answer';
    input.value = option.id;
    input.checked = attempt.responses[question.id] === option.id;
    label.append(input, element('span', 'option-letter', option.label), element('span', 'preserve-lines', option.text));
    options.append(label);
  }
  const selected = () => options.querySelector('input:checked')?.value;
  const questionActions = element('div', 'question-actions');
  const previous = button('Previous', 'secondary', () => navigate(attempt.index - 1));
  previous.disabled = attempt.index === 0;
  questionActions.append(previous,
    button('Clear Response', 'secondary', () => clearResponse(question.id)),
    button('Mark for Review & Next', 'secondary review-button', () => saveResponse(attempt.index, question.id, selected(), true)),
    button(attempt.index === items.length - 1 ? 'Save Response' : 'Save & Next', 'primary save-button', () => saveResponse(attempt.index, question.id, selected(), false)));
  panel.append(questionHeader, questionBody, options, questionActions);

  const palette = element('aside', 'palette panel');
  const paletteHeader = element('div', 'palette-header');
  paletteHeader.append(element('h2', '', 'Question palette'), element('p', '', `${savedCount} of ${items.length} answered across both papers`));
  const grid = element('div', 'palette-grid');
  grid.setAttribute('aria-label', `${section.title} questions`);
  section.questions.forEach((item, offset) => {
    const status = questionStatus(attempt, item.id);
    const jump = button(item.number, `palette-number ${status}`, () => navigate(session.offsets[sectionIndex] + offset));
    jump.setAttribute('aria-label', `Question ${item.number}, ${statuses[status]}`);
    if (question.id === item.id) jump.setAttribute('aria-current', 'step');
    grid.append(jump);
  });
  const legend = element('ul', 'legend');
  for (const [status, label] of Object.entries(statuses)) {
    const item = element('li');
    item.append(element('span', `legend-mark ${status}`), document.createTextNode(label));
    legend.append(item);
  }
  const submitButton = button('Submit test', 'primary submit', () => confirmAction('Submit this test?',
    `${savedCount} of ${items.length} answers are saved. Submitting ends the attempt and opens your results.`, 'Submit test', () => finishAttempt(false)));
  palette.append(paletteHeader, grid, legend, submitButton);
  layout.append(panel, palette);
  const warning = element('p', 'storage-note', 'Browser storage is unavailable. Keep this page open to retain your attempt.');
  warning.id = 'storage-warning';
  warning.hidden = storageAvailable;
  show(examHeader, papers, warning, layout);
  const current = grid.querySelector('[aria-current]');
  const overflow = current.getBoundingClientRect().bottom - grid.getBoundingClientRect().bottom;
  if (overflow > 0) grid.scrollTop += overflow + 4;
  updateTimer();
  if (shouldFocus) {
    focusHeading(questionBody.querySelector('.stem'));
    window.scrollTo(0, 0);
  }
}

function visit(attempt, index) {
  const { items } = session;
  if (index < 0 || index >= items.length) return;
  const { question, sectionIndex } = items[index];
  attempt.index = index;
  attempt.positions[sectionIndex] = index;
  attempt.visited[question.id] = true;
}

function editAttempt(edit, shouldFocus = true) {
  const latest = savedAttempt(session.mock);
  if (!latest || latest.id !== session.attempt.id || latest.submittedAt) {
    openMock(session.mock);
    return;
  }
  if (!timeRemaining(latest)) {
    finishAttempt(true);
    return;
  }
  edit(latest);
  session.attempt = latest;
  storeAttempt(session.mock, latest);
  renderExam(shouldFocus);
}

function navigate(index) {
  editAttempt((attempt) => visit(attempt, index));
}

function clearResponse(questionId) {
  editAttempt((attempt) => {
    delete attempt.responses[questionId];
    delete attempt.flagged[questionId];
  });
}

function saveResponse(index, questionId, selection, review) {
  editAttempt((attempt) => {
    if (selection) attempt.responses[questionId] = selection;
    else delete attempt.responses[questionId];
    if (review) attempt.flagged[questionId] = true;
    else delete attempt.flagged[questionId];
    visit(attempt, Math.min(index + 1, session.items.length - 1));
  });
}

function finishAttempt(expired) {
  const latest = savedAttempt(session.mock);
  if (!latest || latest.id !== session.attempt.id) {
    openMock(session.mock);
    return;
  }
  if (!latest.submittedAt) {
    latest.expired = expired || !timeRemaining(latest);
    latest.submittedAt = latest.expired ? latest.deadline : Date.now();
    storeAttempt(session.mock, latest);
  }
  session.attempt = latest;
  clearInterval(timer);
  if (dialog.open) dialog.close('cancel');
  renderResults();
}

function updateTimer() {
  if (!session?.attempt || session.attempt.submittedAt) return;
  const remaining = timeRemaining(session.attempt);
  const display = document.querySelector('#countdown');
  if (display) {
    const value = clock(remaining);
    if (display.textContent !== value) display.textContent = value;
    display.parentElement.classList.toggle('urgent', remaining <= 5 * 60_000);
  }
  if (!remaining) finishAttempt(true);
}

function openAttempt(shouldFocus) {
  clearInterval(timer);
  if (session.attempt.submittedAt) renderResults();
  else if (!timeRemaining(session.attempt)) finishAttempt(true);
  else {
    timer = setInterval(updateTimer, 250);
    renderExam(shouldFocus);
  }
}

function resultBreakdown(result) {
  const table = element('table', 'result-table');
  const header = table.createTHead().insertRow();
  for (const label of ['Paper', 'Marks', 'Correct', 'Incorrect', 'Unanswered']) {
    const cell = element('th', '', label);
    cell.scope = 'col';
    header.append(cell);
  }
  const body = table.createTBody();
  for (const { section, marks, counts } of result.sections) {
    const row = body.insertRow();
    const title = element('th', '', section.title);
    title.scope = 'row';
    row.append(title, element('td', '', `${marks} / ${section.max_marks}`), element('td', '', counts.correct),
      element('td', '', counts.incorrect), element('td', '', counts.unanswered));
  }
  const scroll = element('div', 'table-scroll');
  scroll.append(table);
  return scroll;
}

function reviewQuestion(record, paper) {
  const { question, selected, correct, outcome, rationale } = record;
  const details = element('details', 'review-item');
  const summary = element('summary');
  const label = outcome[0].toUpperCase() + outcome.slice(1);
  summary.append(element('span', 'review-number', `Q${question.number}`), element('span', 'review-stem', question.stem), element('span', `badge ${outcome}`, label));
  const body = element('div', 'review-body');
  details.append(summary, body);
  details.addEventListener('toggle', () => {
    if (!details.open || body.hasChildNodes()) return;
    const options = element('ul', 'review-options');
    for (const option of question.options) {
      const isSelected = selected?.id === option.id;
      const isCorrect = correct.id === option.id;
      const row = element('li', isCorrect ? 'correct-option' : isSelected ? 'wrong-option' : '');
      row.append(element('b', '', `${option.label}.`), element('span', '', option.text));
      if (isCorrect || isSelected) row.append(element('small', '', isCorrect && isSelected ? 'Your answer · Correct' : isCorrect ? 'Correct answer' : 'Your answer'));
      options.append(row);
    }
    body.append(questionContent(question, paper, 'h4'), options);
    if (rationale) body.append(element('p', 'rationale', rationale));
  });
  return details;
}

async function renderResults() {
  const active = session;
  const { paper, attempt, mock } = active;
  show(element('p', 'page-message', 'Loading results…'));
  try {
    const key = await fetchJson(mock.answers);
    if (session !== active || session.attempt !== attempt) return;
    const result = grade(paper, key, attempt.responses);
    const heading = element('h1', '', `${practiceName(mock)} results`);
    const hero = element('section', 'result-hero');
    const heroText = element('div');
    heroText.append(element('p', 'eyebrow', 'TEST COMPLETE'), heading,
      element('p', '', `${attempt.expired ? 'Time expired' : 'Submitted'} · Time used ${clock(attempt.submittedAt - attempt.startedAt)}`));
    const score = element('div', 'total-score');
    score.append(element('span', '', 'Total marks'), element('strong', '', result.total), element('span', '', `out of ${paper.maximum_marks}`));
    hero.append(heroText, score);

    const breakdown = element('section', 'breakdown panel');
    breakdown.append(element('h2', '', 'Score by paper'), resultBreakdown(result));
    const review = element('section', 'answer-review');
    const reviewHeader = element('div', 'review-header');
    const filterLabel = element('label', 'review-filter', 'Show');
    const filter = element('select');
    for (const [value, label] of [['all', 'All questions'], ['incorrect', 'Incorrect'], ['unanswered', 'Unanswered'], ['correct', 'Correct']]) {
      const option = element('option', '', label);
      option.value = value;
      filter.append(option);
    }
    filterLabel.append(filter);
    reviewHeader.append(element('h2', '', 'Answer review'), filterLabel);
    const reviewContent = element('div');
    const filterReview = () => {
      const sections = [];
      for (const { section, questions } of result.sections) {
        const records = questions.filter((record) => filter.value === 'all' || record.outcome === filter.value);
        if (!records.length) continue;
        const group = element('section', 'review-group');
        group.append(element('h3', '', section.title), ...records.map((record) => reviewQuestion(record, paper)));
        sections.push(group);
      }
      reviewContent.replaceChildren(...(sections.length ? sections : [element('p', 'panel empty-review', 'No questions match this filter.')]));
    };
    filter.addEventListener('change', filterReview);
    filterReview();
    review.append(reviewHeader, reviewContent);
    const retake = button('Retake mock', 'secondary', () => confirmAction('Retake this mock?',
      'Starting another attempt replaces the saved result for this mock.', 'Start retake', () => {
        session.attempt = createAttempt(mock, paper);
        storeAttempt(mock, session.attempt);
        openAttempt(true);
      }));
    const actions = element('div', 'result-actions');
    actions.append(retake, link('Back to all mocks', 'text-link', '#home'));
    show(hero, breakdown, actions, review);
    focusHeading(heading);
    window.scrollTo(0, 0);
  } catch (error) {
    if (session === active && session.attempt === attempt) showError(error, renderResults);
  }
}

function showError(error, retry) {
  console.error(error);
  const problem = element('section', 'ready panel');
  problem.setAttribute('role', 'alert');
  problem.append(element('h1', '', 'Could not load this page'),
    element('p', '', 'Check your connection and try again.'), button('Try again', 'primary', retry));
  show(problem);
}

async function openMock(mock) {
  const version = ++routeVersion;
  session = undefined;
  clearInterval(timer);
  show(element('p', 'page-message', 'Loading mock…'));
  try {
    const paper = await fetchJson(mock.questions);
    if (version !== routeVersion) return;
    const items = paper.sections.flatMap((section, sectionIndex) => section.questions.map((question) => ({ question, sectionIndex })));
    const offsets = paper.sections.map((_, index) => items.findIndex((item) => item.sectionIndex === index));
    session = { mock, paper, items, offsets, attempt: savedAttempt(mock) };
    if (session.attempt) openAttempt(true);
    else renderReady();
  } catch (error) {
    if (version === routeVersion) showError(error, () => openMock(mock));
  }
}

function route() {
  if (!mocks.length) return;
  if (dialog.open) dialog.close('cancel');
  const mock = mocks.find((candidate) => `#${candidate.id}` === location.hash);
  if (mock) openMock(mock);
  else {
    routeVersion += 1;
    session = undefined;
    clearInterval(timer);
    renderHome(Boolean(location.hash));
    window.scrollTo(0, 0);
  }
}

async function start() {
  try {
    mocks = await fetchJson('data/mocks.json');
    route();
  } catch (error) {
    showError(error, start);
  }
}

window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', updateTimer);
window.addEventListener('storage', (event) => {
  if (!session) {
    if (mocks.length && (!location.hash || location.hash === '#home')) renderHome();
    return;
  }
  if (event.key !== storageKey(session.mock)) return;
  const latest = savedAttempt(session.mock);
  if (latest?.id === session.attempt?.id && latest && !latest.submittedAt) {
    session.attempt = latest;
    renderExam();
  } else {
    if (dialog.open) dialog.close('cancel');
    openMock(session.mock);
  }
});
start();
