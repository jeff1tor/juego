import {
  PILOTS,
  PILOT_ORDER,
  TEAMS,
  TEAM_ORDER,
  WEATHER_PRESETS,
  WEATHER_ORDER,
  LAP_OPTIONS,
  getDistinctRivalConfig
} from '../config/teamsAndPilots.js';
import { CIRCUITS, CIRCUIT_ORDER } from '../config/circuits.js';

/**
 * Complete UI Controller (Phase 3)
 * Coordinates:
 * - Hangar 3D Selectors (3 Circuits + Personal Best Records, Pilots, 6 Escuderías incl. Saray GP Edition,
 *   Vehicle Morph Toggle, Weather, Laps, Graphics Quality, Touch Toggle)
 * - Official F1 Broadcast HUD (P1/P2, Rival Delta, Laps, Camera Toggle, Pause/Photo Button, FPS)
 * - Pause Menu & Free-Orbit 3D Photo Mode Bar
 * - 3D Podium & Standings Screen
 */
export class UIManager {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.bannerTimeout = null;

    this.hangarScreen = document.getElementById('hangar-ui');
    this.raceHud = document.getElementById('race-hud');
    this.pauseScreen = document.getElementById('pause-ui');
    this.podiumScreen = document.getElementById('podium-ui');

    this._cacheElements();
    this._renderSelectors();
    this._bindEvents();
  }

  _cacheElements() {
    this.circuitContainer = document.getElementById('circuit-selector');
    this.pilotContainer = document.getElementById('pilot-selector');
    this.teamContainer = document.getElementById('team-selector');
    this.weatherContainer = document.getElementById('weather-selector');
    this.lapsContainer = document.getElementById('laps-selector');

    this.gamepadBadge = document.getElementById('gamepad-badge');
    this.btnQualityHangar = document.getElementById('btn-quality-hangar');
    this.btnQualityPause = document.getElementById('btn-quality-pause');
    this.btnTouchHangar = document.getElementById('btn-touch-hangar');

    this.pilotBadge = document.getElementById('selected-pilot-badge');
    this.teamCodeChip = document.getElementById('selected-team-code');
    this.previewModelCode = document.getElementById('preview-model-code');
    this.selectedGpChip = document.getElementById('selected-gp-chip');

    this.vtPillF1 = document.getElementById('vt-pill-f1');
    this.vtPillJet = document.getElementById('vt-pill-jet');

    this.specAero = document.getElementById('spec-aero');
    this.specAeroVal = document.getElementById('spec-aero-val');
    this.specPower = document.getElementById('spec-power');
    this.specPowerVal = document.getElementById('spec-power-val');
    this.specGrip = document.getElementById('spec-grip');
    this.specGripVal = document.getElementById('spec-grip-val');

    this.showcaseBar = document.getElementById('showcase-color-bar');
    this.showcaseTeamName = document.getElementById('showcase-team-name');
    this.showcasePilotName = document.getElementById('showcase-pilot-name');
    this.showcaseTeamDesc = document.getElementById('showcase-team-desc');
    this.showcaseRivalInfo = document.getElementById('showcase-rival-info');

    // Race HUD
    this.hudPosBadge = document.getElementById('hud-pos-badge');
    this.hudTeamStripe = document.getElementById('hud-team-stripe');
    this.hudTeamBadge = document.getElementById('hud-team-badge');
    this.hudDriverName = document.getElementById('hud-driver-name');
    this.hudTeamSub = document.getElementById('hud-team-sub');
    this.hudRivalLabel = document.getElementById('hud-rival-label');
    this.hudRivalDelta = document.getElementById('hud-rival-delta');
    this.hudCircuitCaption = document.getElementById('hud-circuit-caption');
    this.hudModePill = document.getElementById('hud-mode-pill');

    this.hudLap = document.getElementById('hud-lap');
    this.hudLapTime = document.getElementById('hud-lap-time');
    this.hudBestLap = document.getElementById('hud-best-lap');
    this.hudRings = document.getElementById('hud-rings');
    this.hudFps = document.getElementById('hud-fps');

    this.btnHudCamera = document.getElementById('btn-hud-camera');

    this.startLightsBox = document.getElementById('hud-start-lights');
    this.startLightPods = Array.from(this.startLightsBox.querySelectorAll('.f1-light-pod'));
    this.startLightsCaption = document.getElementById('f1-lights-caption');

    this.hudBanner = document.getElementById('hud-banner');
    this.hudBannerText = document.getElementById('hud-banner-text');

    this.minimapWeatherTag = document.getElementById('minimap-weather-tag');
    this.controlsTitle = document.getElementById('controls-title');
    this.controlsF1List = document.getElementById('controls-f1-list');
    this.controlsJetList = document.getElementById('controls-jet-list');

    this.hudSlipstreamPill = document.getElementById('hud-slipstream-pill');
    this.hudLandingPill = document.getElementById('hud-landing-pill');

    this.hudSpeedValue = document.getElementById('hud-speed-value');
    this.hudSpeedUnit = document.getElementById('hud-speed-unit');
    this.hudF1Sub = document.getElementById('hud-f1-subtelemetry');
    this.hudJetSub = document.getElementById('hud-jet-subtelemetry');
    this.hudGear = document.getElementById('hud-gear');
    this.hudDrsBadge = document.getElementById('hud-drs-badge');
    this.hudAltitude = document.getElementById('hud-altitude');

    this.hudTurboTitle = document.getElementById('hud-turbo-title');
    this.hudTurboPct = document.getElementById('hud-turbo-pct');
    this.hudTurboFill = document.getElementById('hud-turbo-fill');

    // Pause & Photo Mode
    this.pauseModal = document.getElementById('pause-modal');
    this.photoModeBar = document.getElementById('photo-mode-bar');

    // Podium UI
    this.podiumHeadline = document.getElementById('podium-headline');
    this.podiumSubheadline = document.getElementById('podium-subheadline');
    this.podiumStandings = document.getElementById('podium-standings');
    this.podiumTotalTime = document.getElementById('podium-total-time');
    this.podiumBestLap = document.getElementById('podium-best-lap');
    this.podiumRingsTotal = document.getElementById('podium-rings-total');
    this.podiumWeatherLabel = document.getElementById('podium-weather-label');
    this.podPillF1 = document.getElementById('pod-pill-f1');
    this.podPillJet = document.getElementById('pod-pill-jet');

    this.btnMuteHangar = document.getElementById('btn-mute-hangar');
    this.btnMuteRace = document.getElementById('btn-mute-race');
    this.btnMutePodium = document.getElementById('btn-mute-podium');
  }

  _renderSelectors() {
    // 1. Pilot Cards
    this.pilotContainer.innerHTML = '';
    PILOT_ORDER.forEach((pid) => {
      const p = PILOTS[pid];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pilot-card';
      btn.dataset.pilotId = p.id;
      btn.innerHTML = `
        <div class="pilot-card-top">
          <span class="pilot-num">#${p.number}</span>
          <span class="visor-dot" style="background:${p.visorColor}; box-shadow: 0 0 8px ${p.visorColor}"></span>
        </div>
        <div class="pilot-card-name">${p.name}</div>
        <div class="pilot-card-role">${p.code} • Casco Oficial</div>
      `;
      btn.addEventListener('click', () => this.callbacks.onSelectPilot?.(p.id));
      this.pilotContainer.appendChild(btn);
    });

    // 2. Team Buttons (including Special Unlocked "Saray GP Edition")
    this.teamContainer.innerHTML = '';
    TEAM_ORDER.forEach((tid) => {
      const t = TEAMS[tid];
      const accentVis = t.accent1 === '#14161b' ? t.accent2 : t.accent1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `team-btn ${t.isSpecialUnlocked ? 'special-edition' : ''}`;
      btn.dataset.teamId = t.id;
      btn.innerHTML = `
        <div class="team-swatch">
          <span style="background:${t.primary}"></span>
          <span style="background:${t.secondary}"></span>
          <span style="background:${accentVis}"></span>
        </div>
        <span class="team-btn-title">${t.name}</span>
        ${t.isSpecialUnlocked ? '<span class="special-star-tag">★ ESPECIAL</span>' : ''}
        <span class="team-btn-code">${t.code}</span>
      `;
      btn.addEventListener('click', () => this.callbacks.onSelectTeam?.(t.id));
      this.teamContainer.appendChild(btn);
    });

    // 3. Weather Buttons
    this.weatherContainer.innerHTML = '';
    WEATHER_ORDER.forEach((wid) => {
      const w = WEATHER_PRESETS[wid];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-pill-btn';
      btn.dataset.weatherId = w.id;
      btn.textContent = w.shortLabel;
      btn.addEventListener('click', () => this.callbacks.onSelectWeather?.(w.id));
      this.weatherContainer.appendChild(btn);
    });

    // 4. Laps Buttons
    this.lapsContainer.innerHTML = '';
    LAP_OPTIONS.forEach((laps) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-pill-btn';
      btn.dataset.laps = String(laps);
      btn.textContent = laps === 1 ? '1 VUELTA' : `${laps} VUELTAS`;
      btn.addEventListener('click', () => this.callbacks.onSelectLaps?.(laps));
      this.lapsContainer.appendChild(btn);
    });
  }

  /**
   * Renders the 3 Antigravity Circuit Cards along with their localStorage Personal Best Record!
   */
  renderCircuitCards(selectedCircuitId, recordsMap = {}) {
    this.circuitContainer.innerHTML = '';
    CIRCUIT_ORDER.forEach((cid) => {
      const c = CIRCUITS[cid];
      const rec = recordsMap[cid];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `circuit-card ${cid === selectedCircuitId ? 'active' : ''}`;
      btn.dataset.circuitId = cid;

      const recordHtml = rec
        ? `<div class="circuit-record-line mono">
             <span>🏆 ${rec.formatted}</span>
             <span>${rec.pilotShort} • ${rec.teamCode}</span>
           </div>`
        : `<div class="circuit-record-line empty">
             <span>⏱️ RÉCORD PERSONAL</span>
             <span>--:--.---</span>
           </div>`;

      btn.innerHTML = `
        <div class="circuit-card-top">
          <span class="circuit-card-title">${c.name}</span>
          <span class="circuit-badge">${c.badge}</span>
        </div>
        <div class="circuit-card-desc">${c.description}</div>
        ${recordHtml}
      `;
      btn.addEventListener('click', () => this.callbacks.onSelectCircuit?.(cid));
      this.circuitContainer.appendChild(btn);
    });
  }

  _bindEvents() {
    document.getElementById('btn-toggle-vehicle').addEventListener('click', () => {
      this.callbacks.onTogglePreviewVehicle?.();
    });

    document.getElementById('btn-start-race').addEventListener('click', () => {
      this.callbacks.onStartRace?.();
    });

    document.getElementById('btn-back-hangar').addEventListener('click', () => {
      this.callbacks.onReturnHangar?.();
    });

    document.getElementById('btn-hud-transform').addEventListener('click', () => {
      this.callbacks.onManualTransform?.();
    });

    this.btnHudCamera.addEventListener('click', () => {
      this.callbacks.onCycleCamera?.();
    });

    document.getElementById('btn-hud-pause').addEventListener('click', () => {
      this.callbacks.onTogglePause?.();
    });

    // Pause & Photo Mode controls
    document.getElementById('btn-resume-race').addEventListener('click', () => {
      this.callbacks.onResumeRace?.();
    });

    document.getElementById('btn-enter-photo').addEventListener('click', () => {
      this.callbacks.onEnterPhotoMode?.();
    });

    document.getElementById('btn-exit-photo').addEventListener('click', () => {
      this.callbacks.onExitPhotoMode?.();
    });

    document.getElementById('btn-photo-hide-ui').addEventListener('click', () => {
      this.togglePhotoBarCleanShot();
    });

    document.getElementById('btn-pause-restart').addEventListener('click', () => {
      this.callbacks.onRematch?.();
    });

    document.getElementById('btn-pause-hangar').addEventListener('click', () => {
      this.callbacks.onReturnHangar?.();
    });

    // Quality & Touch toggles
    const handleQuality = () => this.callbacks.onToggleQuality?.();
    this.btnQualityHangar.addEventListener('click', handleQuality);
    this.btnQualityPause.addEventListener('click', handleQuality);

    this.btnTouchHangar.addEventListener('click', () => {
      this.callbacks.onToggleTouchMode?.();
    });

    // Podium actions
    document.getElementById('btn-rematch').addEventListener('click', () => {
      this.callbacks.onRematch?.();
    });

    document.getElementById('btn-podium-hangar').addEventListener('click', () => {
      this.callbacks.onReturnHangar?.();
    });

    document.getElementById('btn-podium-toggle-vehicle').addEventListener('click', () => {
      this.callbacks.onTogglePodiumVehicle?.();
    });

    const handleMute = () => this.callbacks.onToggleMute?.();
    this.btnMuteHangar.addEventListener('click', handleMute);
    this.btnMuteRace.addEventListener('click', handleMute);
    this.btnMutePodium.addEventListener('click', handleMute);
  }

  syncSelection(pilot, team, previewMode, weatherId = 'day', totalLaps = 3, circuitId = 'classic', recordsMap = {}) {
    const primaryUI = team.id === 'mercedes'
      ? '#00d2be'
      : team.id === 'saray_gp'
        ? '#f5c542'
        : team.primary;
    const accentUI = team.accent1 === '#14161b' ? '#ff8000' : team.accent1;
    document.documentElement.style.setProperty('--team-primary', primaryUI);
    document.documentElement.style.setProperty('--team-accent', accentUI);

    this.renderCircuitCards(circuitId, recordsMap);

    this.pilotContainer.querySelectorAll('.pilot-card').forEach((el) => {
      el.classList.toggle('active', el.dataset.pilotId === pilot.id);
    });
    this.teamContainer.querySelectorAll('.team-btn').forEach((el) => {
      el.classList.toggle('active', el.dataset.teamId === team.id);
    });
    this.weatherContainer.querySelectorAll('.mini-pill-btn').forEach((el) => {
      el.classList.toggle('active', el.dataset.weatherId === weatherId);
    });
    this.lapsContainer.querySelectorAll('.mini-pill-btn').forEach((el) => {
      el.classList.toggle('active', Number(el.dataset.laps) === totalLaps);
    });

    const weather = WEATHER_PRESETS[weatherId] || WEATHER_PRESETS.day;
    const circuit = CIRCUITS[circuitId] || CIRCUITS.classic;

    this.pilotBadge.textContent = `${pilot.code} #${pilot.number}`;
    this.teamCodeChip.textContent = team.code;
    this.selectedGpChip.textContent = `${totalLaps === 1 ? '1 VUELTA' : `${totalLaps} VUELTAS`} • ${weather.shortLabel}`;
    this.minimapWeatherTag.textContent = weather.shortLabel;
    this.hudCircuitCaption.textContent = circuit.shortName;

    const isJet = previewMode === 'jet';
    this.vtPillF1.classList.toggle('active', !isJet);
    this.vtPillJet.classList.toggle('active', isJet);
    this.previewModelCode.textContent = isJet ? team.airlinerCode : team.chassisCode;

    const specs = isJet ? team.telemetrySpecs.jet : team.telemetrySpecs.f1;
    this.specAero.style.width = `${specs.aero}%`;
    this.specAeroVal.textContent = specs.aero;
    this.specPower.style.width = `${specs.power}%`;
    this.specPowerVal.textContent = specs.power;
    this.specGrip.style.width = `${specs.grip}%`;
    this.specGripVal.textContent = specs.grip;

    const rivalCfg = getDistinctRivalConfig(pilot.id, team.id);
    this.showcaseBar.style.background = primaryUI;
    this.showcaseTeamName.textContent = team.name.toUpperCase();
    this.showcasePilotName.innerHTML = `${pilot.name.toUpperCase()} <span>#${pilot.number}</span>`;
    this.showcaseTeamDesc.textContent = team.description;
    this.showcaseRivalInfo.textContent = `⚔️ RIVAL IA: ${rivalCfg.pilot.name.toUpperCase()} #${rivalCfg.pilot.number} (${rivalCfg.team.name.toUpperCase()})`;

    this.hudTeamStripe.style.background = primaryUI;
    this.hudTeamBadge.style.background = team.primary;
    this.hudTeamBadge.textContent = team.code;
    this.hudDriverName.textContent = pilot.name.toUpperCase();
    this.hudTeamSub.textContent = `${team.name.toUpperCase()} • #${pilot.number}`;
    this.hudRivalLabel.textContent = `VS ${rivalCfg.pilot.shortName} (${rivalCfg.team.code})`;
  }

  setCameraLabel(viewLabel) {
    this.btnHudCamera.textContent = `🎥 [C] ${viewLabel}`;
  }

  setQualityLabel(qualityLevel) {
    const txt = qualityLevel === 'medium' ? 'MEDIA' : 'ALTA';
    this.btnQualityHangar.textContent = `⚙️ CALIDAD: ${txt}`;
    this.btnQualityPause.textContent = `⚙️ CALIDAD GRÁFICA: ${txt}`;
  }

  setTouchButtonLabel(isTouchActive) {
    this.btnTouchHangar.textContent = isTouchActive ? '📱 TÁCTIL: ON' : '📱 TÁCTIL: OFF';
  }

  setGamepadConnected(isConnected) {
    this.gamepadBadge?.classList.toggle('hidden', !isConnected);
  }

  setScreen(screenName) {
    this.hangarScreen.classList.toggle('active', screenName === 'HANGAR');
    this.raceHud.classList.toggle('active', screenName === 'RACING');
    this.pauseScreen.classList.toggle('active', screenName === 'PAUSED' || screenName === 'PHOTO');
    this.podiumScreen.classList.toggle('active', screenName === 'PODIUM');

    if (screenName === 'PAUSED') {
      this.pauseModal.classList.remove('hidden');
      this.photoModeBar.classList.add('hidden');
      this.photoModeBar.classList.remove('clean-shot');
    } else if (screenName === 'PHOTO') {
      this.pauseModal.classList.add('hidden');
      this.photoModeBar.classList.remove('hidden');
      this.photoModeBar.classList.remove('clean-shot');
    }
  }

  togglePhotoBarCleanShot() {
    this.photoModeBar.classList.toggle('clean-shot');
  }

  setStartLightsState({ visible, redCount = 0, lightsOut = false }) {
    this.startLightsBox.classList.toggle('hidden', !visible);
    if (!visible) return;

    this.startLightPods.forEach((pod, idx) => {
      pod.classList.toggle('red-on', !lightsOut && idx < redCount);
      pod.classList.toggle('go-green', lightsOut);
    });

    this.startLightsCaption.textContent = lightsOut
      ? '🟢 ¡LUCES FUERA! ¡ARRANCA EL GRAN PREMIO!'
      : '🔴 SECUENCIA FIA // PULSA [W] AL APAGARSE LAS LUCES PARA SALIDA PERFECTA';
  }

  setMutedState(isMuted) {
    const label = isMuted ? '🔇 SILENCIADO' : '🔊 AUDIO ON';
    this.btnMuteHangar.textContent = label;
    this.btnMuteRace.textContent = label;
    this.btnMutePodium.textContent = label;
  }

  showBanner(message, durationMs = 2400) {
    this.hudBannerText.textContent = message;
    this.hudBanner.classList.add('visible');
    if (this.bannerTimeout) clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => {
      this.hudBanner.classList.remove('visible');
    }, durationMs);
  }

  updateHUD(telemetry) {
    const isJet = telemetry.isJet;

    const isP1 = telemetry.position === 1;
    this.hudPosBadge.textContent = isP1 ? 'P1' : 'P2';
    this.hudPosBadge.className = `f1-pos-badge ${isP1 ? 'pos-p1' : 'pos-p2'}`;

    const delta = telemetry.deltaSeconds;
    const sign = delta > 0 ? '+' : '';
    this.hudRivalDelta.textContent = `${sign}${delta.toFixed(1)}s`;
    this.hudRivalDelta.className = `rival-delta-val mono ${delta <= 0 ? 'ahead' : 'behind'}`;

    this.hudModePill.textContent = isJet ? 'MODO VUELO' : 'MODO F1';
    this.hudModePill.className = `mode-pill ${isJet ? 'mode-jet' : 'mode-f1'}`;

    this.controlsTitle.textContent = isJet
      ? 'CONTROLES // AVIÓN COMERCIAL'
      : 'CONTROLES // MODO F1';
    this.controlsF1List.classList.toggle('hidden', isJet);
    this.controlsJetList.classList.toggle('hidden', !isJet);

    this.hudSlipstreamPill.classList.toggle('hidden', !telemetry.slipstreamActive);
    this.hudLandingPill.classList.toggle('hidden', !telemetry.landingAssistActive);

    this.hudSpeedValue.textContent = isJet ? telemetry.knots : telemetry.kmh;
    this.hudSpeedUnit.textContent = isJet ? 'NUDOS' : 'KM/H';

    this.hudF1Sub.classList.toggle('hidden', isJet);
    this.hudJetSub.classList.toggle('hidden', !isJet);

    if (!isJet) {
      this.hudGear.textContent = telemetry.gear;
      this.hudDrsBadge.classList.toggle('active', telemetry.boostActive);
      this.hudTurboTitle.textContent = 'TURBO ERS / DRS';
    } else {
      this.hudAltitude.textContent = `${telemetry.altitudeMeters.toLocaleString('es-ES')} M`;
      this.hudTurboTitle.textContent = 'POTENCIA DE TURBINAS';
    }

    const pct = Math.round(telemetry.turboEnergy);
    this.hudTurboPct.textContent = `${pct}%`;
    this.hudTurboFill.style.width = `${pct}%`;

    this.hudLap.textContent = `${telemetry.lap} / ${telemetry.totalLaps}`;
    this.hudLapTime.textContent = formatLapTime(telemetry.lapTimeSec);
    if (telemetry.bestLapSec !== null) {
      this.hudBestLap.textContent = `MEJOR: ${formatLapTime(telemetry.bestLapSec)}`;
    } else {
      this.hudBestLap.textContent = 'MEJOR: --:--.---';
    }
    this.hudRings.textContent = `${telemetry.ringsCollected} / ${telemetry.ringsTotal}`;
    if (this.hudFps && telemetry.fps) {
      this.hudFps.textContent = `${telemetry.fps} FPS`;
    }
  }

  presentPodiumUI({
    playerWon,
    playerPilot,
    playerTeam,
    rivalPilot,
    rivalTeam,
    totalTimeSec,
    bestLapSec,
    gapSec,
    totalCheckpoints,
    circuitAndWeatherLabel,
    podiumVehicleMode = 'f1'
  }) {
    this.podiumHeadline.textContent = playerWon
      ? '🏆 ¡VICTORIA EN EL GRAN PREMIO!'
      : '🏁 FINAL DE CARRERA — 2° LUGAR';

    const winnerPilot = playerWon ? playerPilot : rivalPilot;
    const winnerTeam = playerWon ? playerTeam : rivalTeam;
    const secondPilot = playerWon ? rivalPilot : playerPilot;
    const secondTeam = playerWon ? rivalTeam : playerTeam;

    this.podiumSubheadline.textContent = `${winnerPilot.name.toUpperCase()} DOMINA CON ${winnerTeam.name.toUpperCase()}`;

    const winnerTimeStr = formatLapTime(playerWon ? totalTimeSec : Math.max(1, totalTimeSec - Math.abs(gapSec)));
    const gapStr = `+${Math.max(0.1, Math.abs(gapSec)).toFixed(2)}s`;

    this.podiumStandings.innerHTML = `
      <div class="standing-row winner">
        <span class="st-pos">P1</span>
        <span class="st-badge" style="background:${winnerTeam.primary}">${winnerTeam.code}</span>
        <div class="st-driver">
          <strong>${winnerPilot.name} #${winnerPilot.number}</strong>
          <small>${winnerTeam.name}</small>
        </div>
        <span class="st-time mono">${winnerTimeStr}</span>
      </div>
      <div class="standing-row">
        <span class="st-pos">P2</span>
        <span class="st-badge" style="background:${secondTeam.primary}">${secondTeam.code}</span>
        <div class="st-driver">
          <strong>${secondPilot.name} #${secondPilot.number}</strong>
          <small>${secondTeam.name}</small>
        </div>
        <span class="st-time mono" style="color:#ffb088">${gapStr}</span>
      </div>
    `;

    this.podiumTotalTime.textContent = formatLapTime(totalTimeSec);
    this.podiumBestLap.textContent = bestLapSec !== null ? formatLapTime(bestLapSec) : formatLapTime(totalTimeSec);
    this.podiumRingsTotal.textContent = String(totalCheckpoints);
    this.podiumWeatherLabel.textContent = circuitAndWeatherLabel;

    this.syncPodiumVehiclePills(podiumVehicleMode);
    this.setScreen('PODIUM');
  }

  syncPodiumVehiclePills(mode) {
    const isJet = mode === 'jet';
    this.podPillF1.classList.toggle('active', !isJet);
    this.podPillJet.classList.toggle('active', isJet);
  }
}

export function formatLapTime(sec) {
  const totalMs = Math.max(0, Math.floor(sec * 1000));
  const minutes = Math.floor(totalMs / 60000);
  const seconds = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}
