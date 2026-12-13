export const statuses = {
  unseen: 'Not visited',
  unanswered: 'Not answered',
  answered: 'Answered',
  review: 'Marked for review',
  'answered-review': 'Answered and marked for review',
};

export function questionStatus(attempt, questionId) {
  const answer = attempt.responses[questionId];
  if (attempt.flagged[questionId]) return answer ? 'answered-review' : 'review';
  if (answer) return 'answered';
  return attempt.visited[questionId] ? 'unanswered' : 'unseen';
}

export function timeRemaining(attempt, now = Date.now()) {
  return Math.max(0, attempt.deadline - now);
}

export function clock(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
}

export function grade(paper, key, responses) {
  const sections = paper.sections.map((section) => {
    const keySection = key.sections.find((candidate) => candidate.id === section.id);
    const answers = new Map(keySection.answers.map((answer) => [answer.question_id, answer]));
    const counts = { correct: 0, incorrect: 0, unanswered: 0 };
    const questions = section.questions.map((question) => {
      const answer = answers.get(question.id);
      const correct = question.options.find((option) => option.id === answer.correct_option_id);
      const selected = question.options.find((option) => option.id === responses[question.id]);
      const outcome = selected ? (selected.id === correct.id ? 'correct' : 'incorrect') : 'unanswered';
      counts[outcome] += 1;
      return { question, selected, correct, outcome, rationale: answer.rationale };
    });
    const marks = Object.entries(counts).reduce((sum, [outcome, count]) => sum + count * paper.scoring[outcome], 0);
    return { section, counts, marks, questions };
  });
  return { sections, total: sections.reduce((sum, section) => sum + section.marks, 0) };
}
