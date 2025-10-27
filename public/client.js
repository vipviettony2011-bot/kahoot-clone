// host-client.js
const socket = io();
let currentPin = null;
let currentQuestion = -1;

const createRoomBtn = document.getElementById('createRoomBtn');
const roomInfo = document.getElementById('roomInfo');
const playersUl = document.getElementById('players');
const startNextBtn = document.getElementById('startNextBtn');
const topicSelect = document.getElementById('topic');
const countSelect = document.getElementById('count');
const questionArea = document.getElementById('questionArea');

createRoomBtn.onclick = async () => {
  const topic = topicSelect.value;
  const count = countSelect.value;
  const resp = await fetch(`/create-room?topic=${encodeURIComponent(topic)}&count=${encodeURIComponent(count)}`);
  const data = await resp.json();
  currentPin = data.pin;
  // show QR and PIN
  roomInfo.innerHTML = `<div><strong>PIN:</strong> ${currentPin}</div><div class="qr"><img src="${data.qr}" alt="QR"></div><div class="small">Players open <code>join.html</code> and enter PIN or scan QR</div>`;
  // tell server this socket is host for the pin
  socket.emit('host-join', { pin: currentPin });
  startNextBtn.disabled = false;
  questionArea.innerHTML = '';
};

socket.on('players-update', (list) => {
  playersUl.innerHTML = '';
  list.forEach(p => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${p.name}</span><strong>${p.score}</strong>`;
    playersUl.appendChild(li);
  });
});

startNextBtn.onclick = () => {
  if (!currentPin) return alert('Create room first');
  socket.emit('host-next', { pin: currentPin });
};

// show incoming question
socket.on('question', (q) => {
  currentQuestion = q.index;
  // render question
  let html = `<div class="question">${q.question}</div><div class="options">`;
  q.options.forEach((opt, i) => {
    html += `<div><button disabled>${String.fromCharCode(65+i)}. ${opt}</button></div>`;
  });
  html += `</div><div class="small">Time: ${q.time}s — difficulty: ${q.difficulty}</div>`;
  questionArea.innerHTML = html;
});

// show when time is up + correct answer
socket.on('time-up', ({ correctIndex }) => {
  // highlight correct option
  const buttons = questionArea.querySelectorAll('button');
  buttons.forEach((b, i) => {
    if (i === correctIndex) b.style.background = '#4CAF50';
    else b.style.background = '#f44336';
  });
});

// quiz finished
socket.on('quiz-finished', (players) => {
  let html = '<h3>Final Results</h3><ol>';
  players.sort((a,b) => b.score - a.score).forEach(p => {
    html += `<li>${p.name} — ${p.score} points</li>`;
  });
  html += '</ol>';
  questionArea.innerHTML = html;
});
