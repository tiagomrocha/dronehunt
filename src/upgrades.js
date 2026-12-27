// Melhorias oferecidas entre as ondas. O efeito de cada nível está em Sim.stats().
export const UPGRADES = {
  power: { name: 'Tiro duplo', text: '+1 de dano por disparo', max: 2 },
  rapid: { name: 'Gatilho leve', text: 'Atira 25% mais rápido', max: 3 },
  cool: { name: 'Refrigeração', text: 'Cada tiro aquece 25% menos', max: 3 },
  aim: { name: 'Mira ampla', text: 'Acerta mesmo passando perto', max: 2 },
  shield: { name: 'Escudo', text: 'Bloqueia +1 golpe por onda', max: 3 },
  emp: { name: 'Bobina PEM', text: 'O pulso carrega com 2 abates a menos', max: 2 },
  reflex: { name: 'Reflexo', text: 'Mais tempo para desviar e drone tonto por mais tempo', max: 2 },
  blast: { name: 'Reação em cadeia', text: 'Drone abatido fere os vizinhos', max: 2 },
  repair: { name: 'Reparo', text: 'Recupera 40 de vida agora', max: Infinity },
};
