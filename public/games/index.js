import damas from './damas.js';
import quatro from './quatro.js';
import velha from './velha.js';
import reversi from './reversi.js';
import pontinhos from './pontinhos.js';
import naval from './naval.js';
import mancala from './mancala.js';
import memoria from './memoria.js';

export const GAME_LIST = [damas, quatro, velha, reversi, pontinhos, naval, mancala, memoria];
export const GAMES = Object.fromEntries(GAME_LIST.map((g) => [g.id, g]));
