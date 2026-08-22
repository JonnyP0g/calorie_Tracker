/**
 * Nutrition label OCR. Opens the camera, lets the user snap a still photo
 * of a nutrition panel, runs it through Tesseract.js, then parses the
 * recognized text for the standard AU nutrition panel rows (Energy,
 * Protein, Fat, Saturated fat, Carbohydrate, Sugars, Fibre, Sodium).
 *
 * AU panels are laid out as two columns — "Per Serving" then "Per 100g".
 * When a row's OCR text has two numbers, the LAST one is taken as the
 * per-100g value (rightmost column). This is a heuristic, not guaranteed —
 * the caller should treat results as a starting point to review, not a
 * final answer.
 */

const OCR = {
  _stream: null,

  async open(onResult) {
    const overlay = document.getElementById('ocrOverlay');
    const video = document.getElementById('ocrVideo');
    const hint = document.getElementById('ocrScanHint');
    overlay.classList.add('open');
    hint.textContent = 'Fill the frame with the "Per 100g" column';

    try {
      this._stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      video.srcObject = this._stream;
    } catch (err) {
      hint.textContent = 'Camera access denied or unavailable.';
      return;
    }

    const captureBtn = document.getElementById('ocrCaptureBtn');
    captureBtn.onclick = async () => {
      hint.textContent = 'Reading label…';
      captureBtn.disabled = true;

      const canvas = document.getElementById('ocrCanvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);

      try {
        const { data } = await Tesseract.recognize(canvas, 'eng');
        const parsed = this._parse(data.text);
        this.close();
        onResult(parsed, data.text);
      } catch (err) {
        hint.textContent = 'Could not read the label. Try again with better lighting.';
        captureBtn.disabled = false;
      }
    };
  },

  close() {
    document.getElementById('ocrOverlay').classList.remove('open');
    if (this._stream) {
      this._stream.getTracks().forEach((t) => t.stop());
      this._stream = null;
    }
  },

  /** Finds the last number on a line following one of the given keywords. */
  _findValue(lines, keywords) {
    for (const line of lines) {
      const lower = line.toLowerCase();
      if (keywords.some((k) => lower.includes(k))) {
        const numbers = line.match(/[\d.]+/g);
        if (numbers && numbers.length) {
          return parseFloat(numbers[numbers.length - 1]);
        }
      }
    }
    return null;
  },

  _parse(text) {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

    const energyKj = this._findValue(lines, ['energy']);
    const protein = this._findValue(lines, ['protein']);
    const fat = this._findValue(lines, ['fat, total', 'total fat', 'fat total']) ?? this._findValue(lines, ['fat']);
    const satFat = this._findValue(lines, ['saturated']);
    const carbs = this._findValue(lines, ['carbohydrate']);
    const sugars = this._findValue(lines, ['sugars']);
    const fibre = this._findValue(lines, ['fibre', 'fiber']);
    const sodium = this._findValue(lines, ['sodium']);

    return {
      calories: energyKj ? Math.round(energyKj / 4.184) : null,
      protein,
      fat,
      satFat,
      carbs,
      sugars,
      fibre,
      sodium,
    };
  },
};

window.OCR = OCR;
