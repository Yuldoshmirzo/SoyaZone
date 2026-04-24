// assessment.js — Knowledge assessment page

let questions = [];
let answers = {};
let currentQ = 0;
let timerInterval = null;
let timeLeft = 120;
let answered = false;

(async function() {
  const user = await requireAuth();
  if (!user) return;
  setupSidebar(user);
  const dateEl = document.getElementById('topbar-date');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-GB', { weekday:'long',day:'numeric',month:'long',year:'numeric' });
  initARIA(user);
  loadHistory();
})();

async function loadHistory() {
  const res = await apiFetch('/api/assessment/history');
  if (!res || !res.ok) return;
  const history = await res.json();
  const container = document.getElementById('history-section');
  if (!container || history.length === 0) return;

  container.innerHTML = `<p style="font-size:0.85rem;font-weight:700;color:var(--text-secondary);margin-bottom:0.75rem;">Previous Assessments</p>
    ${history.slice(0,3).map(h => `
      <div class="history-item">
        <div class="history-score" style="color:${h.total_score>=70?'#00E5A0':h.total_score>=50?'#FFD166':'#FF4D6D'}">${h.total_score}%</div>
        <div>
          <div style="font-size:0.85rem;font-weight:600;">Score: ${h.total_score}%</div>
          <div class="history-date">${formatDateTime(h.taken_at)}</div>
        </div>
        ${h.weak_areas?.length ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-left:auto;">Weak: ${h.weak_areas.join(', ')}</div>` : ''}
      </div>`).join('')}`;
}

async function startAssessment() {
  const res = await apiFetch('/api/assessment/questions');
  if (!res || !res.ok) { alert('Failed to load questions. Please try again.'); return; }
  const data = await res.json();
  questions = data.questions;
  answers = {};
  currentQ = 0;
  timeLeft = data.time_limit || 120;
  answered = false;

  document.getElementById('screen-intro').classList.add('hidden');
  document.getElementById('screen-quiz').classList.remove('hidden');

  renderQuestion();
  startTimer();
  showBubble('Take your time and read carefully! ⏱');
}

function startTimer() {
  clearInterval(timerInterval);
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    timeLeft--;
    updateTimerDisplay();
    if (timeLeft <= 30) {
      document.getElementById('quiz-timer').classList.add('urgent');
    }
    if (timeLeft <= 10) showBubble(`⏰ ${timeLeft} seconds left!`);
    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      submitAssessment();
    }
  }, 1000);
}

function updateTimerDisplay() {
  const m = Math.floor(timeLeft / 60);
  const s = timeLeft % 60;
  const el = document.getElementById('timer-display');
  if (el) el.textContent = `${m}:${s.toString().padStart(2,'0')}`;
}

function renderQuestion() {
  if (!questions.length) return;
  const q = questions[currentQ];
  const total = questions.length;

  document.getElementById('q-counter').textContent = `Question ${currentQ+1} / ${total}`;
  document.getElementById('q-progress').style.width = `${((currentQ+1)/total)*100}%`;
  document.getElementById('q-category').textContent = q.category.toUpperCase();
  document.getElementById('q-text').textContent = q.question;

  const grid = document.getElementById('options-grid');
  const letters = ['A', 'B', 'C', 'D'];
  grid.innerHTML = q.options.map((opt, i) => {
    const selected = answers[q.id]?.selected === i;
    return `<button class="option-btn ${selected ? 'selected' : ''}" onclick="selectAnswer(${q.id}, ${i}, this)">
      <span class="option-letter">${letters[i]}</span>
      ${escapeHtml(opt)}
    </button>`;
  }).join('');

  // Nav buttons
  document.getElementById('btn-prev').disabled = currentQ === 0;
  document.getElementById('btn-next').textContent = currentQ === total-1 ? 'Submit ✓' : 'Next →';
}

function selectAnswer(qId, optionIndex, btn) {
  answers[qId] = { question_id: qId, selected: optionIndex };
  // Update UI
  const btns = btn.parentElement.querySelectorAll('.option-btn');
  btns.forEach((b, i) => b.classList.toggle('selected', i === optionIndex));
}

function prevQuestion() {
  if (currentQ > 0) { currentQ--; renderQuestion(); }
}

function nextQuestion() {
  if (currentQ < questions.length - 1) {
    currentQ++;
    renderQuestion();
  } else {
    clearInterval(timerInterval);
    submitAssessment();
  }
}

async function submitAssessment() {
  if (answered) return;
  answered = true;

  // Fill unanswered with -1
  const answerList = questions.map(q => answers[q.id] || { question_id: q.id, selected: -1 });

  showBubble('Analysing your results… 🧠');

  const res = await apiFetch('/api/assessment/submit', {
    method: 'POST',
    body: { answers: answerList }
  });
  if (!res || !res.ok) { alert('Submission failed. Please try again.'); answered = false; return; }
  const data = await res.json();

  document.getElementById('screen-quiz').classList.add('hidden');
  document.getElementById('screen-results').classList.remove('hidden');

  renderResults(data);
}

function renderResults(data) {
  // Score ring animation
  const circle = document.getElementById('score-ring-circle');
  const scoreEl = document.getElementById('score-center');
  const circumference = 314;
  const offset = circumference - (data.total_score / 100) * circumference;
  if (circle) {
    setTimeout(() => {
      circle.style.transition = 'stroke-dashoffset 1.5s ease';
      circle.style.strokeDashoffset = offset;
    }, 100);
  }
  if (scoreEl) scoreEl.textContent = data.total_score + '%';

  // Category cards
  const grid = document.getElementById('results-grid');
  if (grid && data.scores_by_category) {
    grid.innerHTML = Object.entries(data.scores_by_category).map(([cat, score]) => {
      const color = score >= 70 ? '#00E5A0' : score >= 50 ? '#FFD166' : '#FF4D6D';
      return `<div class="result-cat-card">
        <div class="result-cat-score" style="color:${color}">${score}%</div>
        <div class="result-cat-name">${cat}</div>
      </div>`;
    }).join('');
  }

  // Answer review
  const answers_el = document.getElementById('results-answers');
  if (answers_el && data.detailed_answers) {
    answers_el.innerHTML = data.detailed_answers.map((a, i) => {
      const q = questions.find(q => q.id === a.question_id);
      const letters = ['A','B','C','D'];
      const selectedText = a.selected >= 0 && q ? `${letters[a.selected]}. ${q.options[a.selected]}` : 'Not answered';
      return `<div class="answer-review-item ${a.is_correct ? 'correct' : 'incorrect'}">
        <div class="answer-q-text">${i+1}. ${escapeHtml(q?.question || '')}</div>
        <div style="font-size:0.82rem;margin-bottom:0.4rem;">
          ${a.is_correct ? '✅' : '❌'} Your answer: <strong>${escapeHtml(selectedText)}</strong>
        </div>
        <div class="answer-explanation">💡 ${escapeHtml(a.explanation || '')}</div>
      </div>`;
    }).join('');
  }

  // AI Analysis
  const aiEl = document.getElementById('results-ai-analysis');
  if (aiEl) aiEl.textContent = data.ai_analysis || 'Analysis complete.';

  // Bubble reaction
  const score = data.total_score;
  if (score >= 80) showBubble('Excellent work! You really know your stuff! 🌟');
  else if (score >= 60) showBubble('Good effort! Keep building on those strengths! 💪');
  else showBubble("Don't worry — I'll help you improve! Let's learn together! 📚");
}

function retakeAssessment() {
  document.getElementById('screen-results').classList.add('hidden');
  document.getElementById('screen-intro').classList.remove('hidden');
  loadHistory();
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
