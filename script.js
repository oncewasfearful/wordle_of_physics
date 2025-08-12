/* script.js
   Dynamic-length Wordle-like game (no points).
   Requires words.js to define wordsWithHints (array of {word, hint}).
*/

(() => {
  // config
  const MAX_GUESSES = 6;
  const FLIP_MS = 350; // delay between tile reveals

  // DOM
  const boardEl = document.getElementById("game-board");
  const keyboardEl = document.getElementById("keyboard");
  const hintEl = document.getElementById("hint");
  const messageEl = document.getElementById("message");
  const nextBtn = document.getElementById("nextBtn");
  const resetBtn = document.getElementById("resetBtn");

  // state
  let chosen = null;
  let target = "";
  let cols = 0;
  let currentRow = 0;
  let currentCol = 0;
  let rows = []; // DOM tile arrays
  let animating = false;

  // ensure words array exists
  if (!window.wordsWithHints || !Array.isArray(window.wordsWithHints) || window.wordsWithHints.length === 0) {
    window.wordsWithHints = [{ word: "atom", hint: "Smallest unit of matter" }];
  }

  // pick random word
  function pickRandom() {
    const idx = Math.floor(Math.random() * window.wordsWithHints.length);
    return window.wordsWithHints[idx];
  }

  function normalize(s) {
    return String(s || "").toLowerCase().replace(/[^a-z]/g, "");
  }

  // build board based on target length
  function buildBoard(len) {
    boardEl.innerHTML = "";
    rows = [];
    for (let r = 0; r < MAX_GUESSES; r++) {
      const rowDiv = document.createElement("div");
      rowDiv.className = "row";
      const tiles = [];
      for (let c = 0; c < len; c++) {
        const tile = document.createElement("div");
        tile.className = "tile";
        tile.textContent = "";
        rowDiv.appendChild(tile);
        tiles.push(tile);
      }
      boardEl.appendChild(rowDiv);
      rows.push(tiles);
    }
  }

  // build keyboard (3 rows)
  function buildKeyboard() {
    keyboardEl.innerHTML = "";
    const layout = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
    layout.forEach((rowStr, i) => {
      const rowDiv = document.createElement("div");
      rowDiv.className = "kb-row";
      for (let ch of rowStr) {
        const btn = document.createElement("button");
        btn.className = "key";
        btn.textContent = ch;
        btn.dataset.key = ch;
        btn.addEventListener("click", () => onKey(ch));
        rowDiv.appendChild(btn);
      }
      // add Enter/Backspace on last row
      if (i === layout.length - 1) {
        const enter = document.createElement("button");
        enter.className = "key key-wide";
        enter.textContent = "Enter";
        enter.dataset.key = "Enter";
        enter.addEventListener("click", () => onKey("Enter"));
        rowDiv.insertBefore(enter, rowDiv.firstChild);

        const del = document.createElement("button");
        del.className = "key key-wide";
        del.textContent = "Backspace";
        del.dataset.key = "Backspace";
        del.addEventListener("click", () => onKey("Backspace"));
        rowDiv.appendChild(del);
      }
      keyboardEl.appendChild(rowDiv);
    });
  }

  // keyboard press
  function onKey(key) {
    if (animating) return;
    if (key === "Enter") return submitGuess();
    if (key === "Backspace") return deleteLetter();
    if (/^[a-z]$/.test(key)) return insertLetter(key);
  }

  // physical keyboard
  function onPhysical(e) {
    if (animating) return;
    const k = e.key;
    if (/^[a-zA-Z]$/.test(k)) insertLetter(k.toLowerCase());
    else if (k === "Enter") submitGuess();
    else if (k === "Backspace") deleteLetter();
  }

  function insertLetter(ch) {
    if (currentRow >= MAX_GUESSES) return;
    if (currentCol >= cols) return;
    rows[currentRow][currentCol].textContent = ch.toUpperCase();
    currentCol++;
  }

  function deleteLetter() {
    if (currentRow >= MAX_GUESSES) return;
    if (currentCol <= 0) return;
    currentCol--;
    rows[currentRow][currentCol].textContent = "";
  }

  // update keyboard button color (maintain priority correct > present > absent)
  function colorKey(letter, status) {
    letter = letter.toLowerCase();
    const keys = keyboardEl.querySelectorAll("button.key");
    keys.forEach(k => {
      if ((k.dataset.key || "").toLowerCase() === letter) {
        if (k.classList.contains("correct")) return; // keep correct
        if (k.classList.contains("present") && status === "absent") return;
        k.classList.remove("present", "absent");
        if (status === "correct") k.classList.add("correct");
        else if (status === "present") k.classList.add("present");
        else if (status === "absent") k.classList.add("absent");
      }
    });
  }

  // submit guess for evaluation
  function submitGuess() {
    if (currentRow >= MAX_GUESSES || animating) return;
    // build guess
    let guess = "";
    for (let c = 0; c < cols; c++) guess += (rows[currentRow][c].textContent || "");
    guess = normalize(guess);
    if (guess.length !== cols) {
      flash("Not enough letters");
      return;
    }

    // evaluate (two-pass)
    const guessArr = guess.split("");
    const targetArr = target.split("");
    const result = new Array(cols).fill("absent");

    // correct first
    for (let i = 0; i < cols; i++) {
      if (guessArr[i] === targetArr[i]) {
        result[i] = "correct";
        targetArr[i] = null;
      }
    }
    // present
    for (let i = 0; i < cols; i++) {
      if (result[i] === "correct") continue;
      const idx = targetArr.indexOf(guessArr[i]);
      if (idx !== -1) {
        result[i] = "present";
        targetArr[idx] = null;
      }
    }

    // animate reveals
    animating = true;
    let delay = 0;
    for (let i = 0; i < cols; i++) {
      ((tile, status, idx, d) => {
        setTimeout(() => {
          tile.classList.add("flip");
          // after half flip, swap color
          setTimeout(() => {
            tile.classList.remove("flip");
            tile.classList.add(status);
            colorKey(guessArr[idx], status);
          }, FLIP_MS / 1.1);
        }, d);
      })(rows[currentRow][i], result[i], i, delay);
      delay += FLIP_MS;
    }

    // after animation finished
    setTimeout(() => {
      animating = false;
      if (result.every(s => s === "correct")) {
        flash("🎉 Correct!");
        endRound(true);
        return;
      }
      currentRow++;
      currentCol = 0;
      if (currentRow >= MAX_GUESSES) {
        flash(`✖️ Game Over — word: ${target.toUpperCase()}`);
        endRound(false);
      }
    }, delay + 80);
  }

  function flash(msg, ms = 1500) {
    messageEl.textContent = msg;
    if (ms > 0) {
      setTimeout(() => {
        if (messageEl.textContent === msg) messageEl.textContent = "";
      }, ms);
    }
  }

  // after win or lose: disable input until Next / Restart
  function endRound(won) {
    window.removeEventListener("keydown", onPhysical);
    // disable keys visually
    keyboardEl.querySelectorAll("button.key").forEach(b => (b.disabled = true));
  }

  // reset keyboard colors
  function resetKeyboardColors() {
    keyboardEl.querySelectorAll("button.key").forEach(b => {
      b.classList.remove("correct", "present", "absent");
      b.disabled = false;
    });
  }

  // reset and start new word
  function startNewWord() {
    // re-enable
    window.removeEventListener("keydown", onPhysical); // Ensure no duplicate listeners
    window.addEventListener("keydown", onPhysical);
    currentRow = 0;
    currentCol = 0;
    animating = false;
    // pick a new random
    chosen = pickRandom();
    target = normalize(chosen.word);
    cols = Math.max(1, target.length);
    hintEl.textContent = `Hint: ${chosen.hint || ""}`;
    messageEl.textContent = "";
    resetKeyboardColors(); // Reset keyboard colors
    buildBoard(cols);
    buildKeyboard();
    // Debugging: Log to verify new word and hint
    console.log(`New word: ${target}, Hint: ${chosen.hint}`);
  }

  // Restart (same as next but new random)
  function restartGame() {
    resetKeyboardColors();
    startNewWord();
  }

  // attach controls
  nextBtn.addEventListener("click", startNewWord);
  resetBtn.addEventListener("click", restartGame);

  // initial start
  startNewWord();
})();