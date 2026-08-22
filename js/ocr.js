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
    const captureBtn = document.getElementById('ocrCaptureBtn');
    overlay.classList.add('open');
    hint.textContent = 'Fill the frame with the nutrition panel';
    captureBtn.disabled = false; // reset in case a previous run left this disabled

    try {
      this._stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      video.srcObject = this._stream;
    } catch (err) {
      hint.textContent = 'Camera access denied or unavailable.';
      return;
    }

    captureBtn.onclick = async () => {
      // The video can take a moment to actually start producing frames —
      // capturing before then gives a blank 0x0 image and silently fails.
      if (!video.videoWidth) {
        await new Promise((resolve) => {
          video.onloadeddata = resolve;
          setTimeout(resolve, 1500); // fallback so we never hang forever
        });
      }
      if (!video.videoWidth) {
        hint.textContent = 'Camera not ready yet — try again in a second.';
        return;
      }

      hint.textContent = 'Reading label…';
      captureBtn.disabled = true;

      const canvas = document.getElementById('ocrCanvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0);
      this._enhanceForOcr(ctx, canvas.width, canvas.height);

      try {
        const worker = await Tesseract.createWorker('eng');
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        const { data } = await worker.recognize(canvas);
        await worker.terminate();

        const parsed = this._parse(data.text);
        this.close();
        onResult(parsed, data.text);
      } catch (err) {
        hint.textContent = 'Could not read the label. Try again with better lighting.';
        captureBtn.disabled = false;
      }
    };
  },

  /** Grayscale + contrast boost — printed nutrition tables OCR noticeably
   * better this way than off raw colour camera input. */
  _enhanceForOcr(ctx, width, height) {
    const imageData = ctx.getImageData(0, 0, width, height);
    const d = imageData.data;
    const contrast = 1.4;
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const boosted = Math.min(255, Math.max(0, (gray - 128) * contrast + 128));
      d[i] = d[i + 1] = d[i + 2] = boosted;
    }
    ctx.putImageData(imageData, 0, 0);
  },

  close() {
    document.getElementById('ocrOverlay').classList.remove('open');
    if (this._stream) {
      this._stream.getTracks().forEach((t) => t.stop());
      this._stream = null;
    }
  },

  /** Finds a number on a line following one of the given keywords.
   * `position` picks which number to use when a line has more than one —
   * 'last' for a two-column (Per Serving / Per 100g) panel, 'first' for a
   * single-column (Per Serving only) panel. */
  _findValue(lines, keywords, position) {
    for (const line of lines) {
      const lower = line.toLowerCase();
      if (keywords.some((k) => lower.includes(k))) {
        const numbers = line.match(/[\d.]+/g);
        if (numbers && numbers.length) {
          return parseFloat(position === 'first' ? numbers[0] : numbers[numbers.length - 1]);
        }
      }
    }
    return null;
  },

  _findServingGrams(lines) {
    for (const line of lines) {
      const match = line.match(/serving\s*size[^\d]*([\d.]+)\s*(g|ml)/i);
      if (match) return parseFloat(match[1]);
    }
    return null;
  },

  _parse(text) {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const hasPer100gColumn = /100\s*(g|ml)\b/i.test(text);
    const position = hasPer100gColumn ? 'last' : 'first';

    const raw = {
      energyKj: this._findValue(lines, ['energy'], position),
      protein: this._findValue(lines, ['protein'], position),
      fat: this._findValue(lines, ['fat, total', 'total fat', 'fat total'], position) ?? this._findValue(lines, ['fat'], position),
      satFat: this._findValue(lines, ['saturated'], position),
      carbs: this._findValue(lines, ['carbohydrate'], position),
      sugars: this._findValue(lines, ['sugars'], position),
      fibre: this._findValue(lines, ['fibre', 'fiber'], position),
      sodium: this._findValue(lines, ['sodium'], position),
    };

    let scale = 1;
    let note = null;
    if (!hasPer100gColumn) {
      const servingG = this._findServingGrams(lines);
      if (servingG) {
        scale = 100 / servingG;
        note = `Scaled from a ${servingG}g serving size — double-check these.`;
      } else {
        note = "Couldn't find a per-100g column or a serving size — these numbers are likely per serving, not per 100g. Please check the pack.";
      }
    }

    const scaleIf = (v) => (v == null ? null : Math.round(v * scale * 10) / 10);

    return {
      calories: raw.energyKj ? Math.round((raw.energyKj / 4.184) * scale) : null,
      protein: scaleIf(raw.protein),
      fat: scaleIf(raw.fat),
      satFat: scaleIf(raw.satFat),
      carbs: scaleIf(raw.carbs),
      sugars: scaleIf(raw.sugars),
      fibre: scaleIf(raw.fibre),
      sodium: scaleIf(raw.sodium),
      note,
    };
  },
};

window.OCR = OCR;
