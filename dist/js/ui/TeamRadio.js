/**
 * Official F1 Broadcast "TEAM RADIO" Controller
 * Displays discreet animated waveform notifications with team colors and triggers
 * contextual pit-wall radio messages at key race moments.
 */
export class TeamRadio {
  constructor(audio) {
    this.audio = audio;
    this.box = document.getElementById('hud-team-radio');
    this.teamTag = document.getElementById('radio-team-tag');
    this.speakerEl = document.getElementById('radio-speaker');
    this.msgEl = document.getElementById('radio-message');
    this.bars = this.box ? Array.from(this.box.querySelectorAll('.radio-wave-bar')) : [];

    this.hideTimer = null;
    this.lastOvertakeTimestamp = 0;
    this.firstFlightAnnounced = false;
    this.lastKnownPosition = null;
  }

  resetRaceState(initialPosition = 2) {
    this.firstFlightAnnounced = false;
    this.lastKnownPosition = initialPosition;
    this.lastOvertakeTimestamp = performance.now();
    this.hideImmediate();
  }

  hideImmediate() {
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (this.box) {
      this.box.classList.remove('visible');
    }
  }

  transmit({ team, speaker = 'INGENIERO DE PISTA', message, durationMs = 4000 }) {
    if (!this.box) return;

    const accent = team.id === 'mercedes'
      ? '#00d2be'
      : team.id === 'saray_gp'
        ? '#f5c542'
        : team.primary;

    this.box.style.setProperty('--radio-color', accent);
    this.teamTag.textContent = `${team.code} RADIO`;
    this.teamTag.style.background = team.primary;
    this.speakerEl.textContent = speaker;
    this.msgEl.textContent = `“${message}”`;

    this.bars.forEach((b) => {
      b.style.background = accent;
    });

    this.box.classList.add('visible');
    this.audio?.playTeamRadioBeep();

    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => {
      this.box.classList.remove('visible');
    }, durationMs);
  }

  onRaceStart(pilot, team, isPerfectStart) {
    const msg = isPerfectStart
      ? `¡Qué salida perfecta, ${pilot.name}! Reacción de campeonato, empuja a fondo.`
      : `Buena arrancada, ${pilot.name}. Mantén el ritmo y prepara el DRS.`;
    this.transmit({ team, speaker: `${team.shortName} // PIT WALL`, message: msg, durationMs: 3800 });
  }

  onFirstFlight(pilot, team) {
    if (this.firstFlightAnnounced) return;
    this.firstFlightAnnounced = true;
    this.transmit({
      team,
      speaker: `${team.shortName} // CONTROL DE VUELO`,
      message: 'Despegue confirmado, tren arriba. Alinea los aros luminosos para máxima propulsión.',
      durationMs: 4200
    });
  }

  checkPositionChange(currentPos, playerPilot, playerTeam, rivalPilot, nowMs = performance.now()) {
    if (this.lastKnownPosition === null) {
      this.lastKnownPosition = currentPos;
      return;
    }
    if (currentPos !== this.lastKnownPosition) {
      // Debounce rapid side-by-side swaps (minimum 5.5s between overtake radio calls)
      if (nowMs - this.lastOvertakeTimestamp > 5500) {
        this.lastOvertakeTimestamp = nowMs;
        this.lastKnownPosition = currentPos;
        if (currentPos === 1) {
          this.transmit({
            team: playerTeam,
            speaker: `${playerTeam.shortName} // INGENIERO`,
            message: `¡Gran adelantamiento sobre ${rivalPilot.name}! Tienes aire limpio en P1.`,
            durationMs: 4000
          });
        } else {
          this.transmit({
            team: playerTeam,
            speaker: `${playerTeam.shortName} // INGENIERO`,
            message: `${rivalPilot.name} pasa a P1. Entra en su rebufo y ataca con DRS.`,
            durationMs: 4000
          });
        }
      }
    }
  }

  onFinalLap(pilot, team) {
    this.transmit({
      team,
      speaker: `${team.shortName} // PIT WALL`,
      message: `Última vuelta, dale todo ${pilot.name.split(' ')[0]}. Vacía el ERS hasta la meta.`,
      durationMs: 4200
    });
  }

  onFinishLine(playerWon, playerPilot, playerTeam, rivalPilot) {
    if (playerWon) {
      const customPraise = playerPilot.id === 'saray'
        ? '¡P1, Saray Molina! ¡Victoria legendaria en asfalto y cielo, eres la campeona absoluta!'
        : '¡Sí, Jeferson Daniel, P1! ¡Victoria magistral de principio a fin, carrera perfecta!';
      this.transmit({
        team: playerTeam,
        speaker: `${playerTeam.shortName} // DIRECTOR DE EQUIPO`,
        message: customPraise,
        durationMs: 5200
      });
    } else {
      this.transmit({
        team: playerTeam,
        speaker: `${playerTeam.shortName} // INGENIERO`,
        message: `Bandera a cuadros, P2. Gran triunfo hoy de ${rivalPilot.name}, ¡vamos por la revancha!`,
        durationMs: 4800
      });
    }
  }
}
