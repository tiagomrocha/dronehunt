# Dronehunt

Jogo de realidade aumentada no navegador do celular. A câmera mostra o ambiente
real e drones surgem ao redor do jogador, se aproximam e tentam atingi-lo.

## Como jogar

- Gire o corpo e aponte o celular; a mira fica no centro da tela.
- Segure o dedo na tela para atirar. Rajadas longas superaquecem a arma.
- O radar e as setas mostram quem está fora da tela. Com fones, dá para ouvir de que lado vem.
- 8 abates carregam o **PEM**, um pulso que limpa a área próxima.
- Abates em sequência multiplicam os pontos (até x5). Levar dano zera o multiplicador.

| Drone | Comportamento |
|---|---|
| Kamikaze | ziguezagueia e mergulha a partir de 7 m |
| Atirador (onda 2+) | orbita a 10 m e dispara; o projétil pode ser abatido |
| Pesado (onda 3+) | lento, 7 de vida, dano alto |

No computador: arraste para olhar (atira junto), `Espaço` atira, `E` usa o PEM, `Esc` pausa.

## Rodar

    npm start   # http://localhost:8080
    npm test

Não há etapa de build: qualquer hospedagem estática serve a pasta como está.
**No celular é obrigatório HTTPS**; sem ele o navegador bloqueia câmera e movimento.
No GitHub Pages: Settings → Pages → Deploy from a branch → escolha a branch e `/ (root)`.

## Código

| Arquivo | Papel |
|---|---|
| `src/sim.js` | regras, ondas e dano; sem DOM. O equilíbrio se ajusta em `TYPES`, `RULES` e `waveSpec` |
| `src/world.js` | cena Three.js, modelos dos drones, efeitos |
| `src/sensors.js` | câmera, giroscópio, modo de arrastar |
| `src/hud.js` | mira, radar, setas, placar |
| `src/audio.js` | som sintetizado e espacial |
| `src/view.js` | casa o campo de visão 3D com o do vídeo |

`?debug` na URL expõe `window.dronehunt`.

## Limites conhecidos

- O rastreamento é só de rotação (3DoF): andar não aproxima nem afasta os drones.
  O Safari do iPhone não oferece WebXR.
- Sem mapa de profundidade, os drones aparecem na frente de paredes e móveis.
- O campo de visão da câmera é estimado (`LONG_SIDE_FOV` em `src/view.js`).

## Terceiros

Three.js 0.188.0 (MIT), minificado de `build/three.module.js` com
`esbuild --bundle --minify --format=esm`. Barlow Condensed (OFL).
