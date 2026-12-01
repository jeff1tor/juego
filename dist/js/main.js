import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  PILOTS,
  TEAMS,
  WEATHER_PRESETS,
  getDistinctRivalConfig
} from './config/teamsAndPilots.js';
import { CIRCUITS } from './config/circuits.js';
import { PilotCharacter } from './models/PilotBuilder.js';
import { VehicleRig } from './models/VehicleRig.js';
import { HangarScene } from './world/HangarScene.js';
import { SkyCircuit } from './world/SkyCircuit.js';
import { PodiumScene } from './world/PodiumScene.js';
import { VehicleController } from './physics/VehicleController.js';
import { AIRivalController } from './physics/AIRivalController.js';
import { GamepadManager } from './physics/GamepadManager.js';
import { ChaseCamera } from './camera/ChaseCamera.js';
import { ProceduralAudio } from './audio/ProceduralAudio.js';
import { UIManager } from './ui/UIManager.js';
import { Minimap } from './ui/Minimap.js';
import { TeamRadio } from './ui/TeamRadio.js';
import { TouchControls } from './ui/TouchControls.js';
import { RecordsManager } from './ui/RecordsManager.js';

const QUALITY_KEY = 'aerogp_quality_v3';

function detectIOSDevice() {
  const ua = navigator.userAgent || '';
  const isIOSUA = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isIOSUA || isIPadOS;
}

class AeroGPGame {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.isIOS = detectIOSDevice();
    this.selectedCircuitId = 'classic';
    this.selectedPilotId = 'jeferson';
    this.selectedTeamId = 'ferrari';
    this.selectedWeatherId = 'day';
    this.selectedLaps = 3;
    this.hangarPreviewMode = 'f1';
    this.podiumVehicleMode = 'f1';

    this.qualityLevel = this._loadStoredQuality();

    // States: 'HANGAR' | 'COUNTDOWN' | 'RACING' | 'PAUSED' | 'PHOTO' | 'PODIUM'
    this.gameState = 'HANGAR';
    this._prePauseState = 'RACING';
    this.orientationPaused = false;

    this.countdownTimer = 0;
    this.litRedLights = 0;
    this.lightsOutHoldSec = 0.85;
    this.lightsOutBannerClearTimer = 0;
    this._startRadioFired = false;

    this._advanceSplash(35, 'Generando geometría 3D procedural y materiales PBR...');
    this._initRendererAndScene();
    this._initWorldAndActors();
    this._initSystems();
    this._bindInputs();
    this._applyQualitySettings(this.qualityLevel);
    this._applyWeatherEverywhere();

    // Pre-compile shaders & smoothly dismiss Splash Screen
    this._advanceSplash(85, 'Precompilando iluminación y circuitos antigravedad...');
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Safe fallback
    }
    this._finishSplashScreen();

    this.lastTime = performance.now();
    this.smoothedFps = 60;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);
  }

  _loadStoredQuality() {
    try {
      const saved = window.localStorage.getItem(QUALITY_KEY);
      if (saved === 'high' || saved === 'medium') return saved;
    } catch {
      // Ignore storage errors
    }
    // Automatically default to Medium quality on iOS (iPhone/iPad) for 60 FPS thermal/WebGL stability
    return this.isIOS ? 'medium' : 'high';
  }

  _advanceSplash(pct, text) {
    const bar = document.getElementById('splash-bar-fill');
    const status = document.getElementById('splash-status');
    if (bar) bar.style.width = `${pct}%`;
    if (status && text) status.textContent = text;
  }

  _finishSplashScreen() {
    this._advanceSplash(100, '¡Paddock Hangar listo!');
    const splash = document.getElementById('splash-screen');
    if (splash) {
      setTimeout(() => {
        splash.classList.add('fade-out');
      }, 320);
    }
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.9;
    pmrem.dispose();

    this.skyFog = new THREE.FogExp2(0x9be2ff, 0.00048);
    this.scene.fog = null;

    this.hemiLight = new THREE.HemisphereLight(0xbbe9ff, 0x384966, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.35);
    this.sunLight.position.set(220, 320, 280);
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 950;
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.camera = new THREE.PerspectiveCamera(
      48,
      window.innerWidth / window.innerHeight,
      0.2,
      3600
    );
  }

  _initWorldAndActors() {
    const pilot = PILOTS[this.selectedPilotId];
    const team = TEAMS[this.selectedTeamId];
    const rivalCfg = getDistinctRivalConfig(this.selectedPilotId, this.selectedTeamId);

    this.pilotCharacter = new PilotCharacter(pilot, team);
    this.vehicleRig = new VehicleRig(pilot, team);
    this.rivalRig = new VehicleRig(rivalCfg.pilot, rivalCfg.team);
    this.rivalRig.group.visible = false;

    this.scene.add(this.vehicleRig.worldEffectsGroup);
    this.scene.add(this.rivalRig.worldEffectsGroup);

    this.hangar = new HangarScene(this.pilotCharacter);
    this.scene.add(this.hangar.group);

    this.skyCircuit = new SkyCircuit(this.selectedCircuitId);
    this.scene.add(this.skyCircuit.group);

    this.podium = new PodiumScene();
    this.scene.add(this.podium.group);

    this.hangar.attachVehicle(this.vehicleRig);
    this.hangar.applyTeamTheme(team);
  }

  _initSystems() {
    this.audio = new ProceduralAudio();
    this.records = new RecordsManager();
    this.teamRadio = new TeamRadio(this.audio);

    this.controller = new VehicleController(this.vehicleRig, this.skyCircuit, {
      onTransform: (toMode, bannerMsg, shakeAmt = 0.42) => {
        this.audio.playTransform(toMode);
        this.chaseCam.addShake(shakeAmt);
        this.ui.showBanner(bannerMsg, 2200);
        if (toMode === 'jet') {
          this.teamRadio.onFirstFlight(PILOTS[this.selectedPilotId], TEAMS[this.selectedTeamId]);
        }
      },
      onPerfectStart: () => {
        this.audio.playTurbo();
        this.chaseCam.addShake(0.5);
        this.ui.showBanner('⚡ ¡SALIDA PERFECTA! +IMPULSO MÁXIMO ERS', 2600);
        this._startRadioFired = true;
        this.teamRadio.onRaceStart(PILOTS[this.selectedPilotId], TEAMS[this.selectedTeamId], true);
      },
      onRingPass: (collected, total) => {
        this.audio.playRingBoost();
        this.chaseCam.addShake(0.22);
        this.ui.showBanner(`✨ ARO DE NAVEGACIÓN (${collected}/${total}) // +IMPULSO TURBO`, 1500);
      },
      onDrsPad: () => {
        this.audio.playTurbo();
        this.chaseCam.addShake(0.25);
      },
      onRespawn: (mode, reasonLabel) => {
        this.ui.triggerRespawnFlash();
        this.audio.playRespawnChime();
        this.chaseCam.addShake(0.24);
        this.ui.showBanner(`↺ ${reasonLabel}`, 1400);
        try {
          navigator.vibrate?.([20, 30, 20]);
        } catch {
          // Safe no-op
        }
      },
      onLapComplete: (newLap, totalLaps, lapSec) => {
        const pilot = PILOTS[this.selectedPilotId];
        const team = TEAMS[this.selectedTeamId];
        const isNewRecord = this.records.submitLap(this.selectedCircuitId, lapSec, pilot, team);

        this.audio.playLapComplete();
        const recPrefix = isNewRecord ? '🟣 ¡RÉCORD PERSONAL! ' : '🏁 ';
        this.ui.showBanner(`${recPrefix}VUELTA ${newLap}/${totalLaps} (${lapSec.toFixed(2)}s)`, 2800);

        if (newLap === totalLaps) {
          this.teamRadio.onFinalLap(pilot, team);
        }
      },
      onRaceFinish: (stats) => {
        const pilot = PILOTS[this.selectedPilotId];
        const team = TEAMS[this.selectedTeamId];
        if (stats.bestLapSec !== null) {
          this.records.submitLap(this.selectedCircuitId, stats.bestLapSec, pilot, team);
        }
        this._enterPodiumCeremony(stats);
      }
    });

    this.rivalController = new AIRivalController(this.rivalRig, this.skyCircuit);

    this.chaseCam = new ChaseCamera(this.camera, this.renderer.domElement, this.hangar.origin);
    this.chaseCam.enterHangarMode();

    this.minimap = new Minimap(document.getElementById('hud-minimap'), this.skyCircuit);

    this.touchControls = new TouchControls({
      onAnyInput: () => this.audio.unlock(),
      onOrientationPauseChange: (isPortraitBlocked) => this.setOrientationPaused(isPortraitBlocked),
      onButtonFeedback: (type) => this.audio.playTouchTick(type),
      onAutoAccelChange: (enabled) => {
        this.ui?.setAutoAccelLabel(enabled);
        this.audio.playUiBlip(enabled ? 680 : 420);
        this.ui?.showBanner(enabled ? '⚡ AUTO-ACELERACIÓN ON' : 'AUTO-ACELERACIÓN OFF', 1100);
      },
      onThrottleEdge: (down) => {
        if (this.gameState === 'RACING' || this.gameState === 'COUNTDOWN') {
          this.controller.notifyThrottleEdge(down, performance.now());
        }
      },
      onBoostPress: () => {
        if (this.gameState === 'RACING' && this.controller.turboEnergy > 8) {
          this.audio.playTurbo();
          this.chaseCam.addShake(0.24);
        }
      },
      onTransform: () => {
        if (this.gameState === 'RACING') {
          this.controller.manualToggleTransform();
        }
      }
    });

    this.gamepad = new GamepadManager({
      onAnyInput: () => this.audio.unlock(),
      onConnectionChange: (connected) => this.ui?.setGamepadConnected(connected),
      onThrottleEdge: (down) => {
        if (this.gameState === 'RACING' || this.gameState === 'COUNTDOWN') {
          this.controller.notifyThrottleEdge(down, performance.now());
        }
      },
      onBoostPress: () => {
        if (this.gameState === 'RACING' && this.controller.turboEnergy > 8) {
          this.audio.playTurbo();
          this.chaseCam.addShake(0.24);
        }
      },
      onTransform: () => {
        if (this.gameState === 'RACING') {
          this.controller.manualToggleTransform();
        }
      },
      onCycleCamera: () => this.cycleCameraView(),
      onTogglePause: () => this.togglePause()
    });

    this.ui = new UIManager({
      onSelectCircuit: (circuitId) => {
        if (this.selectedCircuitId === circuitId) return;
        this.selectedCircuitId = circuitId;
        const cCfg = CIRCUITS[circuitId];
        if (cCfg?.recommendedWeather) {
          this.selectedWeatherId = cCfg.recommendedWeather;
        }
        this.audio.playUiBlip(500);
        this.skyCircuit.loadCircuit(circuitId);
        this.minimap.recomputeBounds();
        this._applyWeatherEverywhere();
        this._refreshConfiguration(false);
      },
      onSelectPilot: (pilotId) => {
        this.selectedPilotId = pilotId;
        this.audio.playUiBlip(620);
        this._refreshConfiguration(true);
      },
      onSelectTeam: (teamId) => {
        this.selectedTeamId = teamId;
        this.audio.playUiBlip(480);
        this._refreshConfiguration(false);
      },
      onSelectWeather: (weatherId) => {
        this.selectedWeatherId = weatherId;
        this.audio.playUiBlip(540);
        this._applyWeatherEverywhere();
        this._refreshConfiguration(false);
      },
      onSelectLaps: (laps) => {
        this.selectedLaps = laps;
        this.audio.playUiBlip(580);
        this._refreshConfiguration(false);
      },
      onTogglePreviewVehicle: () => {
        this.hangarPreviewMode = this.vehicleRig.toggleMode();
        this.hangar.setPilotOffsetForVehicle(this.hangarPreviewMode);
        this.chaseCam.adjustHangarDistanceForVehicle(this.hangarPreviewMode);
        this.audio.playTransform(this.hangarPreviewMode);
        this._refreshConfiguration(false);
      },
      onStartRace: () => this.startGrandPrix(),
      onRematch: () => this.startGrandPrix(),
      onReturnHangar: () => this.returnToHangar(),
      onCycleCamera: () => this.cycleCameraView(),
      onTogglePause: () => this.togglePause(),
      onResumeRace: () => this.resumeFromPause(),
      onEnterPhotoMode: () => this.enterPhotoMode(),
      onExitPhotoMode: () => this.exitPhotoMode(),
      onToggleQuality: () => {
        const next = this.qualityLevel === 'high' ? 'medium' : 'high';
        this._applyQualitySettings(next, true);
        this.audio.playUiBlip(520);
      },
      onToggleTouchMode: () => {
        const active = this.touchControls.toggleManualOverride();
        this.ui.setTouchButtonLabel(active);
        if (this.gameState === 'RACING' || this.gameState === 'COUNTDOWN') {
          this.touchControls.syncVisibility(true, this.vehicleRig.currentMode === 'jet');
        }
        this.audio.playUiBlip(520);
      },
      onToggleAutoAccel: () => {
        const enabled = this.touchControls.toggleAutoAccel();
        this.ui.setAutoAccelLabel(enabled);
        this.audio.playUiBlip(enabled ? 680 : 420);
      },
      onTogglePodiumVehicle: () => {
        if (this.gameState !== 'PODIUM' || !this._activePodiumWinnerRig) return;
        this.podiumVehicleMode = this._activePodiumWinnerRig.toggleMode();
        this.audio.playTransform(this.podiumVehicleMode);
        this.ui.syncPodiumVehiclePills(this.podiumVehicleMode);
      },
      onManualTransform: () => {
        if (this.gameState === 'RACING') {
          this.controller.manualToggleTransform();
        }
      },
      onToggleMute: () => {
        const muted = this.audio.toggleMute();
        this.ui.setMutedState(muted);
      }
    });

    this.ui.setTouchButtonLabel(this.touchControls.isActive());
    this.ui.setAutoAccelLabel(this.touchControls.autoAccel);
    this._refreshConfiguration(false);
  }

  _applyQualitySettings(level, persist = false) {
    this.qualityLevel = level === 'medium' ? 'medium' : 'high';
    if (persist) {
      try {
        window.localStorage.setItem(QUALITY_KEY, this.qualityLevel);
      } catch {
        // Ignore storage errors
      }
    }

    const isHigh = this.qualityLevel === 'high';
    // Strictly cap pixelRatio <= 2 everywhere (and <= 1.25 on iOS Medium for crisp 60 FPS!)
    const targetDpr = isHigh
      ? Math.min(window.devicePixelRatio || 1, 2)
      : Math.min(window.devicePixelRatio || 1, this.isIOS ? 1.25 : 1);
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.shadowMap.enabled = isHigh;
    this.sunLight.castShadow = isHigh;

    this.skyCircuit?.setQualityLevel(this.qualityLevel);
    this.ui?.setQualityLabel(this.qualityLevel);
  }

  setOrientationPaused(isPortraitBlocked) {
    this.orientationPaused = Boolean(isPortraitBlocked);
    if (this.orientationPaused) {
      this.audio.setRacingActive(false);
    } else if (this.gameState === 'RACING' || this.gameState === 'COUNTDOWN') {
      this.audio.setRacingActive(true);
      this.touchControls.syncVisibility(true, this.vehicleRig.currentMode === 'jet');
    }
  }

  _applyWeatherEverywhere() {
    const preset = WEATHER_PRESETS[this.selectedWeatherId] || WEATHER_PRESETS.day;
    this.skyCircuit.applyWeather(preset);

    this.sunLight.color.setHex(preset.sunLightColor);
    this.sunLight.intensity = preset.sunIntensity;
    this.hemiLight.color.setHex(preset.hemiSky);
    this.hemiLight.groundColor.setHex(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    this.skyFog.color.setHex(preset.fogColor);
    this.skyFog.density = preset.fogDensity;

    this.scene.environmentIntensity = preset.envIntensity;
    this.renderer.toneMappingExposure = preset.exposure;

    this.vehicleRig.setNightMode(preset.nightMode);
    this.rivalRig.setNightMode(preset.nightMode);
  }

  _refreshConfiguration(triggerPilotWave = false) {
    const pilot = PILOTS[this.selectedPilotId];
    const team = TEAMS[this.selectedTeamId];
    const rivalCfg = getDistinctRivalConfig(this.selectedPilotId, this.selectedTeamId);

    this.pilotCharacter.applyConfiguration(pilot, team, triggerPilotWave);
    this.vehicleRig.applyConfiguration(pilot, team);
    this.rivalController.applyRivalConfiguration(rivalCfg.pilot, rivalCfg.team);
    this.hangar.applyTeamTheme(team);

    this.ui.syncSelection(
      pilot,
      team,
      this.hangarPreviewMode,
      this.selectedWeatherId,
      this.selectedLaps,
      this.selectedCircuitId,
      this.records.getAllRecords()
    );
  }

  cycleCameraView() {
    if (this.gameState !== 'RACING' && this.gameState !== 'COUNTDOWN') return;
    const view = this.chaseCam.cycleRaceCameraView();
    this.ui.setCameraLabel(view.label);
    this.audio.playUiBlip(660);
    this.ui.showBanner(`🎥 CÁMARA DE TRANSMISIÓN // ${view.label}`, 1400);
  }

  togglePause() {
    if (this.gameState === 'RACING' || this.gameState === 'COUNTDOWN') {
      this._prePauseState = this.gameState;
      this.gameState = 'PAUSED';
      this.audio.setRacingActive(false);
      this.touchControls.syncVisibility(false);
      this.ui.setScreen('PAUSED');
      this.audio.playUiBlip(440);
    } else if (this.gameState === 'PAUSED') {
      this.resumeFromPause();
    } else if (this.gameState === 'PHOTO') {
      this.exitPhotoMode();
    }
  }

  resumeFromPause() {
    if (this.gameState !== 'PAUSED' && this.gameState !== 'PHOTO') return;
    if (this.gameState === 'PHOTO') {
      this.chaseCam.exitPhotoMode(this.controller);
    }
    this.gameState = this._prePauseState || 'RACING';
    this.audio.setRacingActive(true);
    this.ui.setScreen('RACING');
    this.touchControls.syncVisibility(true, this.vehicleRig.currentMode === 'jet');
    this.audio.playUiBlip(580);
  }

  enterPhotoMode() {
    if (this.gameState !== 'PAUSED') return;
    this.gameState = 'PHOTO';
    this.chaseCam.enterPhotoMode(this.controller);
    this.ui.setScreen('PHOTO');
    this.audio.playUiBlip(640);
  }

  exitPhotoMode() {
    if (this.gameState !== 'PHOTO') return;
    this.chaseCam.exitPhotoMode(this.controller);
    this.gameState = 'PAUSED';
    this.ui.setScreen('PAUSED');
    this.audio.playUiBlip(480);
  }

  startGrandPrix() {
    this.audio.unlock();
    this.audio.playTransform('f1');

    this._applyWeatherEverywhere();
    this._refreshConfiguration(false);

    this.podium.hide();
    this.hangar.group.visible = false;
    this.scene.fog = this.skyFog;

    this.vehicleRig.group.visible = true;
    this.rivalRig.group.visible = true;
    this.scene.add(this.vehicleRig.group);
    this.scene.add(this.rivalRig.group);

    this.controller.resetToStartGrid(this.selectedLaps);
    this.rivalController.resetToStartGrid();
    this.teamRadio.resetRaceState(2);
    this._startRadioFired = false;

    // Preserve user's chosen race camera label
    this.ui.setCameraLabel(this.chaseCam.getCurrentViewInfo().label);

    this.gameState = 'COUNTDOWN';
    this.countdownTimer = -0.85;
    this.litRedLights = 0;
    this.lightsOutHoldSec = 0.72 + Math.random() * 0.38;
    this.lightsOutBannerClearTimer = 0;

    this.skyCircuit.setStartGantryLights(0, false);
    this.ui.setStartLightsState({ visible: true, redCount: 0, lightsOut: false });
    this.ui.setScreen('RACING');
    this.touchControls.syncVisibility(true, false);

    this.chaseCam.startTransitionToRace(this.controller);
    this.audio.setRacingActive(true);
  }

  _updateCountdown(dt) {
    this.countdownTimer += dt;
    if (this.countdownTimer < 0) return;

    const lightInterval = 0.62;
    const targetLights = Math.min(5, Math.floor(this.countdownTimer / lightInterval) + 1);

    if (targetLights > this.litRedLights && this.litRedLights < 5) {
      this.litRedLights = targetLights;
      this.skyCircuit.setStartGantryLights(this.litRedLights, false);
      this.ui.setStartLightsState({ visible: true, redCount: this.litRedLights, lightsOut: false });
      this.audio.playCountdownBeep(false);
    }

    const allFiveLitTime = 4 * lightInterval;
    if (this.litRedLights === 5 && this.countdownTimer >= allFiveLitTime + this.lightsOutHoldSec) {
      this.gameState = 'RACING';
      this.skyCircuit.setStartGantryLights(0, true);
      this.ui.setStartLightsState({ visible: true, redCount: 0, lightsOut: true });
      this.lightsOutBannerClearTimer = 1.1;

      this.audio.playCountdownBeep(true);
      this.chaseCam.addShake(0.32);
      this.controller.onLightsOut(performance.now());

      // Trigger start Team Radio after 0.55s if Perfect Start didn't already trigger it
      setTimeout(() => {
        if (this.gameState === 'RACING' && !this._startRadioFired) {
          this._startRadioFired = true;
          this.teamRadio.onRaceStart(
            PILOTS[this.selectedPilotId],
            TEAMS[this.selectedTeamId],
            false
          );
        }
      }, 550);
    }
  }

  _enterPodiumCeremony(stats) {
    if (this.gameState === 'PODIUM') return;
    this.gameState = 'PODIUM';

    this.audio.setRacingActive(false);
    this.audio.playVictoryFanfare();
    this.ui.setStartLightsState({ visible: false });
    this.touchControls.syncVisibility(false);

    const playerTelemetry = this.controller.getTelemetry(this.rivalController);
    const rivalAlreadyFinished = this.rivalController.finished;
    const playerWon = !rivalAlreadyFinished && playerTelemetry.position === 1;

    const playerPilot = PILOTS[this.selectedPilotId];
    const playerTeam = TEAMS[this.selectedTeamId];
    const rivalCfg = getDistinctRivalConfig(this.selectedPilotId, this.selectedTeamId);

    // Celebratory Team Radio message!
    this.teamRadio.onFinishLine(playerWon, playerPilot, playerTeam, rivalCfg.pilot);

    const winnerRig = playerWon ? this.vehicleRig : this.rivalRig;
    const loserRig = playerWon ? this.rivalRig : this.vehicleRig;

    loserRig.clearTrails();
    loserRig.group.visible = false;
    this.rivalController.tagSprite.visible = false;

    this.podiumVehicleMode = 'f1';
    this._activePodiumWinnerRig = winnerRig;

    this.podium.presentWinners({
      winnerRig,
      winnerPilot: playerWon ? playerPilot : rivalCfg.pilot,
      winnerTeam: playerWon ? playerTeam : rivalCfg.team,
      secondPilot: playerWon ? rivalCfg.pilot : playerPilot,
      secondTeam: playerWon ? rivalCfg.team : playerTeam
    });

    this.chaseCam.enterPodiumMode(this.podium.origin);

    const weather = WEATHER_PRESETS[this.selectedWeatherId] || WEATHER_PRESETS.day;
    const circuit = CIRCUITS[this.selectedCircuitId] || CIRCUITS.classic;
    const gapSec = rivalAlreadyFinished && this.rivalController.finishTimeSec
      ? stats.totalTimeSec - this.rivalController.finishTimeSec
      : Math.max(0.25, Math.abs(playerTelemetry.deltaSeconds));

    this.ui.presentPodiumUI({
      playerWon,
      playerPilot,
      playerTeam,
      rivalPilot: rivalCfg.pilot,
      rivalTeam: rivalCfg.team,
      totalTimeSec: stats.totalTimeSec,
      bestLapSec: stats.bestLapSec,
      gapSec,
      totalCheckpoints: stats.totalCheckpoints,
      circuitAndWeatherLabel: `${circuit.shortName} • ${weather.shortLabel}`,
      podiumVehicleMode: 'f1'
    });
  }

  returnToHangar() {
    if (this.gameState === 'HANGAR') return;
    if (this.gameState === 'PHOTO') {
      this.chaseCam.exitPhotoMode(this.controller);
    }
    this.audio.playUiBlip(420);
    this.audio.setRacingActive(false);
    this.teamRadio.hideImmediate();
    this.touchControls.syncVisibility(false);

    this.gameState = 'HANGAR';
    this.scene.fog = null;
    this.podium.hide();
    this.hangar.group.visible = true;
    this.ui.setStartLightsState({ visible: false });

    Object.keys(this.controller.keys).forEach((k) => {
      this.controller.keys[k] = false;
    });

    this.rivalRig.clearTrails();
    this.rivalRig.group.visible = false;

    this.vehicleRig.group.visible = true;
    this.hangar.attachVehicle(this.vehicleRig);
    this.vehicleRig.setMode(this.hangarPreviewMode, true);
    this.hangar.setPilotOffsetForVehicle(this.hangarPreviewMode);

    this._refreshConfiguration(false);
    this.chaseCam.enterHangarMode();
    this.chaseCam.adjustHangarDistanceForVehicle(this.hangarPreviewMode);
    this.pilotCharacter.triggerSelectAnimation();
    this.ui.setScreen('HANGAR');
  }

  _bindInputs() {
    // Global iOS Safari AudioContext unlock on first user touchstart / pointerdown
    const unlockAudioOnGesture = () => {
      this.audio.unlock();
    };
    window.addEventListener('touchstart', unlockAudioOnGesture, { capture: true, passive: true });
    window.addEventListener('pointerdown', unlockAudioOnGesture, { capture: true, passive: true });

    // Resume AudioContext cleanly when returning to Safari tab on iOS
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (this.audio.initialized && this.audio.ctx?.state === 'suspended') {
          this.audio.ctx.resume().catch(() => {});
        }
      } else {
        this.touchControls?.resetAll();
      }
    });

    const handleResize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));

    const mapKey = (code, isDown) => {
      if (isDown) this.audio.unlock();
      if (!isDown && code === 'KeyT') this._tHeld = false;
      if (!isDown && code === 'KeyC') this._cHeld = false;
      if (!isDown && (code === 'KeyP' || code === 'Escape')) this._pHeld = false;
      if (!isDown && code === 'KeyH') this._hHeld = false;

      if (isDown && (code === 'KeyP' || code === 'Escape') && !this._pHeld) {
        this._pHeld = true;
        if (['RACING', 'COUNTDOWN', 'PAUSED', 'PHOTO'].includes(this.gameState)) {
          this.togglePause();
          return;
        }
      }

      if (isDown && code === 'KeyH' && !this._hHeld && this.gameState === 'PHOTO') {
        this._hHeld = true;
        this.ui.togglePhotoBarCleanShot();
        return;
      }

      if (this.gameState !== 'RACING' && this.gameState !== 'COUNTDOWN') return;

      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          this.controller.notifyThrottleEdge(isDown, performance.now());
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.controller.keys.backward = isDown;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.controller.keys.left = isDown;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.controller.keys.right = isDown;
          break;
        case 'Space':
          if (
            isDown &&
            this.gameState === 'RACING' &&
            !this.controller.keys.boost &&
            this.controller.turboEnergy > 8
          ) {
            this.audio.playTurbo();
            this.chaseCam.addShake(0.26);
          }
          this.controller.keys.boost = isDown;
          break;
        case 'KeyT':
          if (isDown && !this._tHeld && this.gameState === 'RACING') {
            this._tHeld = true;
            this.controller.manualToggleTransform();
          }
          break;
        case 'KeyC':
          if (isDown && !this._cHeld) {
            this._cHeld = true;
            this.cycleCameraView();
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      mapKey(e.code, true);
    });

    window.addEventListener('keyup', (e) => {
      mapKey(e.code, false);
    });
  }

  _animate(now) {
    requestAnimationFrame(this._animate);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (rawDt > 0) {
      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.35) {
        this.smoothedFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }
    }

    // Reset per-frame analog axes before polling Touch & Gamepad
    this.controller.analog.steer = 0;
    this.controller.analog.pitch = 0;
    this.controller.analog.throttle = 0;
    this.controller.analog.brake = 0;
    this.controller.analog.boost = false;

    const canDriveNow = this.gameState === 'RACING' || this.gameState === 'COUNTDOWN';
    const isRacingLiveFrame = this.gameState === 'RACING';
    const touchUsed = canDriveNow && this.touchControls.applyToController(this.controller, isRacingLiveFrame);
    if (!touchUsed) {
      this.gamepad.poll(this.controller, canDriveNow);
    } else {
      this.gamepad.poll(this.controller, false);
    }

    if (this.gameState === 'HANGAR') {
      this.hangar.update(dt);
      this.vehicleRig.update(dt, {
        speedMetersPerSec: 6,
        steerInput: Math.sin(now * 0.0012) * 0.25,
        boostActive: false,
        thrustRatio: 0.45
      });
      this.chaseCam.update(dt, this.controller);
    } else if (this.gameState === 'PAUSED' || this.gameState === 'PHOTO' || this.orientationPaused) {
      // Simulation is frozen while Paused, in 3D Photo Mode, or waiting for phone rotation!
      this.chaseCam.update(dt, this.controller);
    } else if (this.gameState === 'PODIUM') {
      this.skyCircuit.update(dt);
      this.podium.update(dt, this._activePodiumWinnerRig);
      this.chaseCam.update(dt, this.controller);
    } else {
      // COUNTDOWN or RACING
      const isRacingLive = this.gameState === 'RACING';
      if (!isRacingLive) {
        this._updateCountdown(dt);
      } else if (this.lightsOutBannerClearTimer > 0) {
        this.lightsOutBannerClearTimer -= dt;
        if (this.lightsOutBannerClearTimer <= 0) {
          this.ui.setStartLightsState({ visible: false });
        }
      }

      this.skyCircuit.update(dt);
      this.rivalController.update(dt, {
        racingStarted: isRacingLive,
        playerController: this.controller,
        camera: this.camera,
        totalLaps: this.selectedLaps
      });
      this.controller.update(dt, {
        racingStarted: isRacingLive,
        rivalController: this.rivalController,
        mobileAssist: this.touchControls.isActive()
      });

      if (this.gameState === 'PODIUM') {
        this.renderer.render(this.scene, this.camera);
        return;
      }

      // Sync contextual Touch Pitch arrows & glowing Transform button near portals
      this.touchControls.syncVisibility(true, this.vehicleRig.currentMode === 'jet');

      this.chaseCam.update(dt, this.controller);

      const sunDir = this.skyCircuit.skyMat.uniforms.sunDir.value;
      this.sunLight.position.set(
        this.controller.pos.x + sunDir.x * 240,
        this.controller.pos.y + Math.max(80, sunDir.y * 280),
        this.controller.pos.z + sunDir.z * 240
      );
      this.sunLight.target.position.copy(this.controller.pos);

      const telemetry = this.controller.getTelemetry(this.rivalController);
      telemetry.fps = this.smoothedFps;
      this.touchControls.setTransformHighlight(telemetry.transformHighlighted);
      this.ui.updateHUD(telemetry);
      this.audio.updateContinuous(telemetry);

      // Check Team Radio overtake callouts once racing has started
      if (isRacingLive) {
        const rivalCfg = getDistinctRivalConfig(this.selectedPilotId, this.selectedTeamId);
        this.teamRadio.checkPositionChange(
          telemetry.position,
          PILOTS[this.selectedPilotId],
          TEAMS[this.selectedTeamId],
          rivalCfg.pilot,
          now
        );

        this.minimap.render(
          this.controller,
          this.rivalController,
          TEAMS[this.selectedTeamId],
          rivalCfg.team
        );
      } else {
        const rivalCfg = getDistinctRivalConfig(this.selectedPilotId, this.selectedTeamId);
        this.minimap.render(
          this.controller,
          this.rivalController,
          TEAMS[this.selectedTeamId],
          rivalCfg.team
        );
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.aeroGP = new AeroGPGame();
});
