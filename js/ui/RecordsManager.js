import { formatLapTime } from './UIManager.js';

const STORAGE_KEY = 'aerogp_circuit_records_v3';

/**
 * Persists and retrieves Personal Best Lap Records per Circuit in localStorage,
 * recording best lap time, pilot name, and escudería.
 */
export class RecordsManager {
  constructor() {
    this.records = this._load();
  }

  _load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
    } catch {
      // Ignore storage quota / private mode restrictions gracefully
    }
  }

  getRecord(circuitId) {
    return this.records[circuitId] || null;
  }

  getAllRecords() {
    return this.records;
  }

  /**
   * Submits a completed lap time; returns true if it set a new Personal Best for this circuit!
   */
  submitLap(circuitId, lapTimeSec, pilot, team) {
    if (!circuitId || !Number.isFinite(lapTimeSec) || lapTimeSec <= 2) return false;

    const existing = this.records[circuitId];
    if (!existing || lapTimeSec < existing.bestLapSec) {
      this.records[circuitId] = {
        circuitId,
        bestLapSec: lapTimeSec,
        formatted: formatLapTime(lapTimeSec),
        pilotId: pilot.id,
        pilotName: pilot.name,
        pilotShort: pilot.shortName,
        teamId: team.id,
        teamName: team.name,
        teamCode: team.code,
        teamColor: team.primary,
        updatedAt: Date.now()
      };
      this._save();
      return true;
    }
    return false;
  }
}
