// localStorage persistence — the museum remembers your decisions between visits.
const KEY = 'museum-of-almost/v1';

const EMPTY = () => ({ choices: {}, myLine: '', wallLines: [], muted: false, endingsSeen: [] });

export class MuseumState {
  constructor() {
    this.data = EMPTY();
    this.memoryOnly = false;
    this.load();
  }

  load() {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.data = { ...EMPTY(), ...parsed };
        if (!this.data.choices || typeof this.data.choices !== 'object') this.data.choices = {};
        if (!Array.isArray(this.data.wallLines)) this.data.wallLines = [];
      }
    } catch (e) {
      this.memoryOnly = true;
    }
  }

  save() {
    if (this.memoryOnly) return;
    try { window.localStorage.setItem(KEY, JSON.stringify(this.data)); }
    catch (e) { this.memoryOnly = true; }
  }

  getChoice(id) { return this.data.choices[id] || null; }

  setChoice(id, choice) {
    if (choice == null) delete this.data.choices[id];
    else this.data.choices[id] = choice;
    this.save();
  }

  clearChoices() {
    this.data.choices = {};
    this.data.myLine = '';
    this.save();
  }

  get myLine() { return this.data.myLine || ''; }
  setMyLine(text) { this.data.myLine = text || ''; this.save(); }

  get wallLines() { return this.data.wallLines; }
  addWallLine(text) {
    const line = String(text || '').trim().slice(0, 90);
    if (!line) return false;
    if (!this.data.wallLines.includes(line)) this.data.wallLines.push(line);
    this.save();
    return true;
  }

  get muted() { return !!this.data.muted; }
  setMuted(v) { this.data.muted = !!v; this.save(); }

  noteEnding(kind) {
    if (!this.data.endingsSeen.includes(kind)) { this.data.endingsSeen.push(kind); this.save(); }
  }
}
