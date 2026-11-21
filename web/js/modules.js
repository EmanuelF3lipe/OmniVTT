// Módulos: recursos opcionais que o anfitrião liga ou desliga para a mesa inteira.
// Quase todos são do LANCER; D&D, Cyberpunk RED e Dragon Age têm o das animações JB2A + sons PSFX.
// Os demais efeitos de Shadow Ops e Cyberpunk fazem parte do próprio sistema (veja fxOn).
import { S } from './net.js';

export const MODULES = [
  { id: 'theme-cosmic', sys: 'lancer', name: 'Tema: Horror Cósmico', def: false, desc: 'Paleta escura e doentia, vinheta e granulado sobre o mapa, e sussurros privados do Mestre para um jogador.' },
  { id: 'retrograde', sys: 'lancer', name: 'Tokens Retrograde Minis', def: true, desc: 'Inimigos e mechs sem imagem própria usam o token em pixel art do Retrograde Minis da sua classe ou frame (os mesmos do sistema Lancer do Foundry).' },
  { id: 'pixel-map', sys: 'lancer', name: 'Mapa em pixel art', def: true, desc: 'Desenha o terreno com pixels nítidos e paleta reduzida. Os tokens continuam em alta resolução.' },
  { id: 'lwfx', sys: 'lancer', name: 'Lancer Weapon FX (macros do Foundry)', def: true, desc: 'Usa os efeitos do módulo Lancer Weapon FX do Foundry: cada arma oficial com a sua macro (sons próprios do módulo e animações do JB2A), mais Lock On, Overcharge, Estabilizar e os resultados de Estrutura e Superaquecimento. Precisa dos pacotes JB2A e Lancer Weapon FX baixados (MESA → Módulos). Armas sem macro usam o módulo de animações abaixo.' },
  { id: 'jb2a', sys: 'lancer', name: 'Animações JB2A e sons PSFX', def: true, desc: 'Cada arma com a sua animação e som (espada laser nas lâminas de energia, rajadas, railgun, feixes, mísseis com explosão, lança-chamas, Nexus, ataque tech), Lock On e status. Com o pacote completo baixado, usa as 2.129 animações e os sons do PSFX; sem ele, os 15 clipes embutidos. Desligado, usa os efeitos desenhados pelo programa.' },
  { id: 'weapon-fx', sys: 'lancer', name: 'Efeitos de ataque', def: true, desc: 'Animação da arma, tremor do alvo, textos de acerto/erro, números de dano e explosão ao destruir.' },
  { id: 'status-fx', sys: 'lancer', name: 'Efeitos de status', def: true, desc: 'Burn, Jammed, Overshield, Danger Zone, Stunned, Lock On e Exposed animados sobre o token.' },
  { id: 'npc-voice', sys: 'lancer', name: 'Falas de NPC', def: true, desc: 'NPCs soltam frases curtas ao atacar e ao serem destruídos (balão e voz).' },
  { id: 'overwatch', sys: 'lancer', name: 'Lembrete de Overwatch', def: true, desc: 'Avisa no chat quando alguém se move saindo da ameaça de um inimigo durante o combate.' },
  { id: 'clocks', sys: 'lancer', name: 'Relógios de progresso', def: true, desc: 'Relógios narrativos no topo do mapa.' },
  { id: 'jb2a-dnd', sys: 'dnd', name: 'Animações JB2A e sons PSFX', def: true, desc: 'Magias, ataques, curas, áreas e condições com as animações do JB2A e os sons do PSFX (os mesmos do Foundry). O anfitrião baixa os pacotes uma vez; eles ficam fora do programa.' },
  { id: 'jb2a-cpr', sys: 'cyberpunk', name: 'Animações JB2A e sons PSFX', def: true, desc: 'Tiros, rajadas, chumbo, sniper, granadas, foguetes, lâminas, socos, netrunning, lesões, flatline e cura com as animações do JB2A e os sons do PSFX. Sem os pacotes (ou desligado), usa os efeitos neon desenhados pelo programa.' },
  { id: 'jb2a-da', sys: 'dragonage', name: 'Animações JB2A e sons PSFX', def: true, desc: 'Feitiços de cada escola (Bola de Fogo, Garra do Inverno, Relâmpago, Cura, Drenar Vida, Punho do Criador…), a Lança Arcana, golpes de cada grupo de armas, flechas e virotes, garras e mordidas das crias das trevas, cura e condições com as animações do JB2A e os sons do PSFX. O anfitrião baixa os pacotes uma vez; eles ficam fora do programa.' },
  { id: 'communicator', sys: 'lancer', name: 'Comunicador', def: true, desc: 'Mensagens com retrato transmitidas para todos.' },
];

const sys = () => S.world?.system || 'lancer';

/** Módulo ligado? Um módulo de outro sistema está sempre desligado. */
export const modOn = (id) => {
  const m = MODULES.find((x) => x.id === id);
  if (m?.sys && m.sys !== sys()) return false;
  const v = S.world?.modules?.[id];
  return typeof v === 'boolean' ? v : !!m?.def;
};

/** Efeitos visuais: no LANCER seguem os módulos; nos outros sistemas estão sempre ligados. */
export const fxOn = (id) => (sys() === 'lancer' ? modOn(id) : true);
