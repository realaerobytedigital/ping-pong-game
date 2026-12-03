(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const playerScoreEl = document.getElementById('player-score');
  const computerScoreEl = document.getElementById('computer-score');
  const statusEl = document.getElementById('status');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayMessage = document.getElementById('overlay-message');
  const pauseButton = document.getElementById('pause-button');
  const soundButton = document.getElementById('sound-button');

  const W = canvas.width;
  const H = canvas.height;
  const paddle = { width: 12, height: 88, margin: 24, speed: 440 };
  const ball = { x: W / 2, y: H / 2, radius: 8, vx: 330, vy: 150, speed: 365 };
  const keys = new Set();
  const winningScore = 7;
  let playerY = H / 2 - paddle.height / 2;
  let computerY = H / 2 - paddle.height / 2;
  let playerScore = 0;
  let computerScore = 0;
  let running = true;
  let paused = false;
  let serveUntil = 0;
  let lastTime = 0;
  let soundOn = true;
  let audioContext;
  let pointerActive = false;

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

  function playTone(frequency = 440, duration = 0.055) {
    if (!soundOn) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === 'suspended') audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.055, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + duration);
    } catch (_) { /* Audio is optional; the game still works without it. */ }
  }

  function resetBall(direction = Math.random() < 0.5 ? -1 : 1) {
    ball.x = W / 2;
    ball.y = H / 2;
    ball.speed = 365;
    ball.vx = direction * ball.speed * 0.88;
    ball.vy = (Math.random() * 2 - 1) * ball.speed * 0.42;
    serveUntil = performance.now() + 700;
  }

  function pointerToCourt(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleY = H / rect.height;
    playerY = clamp((event.clientY - rect.top) * scaleY - paddle.height / 2, 0, H - paddle.height);
  }

  canvas.addEventListener('pointerdown', event => {
    pointerActive = true;
    canvas.setPointerCapture?.(event.pointerId);
    pointerToCourt(event);
    canvas.focus({ preventScroll: true });
  });
  canvas.addEventListener('pointermove', event => {
    if (pointerActive || event.pointerType === 'mouse') pointerToCourt(event);
  });
  canvas.addEventListener('pointerup', () => { pointerActive = false; });
  canvas.addEventListener('pointercancel', () => { pointerActive = false; });

  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', ' '].includes(event.key)) event.preventDefault();
    keys.add(event.key.toLowerCase());
    if (event.key === ' ' && running) togglePause();
  });
  window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  function togglePause() {
    if (!running) return;
    paused = !paused;
    pauseButton.innerHTML = paused ? '<span aria-hidden="true">▶</span> Resume' : '<span aria-hidden="true">Ⅱ</span> Pause';
    statusEl.textContent = paused ? 'Match paused' : 'Match in progress';
    if (!paused) lastTime = performance.now();
  }
  pauseButton.addEventListener('click', togglePause);
  soundButton.addEventListener('click', () => {
    soundOn = !soundOn;
    soundButton.innerHTML = soundOn ? '♫ <span>Sound on</span>' : '♫ <span>Sound off</span>';
    soundButton.setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
  });
  document.getElementById('play-again').addEventListener('click', () => {
    playerScore = 0;
    computerScore = 0;
    playerScoreEl.textContent = '0';
    computerScoreEl.textContent = '0';
    overlay.hidden = true;
    running = true;
    paused = false;
    pauseButton.innerHTML = '<span aria-hidden="true">Ⅱ</span> Pause';
    statusEl.textContent = 'Match in progress';
    resetBall();
    lastTime = performance.now();
  });

  function scorePoint(forPlayer) {
    if (forPlayer) {
      playerScore += 1;
      playerScoreEl.textContent = String(playerScore);
      playTone(680, 0.12);
    } else {
      computerScore += 1;
      computerScoreEl.textContent = String(computerScore);
      playTone(230, 0.12);
    }
    if (playerScore >= winningScore || computerScore >= winningScore) {
      running = false;
      const playerWon = playerScore > computerScore;
      overlayTitle.textContent = playerWon ? 'You win!' : 'Computer wins!';
      overlayMessage.textContent = playerWon ? 'A brilliant match. Want another round?' : 'So close! Give it another shot.';
      statusEl.textContent = 'Match complete';
      overlay.hidden = false;
      return;
    }
    resetBall(forPlayer ? -1 : 1);
  }

  function moveBall(dt) {
    if (performance.now() < serveUntil) return;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.y - ball.radius <= 0) {
      ball.y = ball.radius;
      ball.vy = Math.abs(ball.vy);
      playTone(360);
    } else if (ball.y + ball.radius >= H) {
      ball.y = H - ball.radius;
      ball.vy = -Math.abs(ball.vy);
      playTone(360);
    }

    const leftX = paddle.margin;
    const rightX = W - paddle.margin - paddle.width;
    if (ball.vx < 0 && ball.x - ball.radius <= leftX + paddle.width && ball.x > leftX && ball.y + ball.radius >= playerY && ball.y - ball.radius <= playerY + paddle.height) {
      ball.x = leftX + paddle.width + ball.radius;
      bounceFromPaddle(playerY, 1);
    } else if (ball.vx > 0 && ball.x + ball.radius >= rightX && ball.x < rightX + paddle.width && ball.y + ball.radius >= computerY && ball.y - ball.radius <= computerY + paddle.height) {
      ball.x = rightX - ball.radius;
      bounceFromPaddle(computerY, -1);
    }

    if (ball.x + ball.radius < 0) scorePoint(false);
    else if (ball.x - ball.radius > W) scorePoint(true);
  }

  function bounceFromPaddle(paddleY, direction) {
    const impact = clamp((ball.y - (paddleY + paddle.height / 2)) / (paddle.height / 2), -1, 1);
    ball.speed = Math.min(ball.speed + 22, 690);
    ball.vx = direction * ball.speed * Math.sqrt(1 - impact * impact * 0.55);
    ball.vy = impact * ball.speed * 0.78;
    playTone(520 + Math.abs(impact) * 180);
  }

  function update(dt) {
    if (keys.has('arrowup')) playerY -= paddle.speed * dt;
    if (keys.has('arrowdown')) playerY += paddle.speed * dt;
    playerY = clamp(playerY, 0, H - paddle.height);

    const targetY = ball.y - paddle.height / 2;
    const aiSpeed = 315;
    const difference = targetY - computerY;
    computerY += clamp(difference, -aiSpeed * dt, aiSpeed * dt);
    computerY = clamp(computerY, 0, H - paddle.height);
    moveBall(dt);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#081522';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.setLineDash([8, 12]);
    ctx.strokeStyle = '#284055';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#62e6d3';
    ctx.shadowColor = '#62e6d388';
    ctx.shadowBlur = 17;
    roundedRect(paddle.margin, playerY, paddle.width, paddle.height, 6);
    ctx.fill();

    ctx.fillStyle = '#a78bfa';
    ctx.shadowColor = '#a78bfa88';
    roundedRect(W - paddle.margin - paddle.width, computerY, paddle.width, paddle.height, 6);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#f3f7fc';
    ctx.shadowColor = '#ffffffaa';
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function roundedRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
  }

  function frame(time) {
    const dt = Math.min((time - (lastTime || time)) / 1000, 0.035);
    lastTime = time;
    if (running && !paused) update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  resetBall();
  requestAnimationFrame(frame);
})();
