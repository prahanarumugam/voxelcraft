import { getItemDef } from '../game/blocks';
import { canCraft, craftRecipe, RECIPES } from '../game/crafting';
import { GameEngine, HudSnapshot } from '../game/engine';
import { hashString } from '../game/noise';
import { deleteWorld, listWorlds, loadWorld } from '../game/storage';
import { GraphicsQuality, InventorySlot, ShadowQuality, TextureQuality } from '../game/types';

export class UIController {
  private readonly root: HTMLElement;
  private readonly engine: GameEngine;

  private activeModal: 'none' | 'create' | 'load' | 'settings' | 'credits' = 'none';
  private craftFilter: 'all' | 'building' | 'tools' | 'survival' | 'materials' = 'all';
  private dragFromIdx: number | null = null;
  private hoveredSlotIdx: number | null = null;
  private toastTimer = 0;

  // Cached DOM refs
  private elUnderwater!: HTMLElement;
  private elHurt!: HTMLElement;
  private elMenu!: HTMLElement;
  private elHud!: HTMLElement;
  private elPause!: HTMLElement;
  private elInv!: HTMLElement;
  private elDeath!: HTMLElement;
  private elModal!: HTMLElement;
  private elToast!: HTMLElement;

  // HUD dynamic refs
  private elHpFill!: HTMLElement;
  private elHpVal!: HTMLElement;
  private elFoodFill!: HTMLElement;
  private elFoodVal!: HTMLElement;
  private elHotbar!: HTMLElement;
  private elTargetBadge!: HTMLElement;
  private elBreakWrap!: HTMLElement;
  private elBreakFill!: HTMLElement;
  private elOxygenRow!: HTMLElement;
  private elLocTop!: HTMLElement;
  private elLocCoords!: HTMLElement;
  private elStatusSub!: HTMLElement;
  private elFpsPill!: HTMLElement;
  private elLockHint!: HTMLElement;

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

      <!-- Main Menu -->
      <div class="overlay menu-overlay" id="menu-screen">
        <div class="menu-stage">
          <div class="logo-badge">✦ Next-Gen Voxel Engine</div>
          <div class="logo-wrap">
            <div class="logo-title">VOXELCRAFT</div>
            <div class="logo-sub">Ultra Realistic 3D Sandbox Survival</div>
          </div>
          <div class="menu-buttons">
            <button class="btn primary" id="btn-play">▶ Play Now</button>
            <button class="btn" id="btn-create">＋ Create New World</button>
            <button class="btn" id="btn-load">World Selection</button>
            <button class="btn" id="btn-settings">Settings</button>
            <button class="btn" id="btn-credits">Credits</button>
          </div>
        </div>
        <div class="menu-footer">
          <span>VOXELCRAFT v2.0 • PBR • Dynamic Shadows • Bloom</span>
          <span>WASD Move • LMB Break • RMB Place • E Inventory</span>
        </div>
      </div>

      <!-- Active HUD -->
      <div id="hud" class="hidden">
        <!-- Top-Left Player Status -->
        <div class="hud-top-left">
          <div class="status-card">
            <span class="status-orb" id="status-orb"></span>
            <div>
              <div class="status-title">Survivor</div>
              <div class="status-sub" id="status-sub">Exploring</div>
            </div>
          </div>
        </div>

        <!-- Top-Right Coords / Biome / Day -->
        <div class="hud-top-right">
          <div class="loc-card">
            <div class="loc-top" id="loc-top">Day 1 • Plains</div>
            <div class="loc-coords" id="loc-coords">X 0  Y 34  Z 0</div>
          </div>
          <div class="fps-pill hidden" id="hud-fps">60 FPS</div>
        </div>

        <div class="target-badge hidden" id="hud-target">Grass Block</div>
        <div class="crosshair"></div>
        <div class="lock-hint hidden" id="hud-lock-hint">Click screen to capture mouse</div>

        <!-- Bottom-Left Health & Hunger -->
        <div class="hud-bottom-left">
          <div class="meter">
            <div class="meter-head"><span>Health</span><span id="hp-val">20 / 20</span></div>
            <div class="meter-track"><div class="meter-fill hp" id="hp-fill" style="width:100%"></div></div>
          </div>
          <div class="meter">
            <div class="meter-head"><span>Hunger</span><span id="food-val">20 / 20</span></div>
            <div class="meter-track"><div class="meter-fill food" id="food-fill" style="width:100%"></div></div>
          </div>
        </div>

        <!-- Bottom-Center Hotbar -->
        <div class="hud-bottom">
          <div class="break-bar-wrap hidden" id="break-wrap"><div class="break-bar-fill" id="break-fill"></div></div>
          <div class="oxygen-row hidden" id="oxygen-row"></div>
          <div class="xp-wrap"><div class="xp-fill" style="width:46%"></div><span class="xp-level">7</span></div>
          <div class="hotbar" id="hotbar"></div>
        </div>
      </div>

      <!-- Pause Menu -->
      <div class="overlay dim hidden" id="pause-screen">
        <div class="panel modal-card" style="width:min(380px,90vw);text-align:center;">
          <div class="modal-title" style="margin-bottom:20px;">Paused</div>
          <div class="menu-buttons" style="width:100%;">
            <button class="btn primary" id="btn-resume">Resume Game</button>
            <button class="btn" id="btn-pause-settings">Settings</button>
            <button class="btn" id="btn-save-quit">Save & Quit</button>
            <button class="btn danger" id="btn-return-menu">Return to Main Menu</button>
          </div>
        </div>
      </div>

      <!-- Inventory & Crafting -->
      <div class="overlay dim hidden" id="inv-screen">
        <div class="panel inv-panel" id="inv-panel-content"></div>
      </div>

      <!-- Death Screen -->
      <div class="overlay dim hidden" id="death-screen">
        <div class="panel modal-card" style="width:min(380px,90vw);text-align:center;">
          <div class="modal-title" style="color:#ef4444;font-size:28px;margin-bottom:10px;">You Died</div>
          <p style="color:var(--text-muted);font-size:14px;margin-bottom:22px;">Your journey ended in the wilderness.</p>
          <div class="menu-buttons" style="width:100%;">
            <button class="btn primary" id="btn-respawn">Respawn</button>
            <button class="btn" id="btn-death-menu">Return to Main Menu</button>
          </div>
        </div>
      </div>

      <!-- Modal container -->
      <div class="overlay dim hidden" id="modal-screen">
        <div class="panel modal-card" id="modal-content"></div>
      </div>

      <div class="toast hidden" id="toast"></div>
    `;

    this.elUnderwater = this.root.querySelector('#vig-water')!;
    this.elHurt = this.root.querySelector('#vig-hurt')!;
    this.elMenu = this.root.querySelector('#menu-screen')!;
    this.elHud = this.root.querySelector('#hud')!;
    this.elPause = this.root.querySelector('#pause-screen')!;
    this.elInv = this.root.querySelector('#inv-screen')!;
    this.elDeath = this.root.querySelector('#death-screen')!;
    this.elModal = this.root.querySelector('#modal-screen')!;
    this.elToast = this.root.querySelector('#toast')!;

    this.elHpFill = this.root.querySelector('#hp-fill')!;
    this.elHpVal = this.root.querySelector('#hp-val')!;
    this.elFoodFill = this.root.querySelector('#food-fill')!;
    this.elFoodVal = this.root.querySelector('#food-val')!;
    this.elHotbar = this.root.querySelector('#hotbar')!;
    this.elTargetBadge = this.root.querySelector('#hud-target')!;
    this.elBreakWrap = this.root.querySelector('#break-wrap')!;
    this.elBreakFill = this.root.querySelector('#break-fill')!;
    this.elOxygenRow = this.root.querySelector('#oxygen-row')!;
    this.elLocTop = this.root.querySelector('#loc-top')!;
    this.elLocCoords = this.root.querySelector('#loc-coords')!;
    this.elStatusSub = this.root.querySelector('#status-sub')!;
    this.elFpsPill = this.root.querySelector('#hud-fps')!;
    this.elLockHint = this.root.querySelector('#hud-lock-hint')!;

    // Menu buttons
    this.root.querySelector('#btn-play')!.addEventListener('click', () => {
      this.activeModal = 'none';
      this.elModal.classList.add('hidden');
      this.engine.enterPlayMode();
    });
    this.root.querySelector('#btn-create')!.addEventListener('click', () => this.openModal('create'));
    this.root.querySelector('#btn-load')!.addEventListener('click', () => this.openModal('load'));
    this.root.querySelector('#btn-settings')!.addEventListener('click', () => this.openModal('settings'));
    this.root.querySelector('#btn-credits')!.addEventListener('click', () => this.openModal('credits'));

    // Pause buttons
    this.root.querySelector('#btn-resume')!.addEventListener('click', () => this.engine.enterPlayMode());
    this.root.querySelector('#btn-pause-settings')!.addEventListener('click', () => this.openModal('settings'));
    this.root.querySelector('#btn-save-quit')!.addEventListener('click', async () => {
      await this.engine.saveCurrentWorld();
      this.engine.returnToMenu();
    });
    this.root.querySelector('#btn-return-menu')!.addEventListener('click', () => this.engine.returnToMenu());

    // Death buttons
    this.root.querySelector('#btn-respawn')!.addEventListener('click', () => this.engine.respawnPlayer());
    this.root.querySelector('#btn-death-menu')!.addEventListener('click', () => this.engine.returnToMenu());
  }

  private showToast(msg: string): void {
    this.elToast.textContent = msg;
    this.elToast.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.elToast.classList.add('hidden');
    }, 2400);
  }

  private openModal(kind: 'create' | 'load' | 'settings' | 'credits'): void {
    this.activeModal = kind;
    this.elModal.classList.remove('hidden');
    if (kind === 'create') this.renderCreateModal();
    else if (kind === 'load') void this.renderLoadModal();
    else if (kind === 'settings') this.renderSettingsModal();
    else if (kind === 'credits') this.renderCreditsModal();
  }

  private closeModal(): void {
    this.activeModal = 'none';
    this.elModal.classList.add('hidden');
  }

  private renderCreateModal(): void {
    const content = this.elModal.querySelector('#modal-content')!;
    content.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">Create New World</div>
        <button class="btn small" id="m-close">✕</button>
      </div>
      <div class="field">
        <label>World Name</label>
        <input class="input" id="cw-name" type="text" value="Golden Frontier" maxlength="32" />
      </div>
      <div class="field">
        <label>World Seed (blank for random)</label>
        <input class="input" id="cw-seed" type="text" placeholder="e.g. 2026 or alpine" maxlength="24" />
      </div>
      <div class="modal-actions">
        <button class="btn" id="m-cancel">Cancel</button>
        <button class="btn primary" id="cw-submit">Create & Play</button>
      </div>
    `;
    content.querySelector('#m-close')!.addEventListener('click', () => this.closeModal());
    content.querySelector('#m-cancel')!.addEventListener('click', () => this.closeModal());
    content.querySelector('#cw-submit')!.addEventListener('click', () => {
      const name = (content.querySelector('#cw-name') as HTMLInputElement).value.trim() || 'New World';
      const rawSeed = (content.querySelector('#cw-seed') as HTMLInputElement).value.trim();
      const seed = rawSeed
        ? /^\d+$/.test(rawSeed) ? Number(rawSeed) : hashString(rawSeed)
        : Math.floor(Math.random() * 99999999);
      this.closeModal();
      this.engine.startNewWorld(name, seed);
    });
  }

  private async renderLoadModal(): Promise<void> {
    const content = this.elModal.querySelector('#modal-content')!;
    content.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">World Selection</div>
        <button class="btn small" id="m-close">✕</button>
      </div>
      <div class="world-list" id="world-list"><div class="empty-note">Loading saved worlds...</div></div>
      <div class="modal-actions">
        <button class="btn" id="m-cancel">Back</button>
      </div>
    `;
    content.querySelector('#m-close')!.addEventListener('click', () => this.closeModal());
    content.querySelector('#m-cancel')!.addEventListener('click', () => this.closeModal());

    const listEl = content.querySelector('#world-list')!;
    const worlds = await listWorlds();
    if (worlds.length === 0) {
      listEl.innerHTML = `<div class="empty-note">No saved worlds yet. Create one and press "Save & Quit" in the Pause menu!</div>`;
      return;
    }

    listEl.innerHTML = '';
    for (const w of worlds) {
      const row = document.createElement('div');
      row.className = 'world-item';
      const date = new Date(w.lastPlayed).toLocaleDateString();
      row.innerHTML = `
        <div>
          <div class="world-item-title">${w.name}</div>
          <div class="world-item-meta">Day ${w.dayCount} • Seed ${w.seed} • ${w.modifiedCount} edits • ${date}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn primary small" data-play="${w.id}">Play</button>
          <button class="btn danger small" data-del="${w.id}">🗑</button>
        </div>
      `;
      row.querySelector('[data-play]')!.addEventListener('click', async () => {
        const data = await loadWorld(w.id);
        if (data) {
          this.closeModal();
          this.engine.loadSavedWorld(data);
        }
      });
      row.querySelector('[data-del]')!.addEventListener('click', async () => {
        await deleteWorld(w.id);
        void this.renderLoadModal();
      });
      listEl.appendChild(row);
    }
  }

  private renderSettingsModal(): void {
    const s = this.engine.settings;
    const content = this.elModal.querySelector('#modal-content')!;
    content.innerHTML = `
      <div class="modal-header">
        <div class="modal-title">Graphics & Settings</div>
        <button class="btn small" id="m-close">✕</button>
      </div>
      <div class="settings-grid">
        <div class="field">
          <label>Graphics Preset</label>
          <select class="select" id="set-quality">
            <option value="low" ${s.graphicsQuality === 'low' ? 'selected' : ''}>Low (Fastest)</option>
            <option value="medium" ${s.graphicsQuality === 'medium' ? 'selected' : ''}>Medium (Balanced)</option>
            <option value="high" ${s.graphicsQuality === 'high' ? 'selected' : ''}>High (Recommended)</option>
            <option value="ultra" ${s.graphicsQuality === 'ultra' ? 'selected' : ''}>Ultra (Cinematic)</option>
            <option value="custom" ${s.graphicsQuality === 'custom' ? 'selected' : ''}>Custom</option>
          </select>
        </div>
        <div class="field">
          <label>Shadow Quality</label>
          <select class="select" id="set-shadow">
            <option value="off" ${s.shadowQuality === 'off' ? 'selected' : ''}>Off</option>
            <option value="low" ${s.shadowQuality === 'low' ? 'selected' : ''}>Low (512px)</option>
            <option value="medium" ${s.shadowQuality === 'medium' ? 'selected' : ''}>Medium (1024px)</option>
            <option value="high" ${s.shadowQuality === 'high' ? 'selected' : ''}>High (2048px)</option>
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
        <div class="field">
          <label>Mouse Sensitivity <span class="val" id="val-sens">${s.mouseSensitivity.toFixed(1)}×</span></label>
          <input type="range" id="set-sens" min="0.2" max="2.5" step="0.1" value="${s.mouseSensitivity}" />
        </div>
        <div class="field">
          <label>Master Volume <span class="val" id="val-vol">${Math.round(s.masterVolume * 100)}%</span></label>
          <input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.masterVolume}" />
        </div>
        <div class="field" style="grid-column:1 / -1;">
          <label>Field of View <span class="val" id="val-fov">${s.fov}°</span></label>
          <input type="range" id="set-fov" min="60" max="100" step="1" value="${s.fov}" />
        </div>
      </div>

      <div class="toggle-row">
        <span>Cinematic Bloom</span>
        <input type="checkbox" id="set-bloom" ${s.bloomEnabled ? 'checked' : ''} />
      </div>
      <div class="toggle-row">
        <span>Ambient Occlusion</span>
        <input type="checkbox" id="set-ao" ${s.ambientOcclusion ? 'checked' : ''} />
      </div>
      <div class="toggle-row">
        <span>Show FPS Counter</span>
        <input type="checkbox" id="set-fps" ${s.showFps ? 'checked' : ''} />
      </div>
      <div class="toggle-row">
        <span>Invert Mouse Y</span>
        <input type="checkbox" id="set-invy" ${s.invertY ? 'checked' : ''} />
      </div>

      <div class="section-label">Controls</div>
      <div class="controls-grid">
        <div class="ctrl-item"><span>Move</span><kbd>WASD</kbd></div>
        <div class="ctrl-item"><span>Jump / Swim</span><kbd>SPACE</kbd></div>
        <div class="ctrl-item"><span>Sprint</span><kbd>SHIFT</kbd></div>
        <div class="ctrl-item"><span>Break / Attack</span><kbd>LMB</kbd></div>
        <div class="ctrl-item"><span>Place / Eat</span><kbd>RMB</kbd></div>
        <div class="ctrl-item"><span>Inventory / Craft</span><kbd>E</kbd></div>
      </div>
      <div class="modal-actions">
        <button class="btn small" id="set-fs">⛶ Fullscreen</button>
        <button class="btn primary" id="set-save">Apply & Save</button>
      </div>
    `;

    const selPreset = content.querySelector('#set-quality') as HTMLSelectElement;
    const selShadow = content.querySelector('#set-shadow') as HTMLSelectElement;
    const selTex = content.querySelector('#set-tex') as HTMLSelectElement;
    const inpRd = content.querySelector('#set-rd') as HTMLInputElement;
    const chkBloom = content.querySelector('#set-bloom') as HTMLInputElement;
    const chkAO = content.querySelector('#set-ao') as HTMLInputElement;

    selPreset.addEventListener('change', () => {
      const p = selPreset.value as GraphicsQuality;
      if (p === 'low') {
        selShadow.value = 'off'; chkBloom.checked = false; chkAO.checked = false; inpRd.value = '4';
      } else if (p === 'medium') {
        selShadow.value = 'medium'; chkBloom.checked = false; chkAO.checked = true; inpRd.value = '5';
      } else if (p === 'high') {
        selShadow.value = 'high'; chkBloom.checked = true; chkAO.checked = true; inpRd.value = '6';
      } else if (p === 'ultra') {
        selShadow.value = 'high'; chkBloom.checked = true; chkAO.checked = true; inpRd.value = '8';
      }
      content.querySelector('#val-rd')!.textContent = `${inpRd.value} ch`;
    });

    const markCustom = () => { selPreset.value = 'custom'; };
    selShadow.addEventListener('change', markCustom);
    selTex.addEventListener('change', markCustom);
    chkBloom.addEventListener('change', markCustom);
    chkAO.addEventListener('change', markCustom);

    const bindRange = (id: string, valId: string, fmt: (v: number) => string) => {
      const inp = content.querySelector(id) as HTMLInputElement;
      const out = content.querySelector(valId)!;
      inp.addEventListener('input', () => (out.textContent = fmt(Number(inp.value))));
    };
    bindRange('#set-rd', '#val-rd', (v) => `${v} ch`);
    bindRange('#set-sens', '#val-sens', (v) => `${v.toFixed(1)}×`);
    bindRange('#set-vol', '#val-vol', (v) => `${Math.round(v * 100)}%`);
    bindRange('#set-fov', '#val-fov', (v) => `${v}°`);

    content.querySelector('#set-fs')!.addEventListener('click', () => {
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
      else void document.exitFullscreen?.();
    });

    content.querySelector('#m-close')!.addEventListener('click', () => this.closeModal());
    content.querySelector('#set-save')!.addEventListener('click', () => {
      this.engine.applySettings({
        graphicsQuality: selPreset.value as GraphicsQuality,
        shadowQuality: selShadow.value as ShadowQuality,
        textureQuality: selTex.value as TextureQuality,
        renderDistance: Number(inpRd.value),
        bloomEnabled: chkBloom.checked,
        ambientOcclusion: chkAO.checked,
        antialias: true,
        mouseSensitivity: Number((content.querySelector('#set-sens') as HTMLInputElement).value),
        masterVolume: Number((content.querySelector('#set-vol') as HTMLInputElement).value),
        fov: Number((content.querySelector('#set-fov') as HTMLInputElement).value),
        showFps: (content.querySelector('#set-fps') as HTMLInputElement).checked,
        invertY: (content.querySelector('#set-invy') as HTMLInputElement).checked,
      });
      this.closeModal();
      this.showToast('Graphics & settings applied');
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
        <strong style="color:var(--text);">VOXELCRAFT v2.0</strong> is powered by a custom
        <strong style="color:var(--gold-bright);">Three.js PBR + Bloom</strong> rendering pipeline,
        GPU wind-sway shaders, procedural bump/roughness maps, dynamic day/night skies, Web Audio synthesis,
        and IndexedDB world saving.
      </p>
      <div class="controls-grid">
        <div class="ctrl-item"><span>Renderer</span><kbd>PBR + Bloom</kbd></div>
        <div class="ctrl-item"><span>Textures</span><kbd>Bump & Rough</kbd></div>
        <div class="ctrl-item"><span>Audio</span><kbd>Web Audio API</kbd></div>
        <div class="ctrl-item"><span>Storage</span><kbd>IndexedDB</kbd></div>
      </div>
      <div class="modal-actions">
        <button class="btn primary" id="m-ok">Close</button>
      </div>
    `;
    content.querySelector('#m-close')!.addEventListener('click', () => this.closeModal());
    content.querySelector('#m-ok')!.addEventListener('click', () => this.closeModal());
  }

  private getItemDescription(slot: InventorySlot): string {
    if (!slot.item) return 'Empty slot — drag items here to organize your pack.';
    const def = getItemDef(slot.item);
    if (def.isTool) {
      return `${def.toolType?.toUpperCase()} • Tier ${def.toolTier} • Damage ${def.attackDamage} • Speed ${def.mineSpeed}×`;
    }
    if (def.foodValue) {
      return `Restores +${def.foodValue} hunger & +2 health. Right-click to eat.`;
    }
    if (def.blockId !== undefined) {
      return `Placeable block • Stack of ${slot.count} / ${def.stackSize}`;
    }
    return `Crafting material • Stack of ${slot.count} / ${def.stackSize}`;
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

      if (slot.count > 1) {
        const cnt = document.createElement('span');
        cnt.className = 'count';
        cnt.textContent = String(slot.count);
        el.appendChild(cnt);
      }

      if (def.isTool && def.durability && slot.durability !== undefined) {
        const pct = Math.max(0, Math.min(1, slot.durability / def.durability));
        const bar = document.createElement('div');
        bar.className = 'dur-bar';
        const fill = document.createElement('div');
        fill.className = 'dur-fill';
        fill.style.width = `${pct * 100}%`;
        fill.style.background = pct > 0.5 ? '#22c55e' : pct > 0.25 ? '#f5b82e' : '#ef4444';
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
      insp.innerHTML = `<div><div class="inspector-name">Empty Slot</div><div class="inspector-desc">Hover any item to inspect stats & details. Drag & drop to organize.</div></div>`;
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
    const panel = this.elInv.querySelector('#inv-panel-content')!;
    panel.innerHTML = `
      <div>
        <div class="modal-header" style="margin-bottom:8px;">
          <div class="modal-title" style="font-size:19px;">Inventory</div>
          <span style="font-size:12px;color:var(--text-muted);">Drag & drop to arrange</span>
        </div>
        <div class="section-label">Backpack</div>
        <div class="inv-grid" id="inv-backpack"></div>
        <div class="section-label">Hotbar (1–9)</div>
        <div class="inv-grid" id="inv-hotbar-copy"></div>
        <div class="item-inspector" id="item-inspector"></div>
        <div style="margin-top:16px;display:flex;justify-content:flex-end;">
          <button class="btn primary small" id="inv-close-btn">Close (E)</button>
        </div>
      </div>
      <div>
        <div class="modal-header" style="margin-bottom:8px;">
          <div class="modal-title" style="font-size:19px;">Crafting</div>
        </div>
        <div class="craft-tabs" id="craft-tabs"></div>
        <div class="recipe-list" id="recipe-list"></div>
      </div>
    `;

    const bp = panel.querySelector('#inv-backpack')!;
    for (let i = 9; i < 36; i++) {
      bp.appendChild(this.makeSlotElement(this.engine.inventory.slots[i], i, false, true));
    }
    const hb = panel.querySelector('#inv-hotbar-copy')!;
    for (let i = 0; i < 9; i++) {
      hb.appendChild(this.makeSlotElement(this.engine.inventory.slots[i], i, true, true));
    }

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
      const craftable = canCraft(r, this.engine.inventory);
      const resDef = getItemDef(r.result.item);
      const ingText = r.ingredients
        .map((ing) => `${ing.count}× ${getItemDef(ing.item).name}`)
        .join(', ');

      const row = document.createElement('div');
      row.className = 'recipe-row' + (craftable ? ' can-craft' : '');
      row.innerHTML = `
        <div class="recipe-left">
          <img src="${this.engine.atlas.getIcon(resDef.iconKey)}" alt="${r.name}" />
          <div>
            <div class="recipe-name">${r.name} <span style="color:var(--gold-bright);">×${r.result.count}</span></div>
            <div class="recipe-ings">${ingText}</div>
          </div>
        </div>
        <button class="btn small ${craftable ? 'primary' : ''}" ${craftable ? '' : 'disabled style="opacity:0.4;cursor:not-allowed;"'}>Craft</button>
      `;
      if (craftable) {
        row.querySelector('button')!.addEventListener('click', () => {
          if (craftRecipe(r, this.engine.inventory)) {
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

  private updateHud(snap: HudSnapshot): void {
    this.elMenu.classList.toggle('hidden', snap.mode !== 'menu');
    this.elHud.classList.toggle('hidden', snap.mode !== 'playing' && snap.mode !== 'inventory');
    this.elPause.classList.toggle('hidden', snap.mode !== 'paused' || this.activeModal !== 'none');
    this.elInv.classList.toggle('hidden', snap.mode !== 'inventory');
    this.elDeath.classList.toggle('hidden', snap.mode !== 'dead');

    this.elUnderwater.style.opacity = snap.underwater && snap.mode === 'playing' ? '1' : '0';
    this.elHurt.style.opacity = String(snap.hurtFlash * 0.9);

    if (snap.mode !== 'playing') return;

    const hpPct = Math.max(0, Math.min(100, (snap.health / snap.maxHealth) * 100));
    const foodPct = Math.max(0, Math.min(100, (snap.hunger / snap.maxHunger) * 100));
    this.elHpFill.style.width = `${hpPct}%`;
    this.elHpVal.textContent = `${snap.health} / ${snap.maxHealth}`;
    this.elFoodFill.style.width = `${foodPct}%`;
    this.elFoodVal.textContent = `${snap.hunger} / ${snap.maxHunger}`;

    const biomeLabel = snap.biome.charAt(0).toUpperCase() + snap.biome.slice(1);
    const timeLabel = snap.timeOfDay > 0.05 && snap.timeOfDay < 0.45 ? 'Day' : snap.timeOfDay < 0.55 ? 'Sunset' : 'Night';
    this.elLocTop.textContent = `Day ${snap.dayCount} • ${timeLabel} • ${biomeLabel}`;
    this.elLocCoords.textContent = `X ${snap.x}  Y ${snap.y}  Z ${snap.z}`;
    this.elStatusSub.textContent = snap.underwater ? 'Swimming' : snap.y < 24 ? 'Underground' : timeLabel === 'Night' ? 'Night Watch' : 'Exploring';

    if (this.engine.settings.showFps) {
      this.elFpsPill.classList.remove('hidden');
      this.elFpsPill.textContent = `${snap.fps} FPS`;
    } else {
      this.elFpsPill.classList.add('hidden');
    }

    if (snap.targetName) {
      this.elTargetBadge.classList.remove('hidden');
      this.elTargetBadge.textContent = snap.targetName;
    } else {
      this.elTargetBadge.classList.add('hidden');
    }

    if (snap.underwater) {
      this.elOxygenRow.classList.remove('hidden');
      this.elOxygenRow.innerHTML = Array.from({ length: 8 }, () => '<span class="oxygen-bubble"></span>').join('');
    } else {
      this.elOxygenRow.classList.add('hidden');
    }

    if (snap.breakProgress > 0.02) {
      this.elBreakWrap.classList.remove('hidden');
      this.elBreakFill.style.width = `${Math.min(100, snap.breakProgress * 100)}%`;
    } else {
      this.elBreakWrap.classList.add('hidden');
    }

    this.elLockHint.classList.toggle('hidden', snap.pointerLocked);
  }
}
