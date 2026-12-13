// Pictures, shared by the business logo (flow 22) and the marketplace listing photo (flow 6). One implementation: the field (its label,
// tile, buttons, help and message), the file handling, and the draft's copy of the picture. A file the manager picks is drawn into a
// small square PNG and kept for this draft in the browser (sessionStorage), so a screen can show it again. Nothing is sent anywhere.
import {esc, button} from './ui.js';

export const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];
export const PICTURE_ACCEPT = PICTURE_TYPES.join(',');
// A picked picture is drawn into a square this size before it is kept: twice the 96 px tile, so it stays sharp.
export const PICTURE_DRAW = 192;

// The picture as a square PNG data URL: centred, no larger than PICTURE_DRAW, keeping its proportions. Rejects a file the browser
// cannot read as an image.
export function readPicture(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const iw = img.naturalWidth || PICTURE_DRAW;
      const ih = img.naturalHeight || PICTURE_DRAW;
      const scale = Math.min(PICTURE_DRAW / iw, PICTURE_DRAW / ih);
      const w = iw * scale;
      const h = ih * scale;
      const canvas = document.createElement('canvas');
      canvas.width = PICTURE_DRAW;
      canvas.height = PICTURE_DRAW;
      canvas.getContext('2d').drawImage(img, (PICTURE_DRAW - w) / 2, (PICTURE_DRAW - h) / 2, w, h);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('not an image'));
    };
    img.src = url;
  });
}

// The picture kept for a draft under key, or '' when there is none (or the browser does not keep it).
export function keptPicture(key) {
  try {
    return sessionStorage.getItem(key) || '';
  } catch (err) {
    return '';
  }
}

// Keeps a picture for a draft under key. Returns false when the browser will not keep it.
export function keepPicture(key, dataUrl) {
  try {
    sessionStorage.setItem(key, dataUrl);
    return true;
  } catch (err) {
    return false;
  }
}

// The field: a label, the tile and its buttons, the help line, the message line and the hidden file input. prefix names the element
// ids: <prefix>-field, -label, -tile, -actions, -pick (the Upload or Replace button), -error and -file. It is built once with its screen;
// the tile and the buttons are redrawn by the screen.
export function pictureFieldHtml({prefix, label, help, className = 'form-field'}) {
  return `<div class="${className} picture-field" id="${prefix}-field" role="group" aria-labelledby="${prefix}-label">` +
    `<p class="field-label" id="${prefix}-label">${esc(label)}</p>` +
    `<div class="picture-row"><div id="${prefix}-tile"></div><div class="btn-row" id="${prefix}-actions"></div></div>` +
    `<p class="field-help">${esc(help)}</p>` +
    `<p class="field-error" id="${prefix}-error" role="alert" hidden></p>` +
    `<input type="file" id="${prefix}-file" accept="${PICTURE_ACCEPT}" hidden>` +
    `</div>`;
}

// The field's buttons: Upload when there is no picture; Replace and the screen's Remove button (removeHtml) when there is one.
export function pictureActionsHtml({prefix, hasPicture, add, replace, removeHtml = ''}) {
  return hasPicture
    ? button({label: replace, variant: 'secondary', id: `${prefix}-pick`}) + removeHtml
    : button({label: add, variant: 'secondary', id: `${prefix}-pick`});
}

// Wires a picture field once per screen. The Upload or Replace button (redrawn with the screen, so it is caught from the document)
// opens the file picker; a file picked goes to onFile, and the input is cleared so the same file can be picked again.
export function bindPicture(prefix, onFile) {
  const input = document.getElementById(`${prefix}-file`);
  document.addEventListener('click', e => {
    if (e.target.closest(`#${prefix}-pick`)) input.click();
  });
  input.addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) onFile(file);
  });
}

// Initials for a placeholder: the first letter of the first two words ("Al Noor Markets" gives "AN").
export function initialsOf(name) {
  return String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}
