# Dronehunt

Jogo de realidade aumentada no navegador do celular. A câmera mostra o ambiente
real e drones surgem ao redor do jogador, se aproximam e tentam atingi-lo.

## Como jogar

- Gire o corpo e aponte o celular; a mira fica no centro da tela.
- Segure o dedo na tela para atirar. Rajadas longas superaquecem a arma.
- O radar e as setas mostram quem está fora da tela. Com fones, dá para ouvir de que lado vem.
- Quando aparecer **DESVIE**, dê um passo rápido para o lado. No último instante vale bônus, e o drone fica tonto (dano x2).
  Na pausa dá para trocar o passo por um botão.
- Entre as ondas, escolha 1 de 3 melhorias.
- 8 abates carregam o **PEM**, um pulso que limpa a área próxima.
- Abates em sequência multiplicam os pontos (até x5). Levar dano zera o multiplicador.

| Drone | Comportamento |
|---|---|
| Kamikaze | ziguezagueia e mergulha a partir de 7 m |
| Atirador (onda 2+) | orbita a 10 m e dispara; o projétil pode ser abatido |
| Pesado (onda 3+) | lento, 7 de vida, dano alto |
| Chefe (a cada 5 ondas) | destrua os 4 reatores e depois o centro; o raio só se evita desviando ou derrubando um reator |

No computador: arraste para olhar (atira junto), `Espaço` atira, `E` usa o PEM, `A`/`D` desvia, `Esc` pausa.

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
| `src/upgrades.js` | lista de melhorias |
| `src/dodge.js` | reconhece o passo lateral; sensibilidade em `DODGE.speed` |
| `src/world.js` | cena Three.js, modelos dos drones, efeitos |
| `src/toys.js` | drones de lata (Kamikaze e Atirador): modelo, pintura e peças da explosão |
| `src/sensors.js` | câmera, giroscópio, modo de arrastar |
| `src/hud.js` | mira, radar, setas, placar |
| `src/audio.js` | som sintetizado e espacial |
| `src/view.js` | casa o campo de visão 3D com o do vídeo |

`?debug` na URL expõe `window.dronehunt`.

## Limites conhecidos

- O rastreamento é só de rotação (3DoF): andar não aproxima nem afasta os drones; o passo lateral conta como desvio.
  O Safari do iPhone não oferece WebXR.
- Sem mapa de profundidade, os drones aparecem na frente de paredes e móveis.
- O campo de visão da câmera é estimado (`LONG_SIDE_FOV` em `src/view.js`).

## Terceiros

Three.js 0.188.0 (MIT), minificado de `build/three.module.js` com
`esbuild --bundle --minify --format=esm`. Barlow Condensed (OFL).
