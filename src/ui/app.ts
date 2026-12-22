import { getItemDef } from '../game/blocks';
import { canCraft, craftRecipe, RECIPES } from '../game/crafting';
import { GameEngine, HudSnapshot } from '../game/engine';
import { hashString } from '../game/noise';
import { deleteWorld, listWorlds, loadWorld } from '../game/storage';
import {
  Difficulty,
  GraphicsQuality,
  InventorySlot,
  PlayMode,
  ShadowQuality,
  TextureQuality,
  WorldGenPreset,
} from '../game/types';

type ActiveScreen = 'none' | 'modes' | 'create' | 'load' | 'settings' | 'credits';
type SettingsTab = 'graphics' | 'audio' | 'controls' | 'gameplay' | 'display';

export class UIController {
  private readonly root: HTMLElement;
  private readonly engine: GameEngine;

  private activeScreen: ActiveScreen = 'none';
  private settingsTab: SettingsTab = 'graphics';
  private selectedModeForCreate: PlayMode = 'survival';
  private craftFilter: 'all' | 'building' | 'tools' | 'survival' | 'materials' = 'all';
  private dragFromIdx: number | null = null;
  private hoveredSlotIdx: number | null = null;
  private confirmDeleteId: string | null = null;
  private toastTimer = 0;

  // Cached DOM refs
  private elUnderwater!: HTMLElement;
  private elHurt!: HTMLElement;
  private elMenu!: HTMLElement;
  private elModes!: HTMLElement;
  private elHud!: HTMLElement;
  private elPause!: HTMLElement;
  private elInv!: HTMLElement;
  private elDeath!: HTMLElement;
  private elModal!: HTMLElement;
  private elToast!: HTMLElement;

  // HUD refs
  private elHeartsRow!: HTMLElement;
  private elHpVal!: HTMLElement;
  private elFoodFill!: HTMLElement;
  private elFoodVal!: HTMLElement;
  private elBarsPanel!: HTMLElement;
  private elHotbar!: HTMLElement;
  private elXpWrap!: HTMLElement;
  private elTargetBadge!: HTMLElement;
  private elBreakWrap!: HTMLElement;
  private elBreakFill!: HTMLElement;
  private elOxygenRow!: HTMLElement;
  private elLocTop!: HTMLElement;
  private elLocCoords!: HTMLElement;
  private elStatusMode!: HTMLElement;
  private elStatusSub!: HTMLElement;
  private elFpsPill!: HTMLElement;
  private elLockHint!: HTMLElement;
  private elSpectatorBanner!: HTMLElement;

  // Menu telemetry refs
  private elWtMain!: HTMLElement;
  private elWtSub!: HTMLElement;

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;

    this.buildShell();
    this.engine.onHudUpdate((snap) => this.updateHud(snap));
    this.engine.onInventoryChange(() => {
      this.renderHotbar();
      if (this.engine.mode === 'inventory') this.renderInventoryPanel();
    });
    this.engine.onToast((msg) => this.showToast(msg));

    this.renderHotbar();
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div class="vignette underwater" id="vig-water"></div>
      <div class="vignette hurt" id="vig-hurt"></div>

      <!-- Handcrafted Asymmetrical Main Menu -->
      <div class="menu-screen" id="menu-screen">
        <div class="menu-top-left">
          <div class="brand-eyebrow">Sandbox Survival</div>
          <div class="brand-title">VOXELCRAFT</div>
          <div class="brand-rule"></div>
          <div class="brand-sub">Explore • Build • Endure</div>
        </div>

        <nav class="nav-rail">
          <button class="nav-item primary" id="btn-play">Play</button>
          <button class="nav-item" id="btn-modes">Game Modes</button>
          <button class="nav-item" id="btn-load">Worlds</button>
          <button class="nav-item" id="btn-settings">Settings</button>
          <button class="nav-item" id="btn-credits">Credits</button>
          <button class="nav-item muted" id="btn-quit">Quit</button>
        </nav>

        <div class="menu-bottom">
          <div class="menu-version">VOXELCRAFT BUILD 2.4 • THREE.JS PBR</div>
          <div class="world-telemetry">
            <div class="wt-label">Active World</div>
            <div class="wt-main" id="wt-main">Frontier Valley</div>
            <div class="wt-sub" id="wt-sub">Day 1 • Plains • Seed 420819</div>
          </div>
        </div>
      </div>

      <!-- Dedicated Game Mode Selection Screen -->
      <div class="modes-screen hidden" id="modes-screen">
        <div class="screen-head">
          <div>
            <div class="screen-eyebrow">New Expedition</div>
            <div class="screen-title">Select Game Mode</div>
          </div>
          <button class="btn small" id="modes-back">Back</button>
        </div>

        <div class="modes-grid">
          <div class="mode-card creative">
            <div>
              <div class="mode-tag">No Limits • Peaceful</div>
              <div class="mode-name">Creative</div>
              <div class="mode-desc">Build anything. Explore without limits across towering mountains and rivers.</div>
              <ul class="mode-features">
                <li>Unlimited blocks & full building palette</li>
                <li>Free flight (F or double-tap Space)</li>
                <li>Instant block breaking</li>
                <li>No hunger, damage, or hostile mobs</li>
              </ul>
            </div>
            <button class="btn accent" data-select-mode="creative">Select Creative</button>
          </div>

          <div class="mode-card survival">
            <div>
              <div class="mode-tag">Standard • Balanced</div>
              <div class="mode-name">Survival</div>
              <div class="mode-desc">Explore, gather, craft and survive through shifting days and dangerous nights.</div>
              <ul class="mode-features">
                <li>Health, hunger & natural regeneration</li>
                <li>Resource gathering & 20 crafting recipes</li>
                <li>Tools with durability & ore progression</li>
                <li>Hostile mobs at night • Respawn enabled</li>
              </ul>
            </div>
            <button class="btn accent" data-select-mode="survival">Select Survival</button>
          </div>

          <div class="mode-card hardcore">
            <div>
              <div class="mode-tag">One Life • Locked Hard</div>
              <div class="mode-name">Hardcore</div>
              <div class="mode-desc">One world. One life. Every decision matters in an unforgiving wilderness.</div>
              <ul class="mode-features">
                <li>Permanent death — no respawning</li>
                <li>Difficulty locked to Hard</li>
                <li>Stronger mobs & faster hunger drain</li>
                <li>Spectator mode unlocked after death</li>
              </ul>
            </div>
            <button class="btn danger" data-select-mode="hardcore">Select Hardcore</button>
          </div>
        </div>
      </div>

      <!-- Active HUD -->
      <div id="hud" class="hidden">
        <div class="hud-top-left">
          <div class="status-card">
            <div class="status-mode" id="status-mode">Survival</div>
            <div class="status-sub" id="status-sub">Exploring</div>
          </div>
        </div>

        <div class="hud-top-right">
          <div class="loc-card">
            <div class="loc-top" id="loc-top">Day 1 • Plains</div>
            <div class="loc-coords" id="loc-coords">X 0  Y 34  Z 0</div>
          </div>
          <div class="fps-pill hidden" id="hud-fps">60 FPS</div>
        </div>

        <div class="spectator-banner hidden" id="spectator-banner">Spectator Mode — Fallen Hardcore World (ESC to Exit)</div>
        <div class="target-badge hidden" id="hud-target">Grass Block</div>
        <div class="crosshair"></div>
        <div class="lock-hint hidden" id="hud-lock-hint">Click to resume mouse control</div>

        <div class="hud-bottom">
          <div class="break-bar-wrap hidden" id="break-wrap"><div class="break-bar-fill" id="break-fill"></div></div>
          <div class="survival-strip" id="bars-panel">
            <div class="survival-left">
              <div class="meter-head"><span>Health</span><span id="hp-val">20 / 20</span></div>
              <div class="hearts-row" id="hearts-row"></div>
            </div>
            <div class="survival-right">
              <div class="oxygen-row hidden" id="oxygen-row"></div>
              <div class="hunger-bar-wrap">
                <div class="meter-head"><span>Hunger</span><span id="food-val">20 / 20</span></div>
                <div class="meter-track"><div class="meter-fill food" id="food-fill" style="width:100%"></div></div>
              </div>
            </div>
          </div>
          <div class="xp-wrap" id="xp-wrap"><div class="xp-fill" style="width:46%"></div><span class="xp-level">7</span></div>
          <div class="hotbar" id="hotbar"></div>
        </div>
      </div>

      <!-- Handcrafted Asymmetrical Pause / Exit Screen -->
      <div class="pause-screen hidden" id="pause-screen">
        <div class="pause-header">
          <div class="pause-eyebrow">Session Suspended</div>
          <div class="pause-title">PAUSED</div>
          <div class="pause-rule"></div>
          <div class="pause-world-meta" id="pause-world-meta">Frontier Valley • Survival • Day 1</div>
        </div>

        <nav class="nav-rail">
          <button class="nav-item primary" id="btn-resume">Resume</button>
          <button class="nav-item" id="btn-pause-settings">Settings</button>
          <button class="nav-item" id="btn-save-quit">Save & Quit</button>
          <button class="nav-item muted" id="btn-return-menu">Exit to Main Menu</button>
        </nav>

        <div class="pause-footer">
          <div class="pause-hint">Press ESC to return to world</div>
          <div class="pause-keys">
            <span><kbd>WASD</kbd> Move</span>
            <span><kbd>V / F5</kbd> Camera</span>
            <span><kbd>E</kbd> Inventory</span>
            <span><kbd>/</kbd> Cheats</span>
            <span><kbd>F</kbd> Flight</span>
          </div>
        </div>
      </div>

      <!-- Inventory & Crafting -->
      <div class="overlay dim hidden" id="inv-screen">
        <div class="surface inv-panel" id="inv-panel-content"></div>
      </div>

      <!-- Death / Hardcore Permanent Death Screen -->
      <div class="overlay dim hidden" id="death-screen">
        <div class="surface modal-card" style="width:min(420px,90vw);text-align:center;border-top-color:var(--crimson-bright);" id="death-content"></div>
      </div>

      <!-- Modal (Create World / Load World / Settings / Credits) -->
      <div class="overlay dim hidden" id="modal-screen">
        <div class="surface modal-card" id="modal-content"></div>
      </div>

      <div class="cmd-overlay hidden" id="cmd-overlay">
        <div class="cmd-log hidden" id="cmd-log"></div>
        <input class="cmd-input" id="cmd-input" type="text" placeholder="Type /help, /gamemode creative, /give diamond_axe, /time set day, /heal, /fly ..." />
      </div>

      <div class="toast hidden" id="toast"></div>
    `;

    this.elUnderwater = this.root.querySelector('#vig-water')!;
    this.elHurt = this.root.querySelector('#vig-hurt')!;
    this.elMenu = this.root.querySelector('#menu-screen')!;
    this.elModes = this.root.querySelector('#modes-screen')!;
    this.elHud = this.root.querySelector('#hud')!;
    this.elPause = this.root.querySelector('#pause-screen')!;
    this.elInv = this.root.querySelector('#inv-screen')!;
    this.elDeath = this.root.querySelector('#death-screen')!;
    this.elModal = this.root.querySelector('#modal-screen')!;
    this.elToast = this.root.querySelector('#toast')!;

    this.elHeartsRow = this.root.querySelector('#hearts-row')!;
    this.elHpVal = this.root.querySelector('#hp-val')!;
    this.elFoodFill = this.root.querySelector('#food-fill')!;
    this.elFoodVal = this.root.querySelector('#food-val')!;
    this.elBarsPanel = this.root.querySelector('#bars-panel')!;
    this.elHotbar = this.root.querySelector('#hotbar')!;
    this.elXpWrap = this.root.querySelector('#xp-wrap')!;
    this.elTargetBadge = this.root.querySelector('#hud-target')!;
    this.elBreakWrap = this.root.querySelector('#break-wrap')!;
    this.elBreakFill = this.root.querySelector('#break-fill')!;
    this.elOxygenRow = this.root.querySelector('#oxygen-row')!;
    this.elLocTop = this.root.querySelector('#loc-top')!;
    this.elLocCoords = this.root.querySelector('#loc-coords')!;
    this.elStatusMode = this.root.querySelector('#status-mode')!;
    this.elStatusSub = this.root.querySelector('#status-sub')!;
    this.elFpsPill = this.root.querySelector('#hud-fps')!;
    this.elLockHint = this.root.querySelector('#hud-lock-hint')!;
    this.elSpectatorBanner = this.root.querySelector('#spectator-banner')!;
    this.elWtMain = this.root.querySelector('#wt-main')!;
    this.elWtSub = this.root.querySelector('#wt-sub')!;

    // Main Menu navigation
    this.root.querySelector('#btn-play')!.addEventListener('click', () => {
      this.closeOverlays();
      this.engine.enterPlayMode();
    });
    this.root.querySelector('#btn-modes')!.addEventListener('click', () => this.openScreen('modes'));
    this.root.querySelector('#btn-load')!.addEventListener('click', () => this.openScreen('load'));
    this.root.querySelector('#btn-settings')!.addEventListener('click', () => this.openScreen('settings'));
    this.root.querySelector('#btn-credits')!.addEventListener('click', () => this.openScreen('credits'));
    this.root.querySelector('#btn-quit')!.addEventListener('click', () => {
      this.showToast('You can safely close this browser tab to quit.');
    });

    // Mode selection buttons
    this.root.querySelector('#modes-back')!.addEventListener('click', () => this.closeOverlays());
    this.root.querySelectorAll('[data-select-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedModeForCreate = (btn as HTMLElement).dataset.selectMode as PlayMode;
        this.openScreen('create');
      });
    });

    // Pause buttons
    this.root.querySelector('#btn-resume')!.addEventListener('click', () => this.engine.enterPlayMode());
    this.root.querySelector('#btn-pause-settings')!.addEventListener('click', () => this.openScreen('settings'));
    this.root.querySelector('#btn-save-quit')!.addEventListener('click', async () => {
      await this.engine.saveCurrentWorld();
      this.engine.returnToMenu();
    });
    this.root.querySelector('#btn-return-menu')!.addEventListener('click', () => this.engine.returnToMenu());

    // Death/Pause/Menu listeners complete — bind global `/` and `T` cheat command console!
    const cmdOverlay = this.root.querySelector('#cmd-overlay') as HTMLElement;
    const cmdInput = this.root.querySelector('#cmd-input') as HTMLInputElement;
    const cmdLog = this.root.querySelector('#cmd-log') as HTMLElement;

    const closeCmd = (resume = true) => {
      cmdOverlay.classList.add('hidden');
      cmdInput.blur();
      if (resume && this.engine.mode === 'paused') {
        this.engine.enterPlayMode();
      }
    };

    window.addEventListener('keydown', (e) => {
      if ((e.key === '/' || e.code === 'KeyT') && cmdOverlay.classList.contains('hidden') && this.engine.mode === 'playing') {
        e.preventDefault();
        this.engine.pauseGame();
        cmdOverlay.classList.remove('hidden');
        cmdInput.value = e.key === '/' ? '/' : '';
        cmdLog.textContent = 'Cheats ready — type /help for commands';
        cmdLog.classList.remove('hidden');
        setTimeout(() => cmdInput.focus(), 10);
      } else if (e.code === 'Escape' && !cmdOverlay.classList.contains('hidden')) {
        e.preventDefault();
        closeCmd(true);
      }
    });

    cmdInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Enter') {
        const res = this.engine.executeCommand(cmdInput.value);
        if (res) {
          cmdLog.textContent = res;
          cmdLog.classList.remove('hidden');
        }
        cmdInput.value = '';
        closeCmd(true);
      } else if (e.code === 'Escape') {
        closeCmd(true);
      }
    });
  }

  private showToast(msg: string): void {
    this.elToast.textContent = msg;
    this.elToast.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.elToast.classList.add('hidden'), 2600);
  }

  private closeOverlays(): void {
    this.activeScreen = 'none';
    this.elModes.classList.add('hidden');
    this.elModal.classList.add('hidden');
  }

  private openScreen(screen: ActiveScreen): void {
    this.activeScreen = screen;
    this.elModes.classList.toggle('hidden', screen !== 'modes');
    this.elModal.classList.toggle('hidden', screen === 'none' || screen === 'modes');

    if (screen === 'create') this.renderCreateWorldModal();
    else if (screen === 'load') void this.renderLoadWorldModal();
    else if (screen === 'settings') this.renderSettingsModal();
    else if (screen === 'credits') this.renderCreditsModal();
  }

  private renderCreateWorldModal(): void {
    const content = this.elModal.querySelector('#modal-content')!;
    const mode = this.selectedModeForCreate;
    const isHardcore = mode === 'hardcore';
    const isCreative = mode === 'creative';

    content.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">Create World</div>
        <button class="btn small" id="m-close">✕</button>
      </div>
      ${isHardcore ? `
        <div class="hc-warning">
          <strong>WARNING — PERMANENT DEATH:</strong> In Hardcore Mode you have only one life. Difficulty is locked to Hard. If you die, this world can never be resumed in play mode again (Spectator Mode only).
          <label class="hc-confirm"><input type="checkbox" id="hc-ack" /> I understand and accept permanent death</label>
        </div>
      ` : ''}
      <div class="field">
        <label>World Name</label>
        <input class="input" id="cw-name" type="text" value="${isHardcore ? 'Iron Trial' : isCreative ? 'Architect Realm' : 'Timber Ridge'}" maxlength="32" />
      </div>
      <div class="form-grid">
        <div class="field">
          <label>Game Mode</label>
          <select class="select" id="cw-mode">
            <option value="creative" ${mode === 'creative' ? 'selected' : ''}>Creative</option>
            <option value="survival" ${mode === 'survival' ? 'selected' : ''}>Survival</option>
            <option value="hardcore" ${mode === 'hardcore' ? 'selected' : ''}>Hardcore</option>
          </select>
        </div>
        <div class="field">
          <label>Difficulty</label>
          <select class="select" id="cw-diff" ${isHardcore || isCreative ? 'disabled' : ''}>
            <option value="easy">Easy</option>
            <option value="normal" ${!isHardcore ? 'selected' : ''}>Normal</option>
            <option value="hard" ${isHardcore ? 'selected' : ''}>Hard (Locked)</option>
          </select>
        </div>
        <div class="field">
          <label>World Generation</label>
          <select class="select" id="cw-gen">
            <option value="standard">Standard Terrain</option>
            <option value="amplified">Amplified Peaks</option>
            <option value="flat">Flat Builder</option>
          </select>
        </div>
        <div class="field">
          <label>Seed (optional)</label>
          <input class="input" id="cw-seed" type="text" placeholder="Random seed" maxlength="24" />
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn" id="m-back">Back</button>
        <button class="btn ${isHardcore ? 'danger' : 'accent'}" id="cw-create" ${isHardcore ? 'disabled' : ''}>Create World</button>
      </div>
    `;

    const selMode = content.querySelector('#cw-mode') as HTMLSelectElement;
    selMode.addEventListener('change', () => {
      this.selectedModeForCreate = selMode.value as PlayMode;
      this.renderCreateWorldModal();
    });

    const btnCreate = content.querySelector('#cw-create') as HTMLButtonElement;
    if (isHardcore) {
      const ack = content.querySelector('#hc-ack') as HTMLInputElement;
      ack.addEventListener('change', () => {
        btnCreate.disabled = !ack.checked;
      });
    }

    content.querySelector('#m-close')!.addEventListener('click', () => this.closeOverlays());
    content.querySelector('#m-back')!.addEventListener('click', () => this.openScreen('modes'));
    btnCreate.addEventListener('click', () => {
      const name = (content.querySelector('#cw-name') as HTMLInputElement).value.trim() || 'New World';
      const rawSeed = (content.querySelector('#cw-seed') as HTMLInputElement).value.trim();
      const seed = rawSeed ? (/^\d+$/.test(rawSeed) ? Number(rawSeed) : hashString(rawSeed)) : Math.floor(Math.random() * 99999999);
      const diff = (content.querySelector('#cw-diff') as HTMLSelectElement).value as Difficulty;
      const gen = (content.querySelector('#cw-gen') as HTMLSelectElement).value as WorldGenPreset;
      this.closeOverlays();
      this.engine.startNewWorld(name, seed, mode, isHardcore ? 'hard' : diff, gen);
    });
  }

  private async renderLoadWorldModal(): Promise<void> {
    const content = this.elModal.querySelector('#modal-content')!;
    content.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">Saved Worlds</div>
        <button class="btn small" id="m-close">✕</button>
      </div>
      <div class="world-list" id="world-list"><div class="empty-note">Loading saved worlds...</div></div>
      <div class="modal-actions">
        <button class="btn" id="m-back">Back</button>
        <button class="btn accent" id="m-new">New World</button>
      </div>
    `;
    content.querySelector('#m-close')!.addEventListener('click', () => this.closeOverlays());
    content.querySelector('#m-back')!.addEventListener('click', () => this.closeOverlays());
    content.querySelector('#m-new')!.addEventListener('click', () => this.openScreen('modes'));

    const listEl = content.querySelector('#world-list')!;
    const worlds = await listWorlds();
    if (worlds.length === 0) {
      listEl.innerHTML = `<div class="empty-note">No saved worlds yet. Start an expedition and save from the Pause menu.</div>`;
      return;
    }

    listEl.innerHTML = '';
    for (const w of worlds) {
      const pm: PlayMode = w.playMode ?? 'survival';
      const dead = pm === 'hardcore' && !!w.hardcoreDead;
      const date = new Date(w.lastPlayed).toLocaleDateString();
      const row = document.createElement('div');
      row.className = 'world-item';
      const isConfirming = this.confirmDeleteId === w.id;

      row.innerHTML = `
        <div class="world-thumb">
          ${w.previewDataUrl ? `<img src="${w.previewDataUrl}" alt="${w.name}" />` : `<span>${pm.toUpperCase()}</span>`}
        </div>
        <div>
          <div class="world-name">
            <span>${w.name}</span>
            <span class="mode-pill ${dead ? 'dead' : pm}">${dead ? 'FALLEN' : pm}</span>
          </div>
          <div class="world-meta">Day ${w.dayCount} • Seed ${w.seed} • ${date}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn ${dead ? 'danger' : 'accent'} small" data-play="${w.id}">${dead ? 'Spectate' : 'Play'}</button>
          <button class="btn ${isConfirming ? 'danger' : ''} small" data-del="${w.id}">${isConfirming ? 'Confirm' : 'Delete'}</button>
        </div>
      `;

      row.querySelector('[data-play]')!.addEventListener('click', async () => {
        const data = await loadWorld(w.id);
        if (data) {
          this.confirmDeleteId = null;
          this.closeOverlays();
          this.engine.loadSavedWorld(data);
        }
      });
      row.querySelector('[data-del]')!.addEventListener('click', async () => {
        if (this.confirmDeleteId === w.id) {
          await deleteWorld(w.id);
          this.confirmDeleteId = null;
          void this.renderLoadWorldModal();
        } else {
          this.confirmDeleteId = w.id;
          void this.renderLoadWorldModal();
        }
      });
      listEl.appendChild(row);
    }
  }

  private renderSettingsModal(): void {
    const s = this.engine.settings;
    const content = this.elModal.querySelector('#modal-content')!;
    const tabs: Array<{ id: SettingsTab; label: string }> = [
      { id: 'graphics', label: 'Graphics' },
      { id: 'audio', label: 'Audio' },
      { id: 'controls', label: 'Controls' },
      { id: 'gameplay', label: 'Gameplay' },
      { id: 'display', label: 'Display' },
    ];

    let bodyHtml = '';
    if (this.settingsTab === 'graphics') {
      bodyHtml = `
        <div class="form-grid">
          <div class="field">
            <label>Preset</label>
            <select class="select" id="set-quality">
              <option value="low" ${s.graphicsQuality === 'low' ? 'selected' : ''}>Low</option>
              <option value="medium" ${s.graphicsQuality === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${s.graphicsQuality === 'high' ? 'selected' : ''}>High</option>
              <option value="ultra" ${s.graphicsQuality === 'ultra' ? 'selected' : ''}>Ultra</option>
              <option value="custom" ${s.graphicsQuality === 'custom' ? 'selected' : ''}>Custom</option>
            </select>
          </div>
          <div class="field">
            <label>Shadow Quality</label>
            <select class="select" id="set-shadow">
              <option value="off" ${s.shadowQuality === 'off' ? 'selected' : ''}>Off</option>
              <option value="low" ${s.shadowQuality === 'low' ? 'selected' : ''}>Low</option>
              <option value="medium" ${s.shadowQuality === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${s.shadowQuality === 'high' ? 'selected' : ''}>High</option>
            </select>
          </div>
          <div class="field">
            <label>Texture Quality</label>
            <select class="select" id="set-tex">
              <option value="crisp" ${s.textureQuality === 'crisp' ? 'selected' : ''}>Crisp Voxel</option>
              <option value="smooth" ${s.textureQuality === 'smooth' ? 'selected' : ''}>Smooth Filtered</option>
            </select>
          </div>
          <div class="field">
            <label>Render Distance <span class="val" id="val-rd">${s.renderDistance} ch</span></label>
            <input type="range" id="set-rd" min="3" max="10" step="1" value="${s.renderDistance}" />
          </div>
        </div>
        <div class="toggle-row"><span>Cinematic Bloom</span><input type="checkbox" id="set-bloom" ${s.bloomEnabled ? 'checked' : ''} /></div>
        <div class="toggle-row"><span>Ambient Occlusion</span><input type="checkbox" id="set-ao" ${s.ambientOcclusion ? 'checked' : ''} /></div>
      `;
    } else if (this.settingsTab === 'audio') {
      bodyHtml = `
        <div class="field">
          <label>Master Volume <span class="val" id="val-vol">${Math.round(s.masterVolume * 100)}%</span></label>
          <input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.masterVolume}" />
        </div>
        <p style="font-size:12px;color:var(--text-muted);margin-top:8px;">Includes procedural footsteps, breaking/placement SFX, wind ambience, birdsong, water splashes, and combat cues.</p>
      `;
    } else if (this.settingsTab === 'controls') {
      bodyHtml = `
        <div class="field">
          <label>Mouse Sensitivity <span class="val" id="val-sens">${s.mouseSensitivity.toFixed(1)}×</span></label>
          <input type="range" id="set-sens" min="0.2" max="2.5" step="0.1" value="${s.mouseSensitivity}" />
        </div>
        <div class="toggle-row"><span>Invert Mouse Y</span><input type="checkbox" id="set-invy" ${s.invertY ? 'checked' : ''} /></div>
        <div class="section-label">Keybindings</div>
        <div class="controls-grid">
          <div class="ctrl-item"><span>Move</span><kbd>WASD</kbd></div>
          <div class="ctrl-item"><span>Jump / Ascend</span><kbd>SPACE</kbd></div>
          <div class="ctrl-item"><span>Sprint</span><kbd>SHIFT</kbd></div>
          <div class="ctrl-item"><span>Toggle Flight (Creative)</span><kbd>F / 2×SPACE</kbd></div>
          <div class="ctrl-item"><span>Descend (Flight)</span><kbd>C / CTRL</kbd></div>
          <div class="ctrl-item"><span>1st / 3rd Person</span><kbd>V / F5</kbd></div>
          <div class="ctrl-item"><span>Inventory / Craft</span><kbd>E</kbd></div>
        </div>
      `;
    } else if (this.settingsTab === 'gameplay') {
      bodyHtml = `
        <div class="field">
          <label>Field of View <span class="val" id="val-fov">${s.fov}°</span></label>
          <input type="range" id="set-fov" min="60" max="100" step="1" value="${s.fov}" />
        </div>
        <div class="toggle-row"><span>Show FPS Counter</span><input type="checkbox" id="set-fps" ${s.showFps ? 'checked' : ''} /></div>
      `;
    } else {
      bodyHtml = `
        <div class="toggle-row">
          <span>Fullscreen Mode</span>
          <button class="btn small" id="set-fs">Toggle Fullscreen</button>
        </div>
        <p style="font-size:12px;color:var(--text-muted);margin-top:10px;">Resolution automatically adapts to your window and selected graphics preset.</p>
      `;
    }

    content.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">Settings</div>
        <button class="btn small" id="m-close">✕</button>
      </div>
      <div class="tab-strip">
        ${tabs.map((t) => `<button class="tab-btn ${this.settingsTab === t.id ? 'active' : ''}" data-stab="${t.id}">${t.label}</button>`).join('')}
      </div>
      <div>${bodyHtml}</div>
      <div class="modal-actions">
        <button class="btn" id="m-cancel">Close</button>
        <button class="btn accent" id="set-save">Apply</button>
      </div>
    `;

    content.querySelector('#m-close')!.addEventListener('click', () => this.closeOverlays());
    content.querySelector('#m-cancel')!.addEventListener('click', () => this.closeOverlays());
    content.querySelectorAll('[data-stab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.settingsTab = (b as HTMLElement).dataset.stab as SettingsTab;
        this.renderSettingsModal();
      });
    });

    const bindRange = (id: string, valId: string, fmt: (v: number) => string) => {
      const inp = content.querySelector(id) as HTMLInputElement | null;
      const out = content.querySelector(valId);
      if (inp && out) inp.addEventListener('input', () => (out.textContent = fmt(Number(inp.value))));
    };
    bindRange('#set-rd', '#val-rd', (v) => `${v} ch`);
    bindRange('#set-vol', '#val-vol', (v) => `${Math.round(v * 100)}%`);
    bindRange('#set-sens', '#val-sens', (v) => `${v.toFixed(1)}×`);
    bindRange('#set-fov', '#val-fov', (v) => `${v}°`);

    const fsBtn = content.querySelector('#set-fs');
    fsBtn?.addEventListener('click', () => {
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
      else void document.exitFullscreen?.();
    });

    const selPreset = content.querySelector('#set-quality') as HTMLSelectElement | null;
    if (selPreset) {
      const selShadow = content.querySelector('#set-shadow') as HTMLSelectElement;
      const chkBloom = content.querySelector('#set-bloom') as HTMLInputElement;
      const chkAO = content.querySelector('#set-ao') as HTMLInputElement;
      const inpRd = content.querySelector('#set-rd') as HTMLInputElement;
      selPreset.addEventListener('change', () => {
        const p = selPreset.value as GraphicsQuality;
        if (p === 'low') { selShadow.value = 'off'; chkBloom.checked = false; chkAO.checked = false; inpRd.value = '4'; }
        else if (p === 'medium') { selShadow.value = 'medium'; chkBloom.checked = false; chkAO.checked = true; inpRd.value = '5'; }
        else if (p === 'high') { selShadow.value = 'high'; chkBloom.checked = true; chkAO.checked = true; inpRd.value = '6'; }
        else if (p === 'ultra') { selShadow.value = 'high'; chkBloom.checked = true; chkAO.checked = true; inpRd.value = '8'; }
        const out = content.querySelector('#val-rd');
        if (out) out.textContent = `${inpRd.value} ch`;
      });
    }

    content.querySelector('#set-save')!.addEventListener('click', () => {
      const next = { ...this.engine.settings };
      const q = content.querySelector('#set-quality') as HTMLSelectElement | null;
      const sq = content.querySelector('#set-shadow') as HTMLSelectElement | null;
      const tex = content.querySelector('#set-tex') as HTMLSelectElement | null;
      const rd = content.querySelector('#set-rd') as HTMLInputElement | null;
      const bloom = content.querySelector('#set-bloom') as HTMLInputElement | null;
      const ao = content.querySelector('#set-ao') as HTMLInputElement | null;
      const vol = content.querySelector('#set-vol') as HTMLInputElement | null;
      const sens = content.querySelector('#set-sens') as HTMLInputElement | null;
      const invy = content.querySelector('#set-invy') as HTMLInputElement | null;
      const fov = content.querySelector('#set-fov') as HTMLInputElement | null;
      const fps = content.querySelector('#set-fps') as HTMLInputElement | null;

      if (q) next.graphicsQuality = q.value as GraphicsQuality;
      if (sq) next.shadowQuality = sq.value as ShadowQuality;
      if (tex) next.textureQuality = tex.value as TextureQuality;
      if (rd) next.renderDistance = Number(rd.value);
      if (bloom) next.bloomEnabled = bloom.checked;
      if (ao) next.ambientOcclusion = ao.checked;
      if (vol) next.masterVolume = Number(vol.value);
      if (sens) next.mouseSensitivity = Number(sens.value);
      if (invy) next.invertY = invy.checked;
      if (fov) next.fov = Number(fov.value);
      if (fps) next.showFps = fps.checked;

      this.engine.applySettings(next);
      this.showToast('Settings applied');
      this.closeOverlays();
    });
  }

  private renderCreditsModal(): void {
    const content = this.elModal.querySelector('#modal-content')!;
    content.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">Credits</div>
        <button class="btn small" id="m-close">✕</button>
      </div>
      <p style="font-size:14px;line-height:1.65;color:var(--text-muted);margin-bottom:16px;">
        <strong style="color:var(--text);">VOXELCRAFT</strong> — handcrafted 3D sandbox survival powered by Three.js PBR rendering, volumetric FBM sky & cloud shaders, mirror Fresnel water, procedural noise terrain, Web Audio synthesis, and IndexedDB world saves.
      </p>
      <div class="controls-grid">
        <div class="ctrl-item"><span>Game Modes</span><kbd>3 Modes</kbd></div>
        <div class="ctrl-item"><span>Graphics</span><kbd>PBR + Bloom</kbd></div>
        <div class="ctrl-item"><span>World Storage</span><kbd>IndexedDB</kbd></div>
        <div class="ctrl-item"><span>Audio</span><kbd>Web Audio</kbd></div>
      </div>
      <div class="modal-actions">
        <button class="btn accent" id="m-ok">Close</button>
      </div>
    `;
    content.querySelector('#m-close')!.addEventListener('click', () => this.closeOverlays());
    content.querySelector('#m-ok')!.addEventListener('click', () => this.closeOverlays());
  }

  private renderDeathContent(isHardcore: boolean): void {
    const box = this.elDeath.querySelector('#death-content')!;
    if (isHardcore) {
      box.innerHTML = `
        <div class="modal-title" style="color:var(--crimson-bright);justify-content:center;font-size:24px;margin-bottom:8px;">World Lost</div>
        <p style="font-size:13px;color:#f3c4c4;line-height:1.55;margin-bottom:20px;">
          You died in <strong>Hardcore Mode</strong>. This world is permanently locked and cannot be resumed.
        </p>
        <div style="display:flex;flex-direction:column;gap:9px;">
          <button class="btn danger" id="btn-spectate">Spectate World</button>
          <button class="btn" id="btn-death-menu">Return to Main Menu</button>
        </div>
      `;
      box.querySelector('#btn-spectate')!.addEventListener('click', () => this.engine.enterSpectatorMode());
      box.querySelector('#btn-death-menu')!.addEventListener('click', () => this.engine.returnToMenu());
    } else {
      box.innerHTML = `
        <div class="modal-title" style="color:var(--crimson-bright);justify-content:center;font-size:24px;margin-bottom:8px;">You Died</div>
        <p style="font-size:13px;color:var(--text-muted);margin-bottom:20px;">Your journey continues from spawn.</p>
        <div style="display:flex;flex-direction:column;gap:9px;">
          <button class="btn accent" id="btn-respawn">Respawn</button>
          <button class="btn" id="btn-death-menu">Return to Main Menu</button>
        </div>
      `;
      box.querySelector('#btn-respawn')!.addEventListener('click', () => this.engine.respawnPlayer());
      box.querySelector('#btn-death-menu')!.addEventListener('click', () => this.engine.returnToMenu());
    }
  }

  private getItemDescription(slot: InventorySlot): string {
    if (!slot.item) return 'Empty slot — drag items here to organize.';
    const def = getItemDef(slot.item);
    if (def.isTool) return `${def.toolType?.toUpperCase()} • Tier ${def.toolTier} • Damage ${def.attackDamage} • Speed ${def.mineSpeed}×`;
    if (def.foodValue) return `Restores +${def.foodValue} hunger & +2 health. Right-click to eat.`;
    if (def.blockId !== undefined) return `Placeable block • ${slot.count} / ${def.stackSize}`;
    return `Crafting material • ${slot.count} / ${def.stackSize}`;
  }

  private makeSlotElement(slot: InventorySlot, idx: number, isHotbar = false, inInvModal = false): HTMLElement {
    const el = document.createElement('div');
    el.className = 'slot' + (isHotbar && idx === this.engine.inventory.selectedSlot ? ' selected' : '');
    el.draggable = !!slot.item;

    if (isHotbar) {
      const key = document.createElement('span');
      key.className = 'key-num';
      key.textContent = String(idx + 1);
      el.appendChild(key);
    }

    if (slot.item) {
      const def = getItemDef(slot.item);
      const img = document.createElement('img');
      img.src = this.engine.atlas.getIcon(def.iconKey);
      img.alt = def.name;
      el.title = def.name;
      el.appendChild(img);

      if (slot.count > 1 && this.engine.currentWorldMeta.playMode !== 'creative') {
        const cnt = document.createElement('span');
        cnt.className = 'count';
        cnt.textContent = String(slot.count);
        el.appendChild(cnt);
      }

      if (def.isTool && def.durability && slot.durability !== undefined && this.engine.currentWorldMeta.playMode !== 'creative') {
        const pct = Math.max(0, Math.min(1, slot.durability / def.durability));
        const bar = document.createElement('div');
        bar.className = 'dur-bar';
        const fill = document.createElement('div');
        fill.className = 'dur-fill';
        fill.style.width = `${pct * 100}%`;
        fill.style.background = pct > 0.5 ? '#7aa352' : pct > 0.25 ? '#c69f59' : '#c44545';
        bar.appendChild(fill);
        el.appendChild(bar);
      }
    }

    if (inInvModal) {
      el.addEventListener('mouseenter', () => {
        this.hoveredSlotIdx = idx;
        this.updateInspector();
      });
    }

    el.addEventListener('dragstart', (e) => {
      this.dragFromIdx = idx;
      e.dataTransfer?.setData('text/plain', String(idx));
    });
    el.addEventListener('dragover', (e) => e.preventDefault());
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      if (this.dragFromIdx !== null && this.dragFromIdx !== idx) {
        this.engine.inventory.moveOrSwap(this.dragFromIdx, idx);
        this.dragFromIdx = null;
        this.engine.player.updateHeldVisual(this.engine.inventory);
        this.renderHotbar();
        if (this.engine.mode === 'inventory') this.renderInventoryPanel();
      }
    });

    if (isHotbar) {
      el.addEventListener('click', () => {
        this.engine.inventory.selectedSlot = idx;
        this.engine.player.updateHeldVisual(this.engine.inventory);
        this.renderHotbar();
      });
    }

    return el;
  }

  private updateInspector(): void {
    const insp = this.elInv.querySelector('#item-inspector');
    if (!insp) return;
    const idx = this.hoveredSlotIdx ?? this.engine.inventory.selectedSlot;
    const slot = this.engine.inventory.slots[idx];
    if (!slot || !slot.item) {
      insp.innerHTML = `<div><div class="inspector-name">Empty Slot</div><div class="inspector-desc">Hover any item to inspect stats. Drag & drop to organize.</div></div>`;
      return;
    }
    const def = getItemDef(slot.item);
    insp.innerHTML = `
      <img src="${this.engine.atlas.getIcon(def.iconKey)}" alt="${def.name}" />
      <div>
        <div class="inspector-name">${def.name}</div>
        <div class="inspector-desc">${this.getItemDescription(slot)}</div>
      </div>
    `;
  }

  private renderHotbar(): void {
    this.elHotbar.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      this.elHotbar.appendChild(this.makeSlotElement(this.engine.inventory.slots[i], i, true, false));
    }
  }

  private renderInventoryPanel(): void {
    const isCreative = this.engine.currentWorldMeta.playMode === 'creative';
    const panel = this.elInv.querySelector('#inv-panel-content')!;
    panel.innerHTML = `
      <div>
        <div class="modal-header" style="margin-bottom:8px;">
          <div class="modal-title" style="font-size:16px;">${isCreative ? 'Creative Palette' : 'Inventory'}</div>
          <span style="font-size:11px;color:var(--text-muted);">${isCreative ? 'Unlimited Supply' : 'Drag & drop'}</span>
        </div>
        <div class="section-label">Storage</div>
        <div class="inv-grid" id="inv-backpack"></div>
        <div class="section-label">Hotbar (1–9)</div>
        <div class="inv-grid" id="inv-hotbar-copy"></div>
        <div class="item-inspector" id="item-inspector"></div>
        <div style="margin-top:14px;display:flex;justify-content:flex-end;">
          <button class="btn accent small" id="inv-close-btn">Close (E)</button>
        </div>
      </div>
      <div>
        <div class="modal-header" style="margin-bottom:8px;">
          <div class="modal-title" style="font-size:16px;">Crafting</div>
        </div>
        <div class="tab-strip" id="craft-tabs" style="margin-bottom:10px;"></div>
        <div class="recipe-list" id="recipe-list"></div>
      </div>
    `;

    const bp = panel.querySelector('#inv-backpack')!;
    for (let i = 9; i < 36; i++) bp.appendChild(this.makeSlotElement(this.engine.inventory.slots[i], i, false, true));
    const hb = panel.querySelector('#inv-hotbar-copy')!;
    for (let i = 0; i < 9; i++) hb.appendChild(this.makeSlotElement(this.engine.inventory.slots[i], i, true, true));

    this.updateInspector();
    panel.querySelector('#inv-close-btn')!.addEventListener('click', () => this.engine.toggleInventory());

    const tabs: Array<{ id: 'all' | 'building' | 'tools' | 'survival' | 'materials'; label: string }> = [
      { id: 'all', label: 'All' },
      { id: 'tools', label: 'Tools' },
      { id: 'building', label: 'Building' },
      { id: 'materials', label: 'Materials' },
      { id: 'survival', label: 'Survival' },
    ];
    const tabWrap = panel.querySelector('#craft-tabs')!;
    for (const t of tabs) {
      const b = document.createElement('button');
      b.className = 'tab-btn' + (this.craftFilter === t.id ? ' active' : '');
      b.textContent = t.label;
      b.addEventListener('click', () => {
        this.craftFilter = t.id;
        this.renderInventoryPanel();
      });
      tabWrap.appendChild(b);
    }

    const rList = panel.querySelector('#recipe-list')!;
    const filtered = this.craftFilter === 'all' ? RECIPES : RECIPES.filter((r) => r.category === this.craftFilter);
    for (const r of filtered) {
      const craftable = isCreative || canCraft(r, this.engine.inventory);
      const resDef = getItemDef(r.result.item);
      const ingText = isCreative ? 'Free in Creative' : r.ingredients.map((ing) => `${ing.count}× ${getItemDef(ing.item).name}`).join(', ');
      const row = document.createElement('div');
      row.className = 'recipe-row' + (craftable ? ' can-craft' : '');
      row.innerHTML = `
        <div class="recipe-left">
          <img src="${this.engine.atlas.getIcon(resDef.iconKey)}" alt="${r.name}" />
          <div>
            <div class="recipe-name">${r.name} <span style="color:var(--gold-soft);">×${r.result.count}</span></div>
            <div class="recipe-ings">${ingText}</div>
          </div>
        </div>
        <button class="btn small ${craftable ? 'accent' : ''}" ${craftable ? '' : 'disabled'}>Craft</button>
      `;
      if (craftable) {
        row.querySelector('button')!.addEventListener('click', () => {
          const ok = isCreative
            ? (this.engine.inventory.addItem(r.result.item, r.result.count), true)
            : craftRecipe(r, this.engine.inventory);
          if (ok) {
            this.engine.audio.playCraft();
            this.engine.player.updateHeldVisual(this.engine.inventory);
            this.renderHotbar();
            this.renderInventoryPanel();
            this.showToast(`Crafted ${r.result.count}× ${r.name}`);
          }
        });
      }
      rList.appendChild(row);
    }
  }

  private renderHeartsSvg(hp: number, maxHp: number, isHardcore: boolean): string {
    const totalHearts = Math.ceil(maxHp / 2);
    const low = hp <= 6 && hp > 0;
    const fillCol = isHardcore ? '#a82028' : '#d63b3b';
    const hiCol = isHardcore ? '#e0525c' : '#ff7b7b';
    let out = '';
    for (let i = 0; i < totalHearts; i++) {
      const heartHp = Math.max(0, Math.min(2, hp - i * 2));
      const cls = `heart-icon${low ? ' low-pulse' : ''}`;
      if (heartHp === 2) {
        out += `<svg class="${cls}" viewBox="0 0 16 16"><path d="M8 14.2 2.4 8.6A3.6 3.6 0 0 1 7.5 3.5L8 4l.5-.5a3.6 3.6 0 0 1 5.1 5.1L8 14.2Z" fill="${fillCol}" stroke="#1a0b0b" stroke-width="1.2"/><rect x="4" y="4.5" width="2" height="2" rx="0.4" fill="${hiCol}" opacity="0.85"/></svg>`;
      } else if (heartHp === 1) {
        out += `<svg class="${cls}" viewBox="0 0 16 16"><defs><clipPath id="lh${i}"><rect x="0" y="0" width="8" height="16"/></clipPath></defs><path d="M8 14.2 2.4 8.6A3.6 3.6 0 0 1 7.5 3.5L8 4l.5-.5a3.6 3.6 0 0 1 5.1 5.1L8 14.2Z" fill="rgba(25,18,18,0.65)" stroke="#1a0b0b" stroke-width="1.2"/><path d="M8 14.2 2.4 8.6A3.6 3.6 0 0 1 7.5 3.5L8 4l.5-.5a3.6 3.6 0 0 1 5.1 5.1L8 14.2Z" fill="${fillCol}" clip-path="url(#lh${i})"/><rect x="4" y="4.5" width="2" height="2" rx="0.4" fill="${hiCol}" opacity="0.85"/></svg>`;
      } else {
        out += `<svg class="${cls}" viewBox="0 0 16 16"><path d="M8 14.2 2.4 8.6A3.6 3.6 0 0 1 7.5 3.5L8 4l.5-.5a3.6 3.6 0 0 1 5.1 5.1L8 14.2Z" fill="rgba(22,18,18,0.55)" stroke="rgba(0,0,0,0.6)" stroke-width="1.2"/></svg>`;
      }
    }
    return out;
  }

  private updateHud(snap: HudSnapshot): void {
    const showMenu = snap.mode === 'menu' && this.activeScreen === 'none';
    this.elMenu.classList.toggle('hidden', !showMenu);
    this.elHud.classList.toggle('hidden', snap.mode !== 'playing' && snap.mode !== 'inventory' && snap.mode !== 'spectator');
    this.elPause.classList.toggle('hidden', snap.mode !== 'paused' || this.activeScreen !== 'none');
    this.elInv.classList.toggle('hidden', snap.mode !== 'inventory');
    this.elDeath.classList.toggle('hidden', snap.mode !== 'dead');

    if (snap.mode === 'dead') {
      this.renderDeathContent(snap.playMode === 'hardcore');
    }

    if (snap.mode === 'paused') {
      const pmLabel = this.engine.currentWorldMeta.playMode.toUpperCase();
      const metaEl = this.elPause.querySelector('#pause-world-meta');
      if (metaEl) metaEl.textContent = `${this.engine.currentWorldMeta.name} • ${pmLabel} • Day ${snap.dayCount}`;
    }

    this.elUnderwater.style.opacity = snap.underwater && snap.mode === 'playing' ? '1' : '0';
    this.elHurt.style.opacity = String(snap.hurtFlash * 0.9);

    const biomeLabel = snap.biome.charAt(0).toUpperCase() + snap.biome.slice(1);
    if (snap.mode === 'menu') {
      this.elWtMain.textContent = this.engine.currentWorldMeta.name;
      this.elWtSub.textContent = `Day ${snap.dayCount} • ${biomeLabel} • Seed ${this.engine.currentWorldMeta.seed}`;
      return;
    }

    if (snap.mode !== 'playing' && snap.mode !== 'spectator') return;

    const isCreative = snap.playMode === 'creative';
    const isSpec = snap.mode === 'spectator';

    this.elBarsPanel.classList.toggle('hidden', isCreative || isSpec);
    this.elXpWrap.classList.toggle('hidden', isCreative || isSpec);
    this.elHotbar.classList.toggle('hidden', isSpec);
    this.elSpectatorBanner.classList.toggle('hidden', !isSpec);

    if (!isCreative && !isSpec) {
      this.elHeartsRow.innerHTML = this.renderHeartsSvg(snap.health, snap.maxHealth, snap.playMode === 'hardcore');
      this.elHpVal.textContent = `${snap.health} / ${snap.maxHealth}`;
      this.elFoodFill.style.width = `${Math.max(0, Math.min(100, (snap.hunger / snap.maxHunger) * 100))}%`;
      this.elFoodVal.textContent = `${snap.hunger} / ${snap.maxHunger}`;
    }

    const timeLabel = snap.timeOfDay > 0.05 && snap.timeOfDay < 0.45 ? 'Day' : snap.timeOfDay < 0.55 ? 'Sunset' : 'Night';
    this.elLocTop.textContent = `Day ${snap.dayCount} • ${timeLabel} • ${biomeLabel}`;
    this.elLocCoords.textContent = `X ${snap.x}  Y ${snap.y}  Z ${snap.z}`;
    this.elStatusMode.textContent = isSpec ? 'Spectator' : snap.playMode;
    this.elStatusSub.textContent = snap.flying ? 'Flying (F)' : snap.underwater ? 'Swimming' : snap.y < 24 ? 'Underground' : 'Exploring';

    if (this.engine.settings.showFps) {
      this.elFpsPill.classList.remove('hidden');
      this.elFpsPill.textContent = `${snap.fps} FPS`;
    } else {
      this.elFpsPill.classList.add('hidden');
    }

    if (snap.targetName && !isSpec) {
      this.elTargetBadge.classList.remove('hidden');
      this.elTargetBadge.textContent = snap.targetName;
    } else {
      this.elTargetBadge.classList.add('hidden');
    }

    if ((snap.underwater || snap.oxygen < snap.maxOxygen - 0.1) && !isCreative && !isSpec) {
      this.elOxygenRow.classList.remove('hidden');
      const full = Math.ceil(snap.oxygen);
      let bHtml = '';
      for (let i = 0; i < snap.maxOxygen; i++) {
        bHtml += `<span class="oxygen-bubble${i >= full ? ' empty' : ''}"></span>`;
      }
      this.elOxygenRow.innerHTML = bHtml;
    } else {
      this.elOxygenRow.classList.add('hidden');
    }

    if (snap.breakProgress > 0.02 && !isSpec) {
      this.elBreakWrap.classList.remove('hidden');
      this.elBreakFill.style.width = `${Math.min(100, snap.breakProgress * 100)}%`;
    } else {
      this.elBreakWrap.classList.add('hidden');
    }

    this.elLockHint.classList.toggle('hidden', snap.pointerLocked);
  }
}
