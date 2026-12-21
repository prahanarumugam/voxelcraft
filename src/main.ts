import './ui/styles.css';
import { GameEngine } from './game/engine';
import { UIController } from './ui/app';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const engine = new GameEngine(canvas);
new UIController(uiRoot, engine);

// Expose for debugging if needed
(window as unknown as { __voxelcraft?: GameEngine }).__voxelcraft = engine;
