# Mesa pra Dois

Jogos de tabuleiro pra duas pessoas jogarem juntas, cada uma no seu celular por link, ou as duas no mesmo celular. Tem conversa dentro da mesa.

Jogos: damas (regra brasileira, captura livre), xadrez, quatro em linha, Stop, dominó, trilha, jogo da velha, forca, cinco em linha, reversi, pontinhos,
batalha naval, pedra papel e tesoura, mancala e jogo da memória.

- `public/games/`: regras de cada jogo (usadas pelo servidor e pelo navegador)
- `public/ui/`: desenho de cada tabuleiro
- `server.js`: servidor Node com WebSocket; guarda as mesas em memória

```
npm install
npm start          # http://localhost:3000
npm test           # regras
node test/e2e.mjs ws://localhost:3000/ws   # dois clientes jogam uma partida de cada jogo
```
