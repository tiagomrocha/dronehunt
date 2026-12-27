// Reconhece um passo ou inclinação lateral pelo acelerômetro. Sem DOM.
//
// Integra a aceleração lateral (sem gravidade) com vazamento, o que dá uma
// velocidade recente aproximada: um passo acumula, o tremor da mão se cancela.
// Giros rápidos são descartados, pois mirar também acelera o celular de lado.
// O sentido é ignorado: o sinal pode variar entre plataformas.
export const DODGE = {
  speed: 0.36,     // m/s para contar como desvio (menor = mais sensível)
  memory: 0.35,    // s
  maxTurn: 110,    // graus/s; acima disso é giro
  turnHold: 0.2,   // s ignorados depois de um giro
  rest: 0.7,       // s entre desvios (a freada do passo não conta como outro)
};

export class DodgeDetector {
  constructor() { this.v = 0; this.block = 0; }

  /** @returns {boolean} true quando um desvio acaba de acontecer */
  feed(lateral, turnRate, dt) {
    this.block = Math.max(0, this.block - dt);
    if (turnRate > DODGE.maxTurn) this.block = Math.max(this.block, DODGE.turnHold);
    if (this.block > 0) { this.v = 0; return false; }
    this.v = this.v * Math.exp(-dt / DODGE.memory) + lateral * dt;
    if (Math.abs(this.v) < DODGE.speed) return false;
    this.v = 0;
    this.block = DODGE.rest;
    return true;
  }
}
