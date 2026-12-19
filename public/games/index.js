import damas from './damas.js';
import quatro from './quatro.js';
import velha from './velha.js';
import reversi from './reversi.js';
import pontinhos from './pontinhos.js';
import naval from './naval.js';
import mancala from './mancala.js';
import memoria from './memoria.js';
import stop from './stop.js';
import forca from './forca.js';
import jokenpo from './jokenpo.js';

export const GAME_LIST = [damas, quatro, stop, velha, forca, reversi, pontinhos, naval, jokenpo, mancala, memoria];
export const GAMES = Object.fromEntries(GAME_LIST.map((g) => [g.id, g]));
