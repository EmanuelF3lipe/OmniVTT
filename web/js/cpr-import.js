// CYBERPUNK RED — importação de fichas do app "Cyberpunk RED Companion" (e cyberpunkred.com).
// O app exporta um código de 6 caracteres; o personagem fica no Firestore público do app.
// Também aceita o JSON exportado. Formatos V1 (ids numéricos) e V2 (nomes em PascalCase).
import { S, send, isGM } from './net.js';
import { esc, toast, pickFile } from './util.js';
import { cask } from './cpr-ui.js';
import { cprDefaults, weaponFrom, armorFrom, derived } from './cpr.js';
import { WEAPONS, PROGRAMS, ICE, SKILLS, BASIC_SKILLS } from './cpr-data.js';
import { CYBERWARE, GEAR, DRUGS, PHARMA, EXOTIC, ARMORS, AMMO } from './cpr-catalog.js';
import { SKILL_EN } from './cpr-npcs.js';

const FS = 'https://firestore.googleapis.com/v1/projects/cyberpunk-red-companion-dae35/databases/(default)/documents/';
/** Converte valores tipados do Firestore para JSON simples. */
export function parseFirebase(data) {
  const isArr = Array.isArray(data);
  const out = isArr ? [] : {};
  for (const k of isArr ? data.map((_, i) => i) : Object.keys(data)) {
    const v = data[k];
    if ('stringValue' in v) out[k] = v.stringValue;
    else if ('booleanValue' in v) out[k] = v.booleanValue;
    else if ('integerValue' in v) out[k] = parseInt(v.integerValue, 10);
    else if ('floatValue' in v) out[k] = parseFloat(v.floatValue);
    else if ('nullValue' in v) out[k] = null;
    else if ('arrayValue' in v) out[k] = v.arrayValue.values ? parseFirebase(v.arrayValue.values) : [];
    else if ('mapValue' in v) out[k] = v.mapValue.fields ? parseFirebase(v.mapValue.fields) : {};
  }
  return out;
}
export async function fetchCompanion(code) {
  code = code.trim();
  const r1 = await fetch(FS + 'code_to_character/' + encodeURIComponent(code));
  const j1 = await r1.json();
  if (j1.error || !j1.fields?.character_uuid) throw new Error(j1.error?.status === 'NOT_FOUND' ? 'Código não encontrado (ele expira depois de um tempo: gere outro no app).' : j1.error?.message || 'Código inválido');
  const r2 = await fetch(FS + 'character_export/' + encodeURIComponent(j1.fields.character_uuid.stringValue));
  const j2 = await r2.json();
  if (j2.error) throw new Error(j2.error.message);
  return parseFirebase(j2.fields);
}

// ------------------------------------------------------------ tabelas V1 (ids numéricos)
const STAT_V1 = ['int', 'ref', 'dex', 'tech', 'cool', 'will', 'luck', 'move', 'body', 'emp'];
const STAT_V2 = { Intelligence: 'int', Reflexes: 'ref', Dexterity: 'dex', Technique: 'tech', Cool: 'cool', Willpower: 'will', Luck: 'luck', Movement: 'move', Body: 'body', Empathy: 'emp' };
const SKILL_V1 = ['Athletics', 'Basic Tech', 'Brawling', 'Bribery', 'Concentration', 'Conversation', 'Cybertech', 'Drive Land Vehicle', 'Education', 'Evasion', 'First Aid', 'Interface', 'Interrogation', 'Human Perception', 'Local Expert', null, 'Melee Weapon', 'Perception', 'Persuasion', 'Play Instrument', 'Stealth', 'Tracking', 'Conceal/Reveal Object', 'Lip Reading', 'Contortionist', 'Dance', 'Resist Torture/Drugs', 'Pilot Air Vehicle', 'Pilot Sea Vehicle', 'Riding', 'Accounting', 'Animal Handling', 'Bureaucracy', 'Business', 'Composition', 'Criminology', 'Cryptography', 'Deduction', 'Gamble', 'Language', 'Library Search', 'Science', 'Tactics', 'Wilderness Survival', 'Martial Arts', 'Acting', 'Archery', 'Autofire', 'Handgun', 'Heavy Weapons', 'Shoulder Arms', 'Personal Grooming', 'Streetwise', 'Trading', 'Wardrobe & Style', 'Air Vehicle Tech', 'Demolitions', 'Electronics/Security Tech', 'Forgery', 'Land Vehicle Tech', 'Paint/Draw/Sculpt', 'Paramedic', 'Photography/Film', 'Pick Lock', 'Pick Pocket', 'Sea Vehicle Tech', 'Weaponstech', 'Endurance', 'Language (Streetslang)', 'Surgery', 'Medical Tech'];
const ARMOR_V1 = ['Leathers (Body)', 'Leathers (Head)', 'Kevlar (Body)', 'Kevlar (Head)', 'Light Armorjack (Body)', 'Light Armorjack (Head)', 'Bodyweight Suit', 'Bodyweight (Head)', 'Medium Armorjack (Body)', 'Medium Armorjack (Head)', 'Heavy Armorjack (Body)', 'Heavy Armorjack (Head)', 'Flak (Body)', 'Flak (Head)', 'Metalgear (Body)', 'Metalgear (Head)', 'Bullet Proof Shield'];
const GEAR_V1 = { 0: 'Agent', 1: 'Electric Guitar/Other Instrument', 2: 'Cyberdeck', 3: 'Groundcar', 4: 'Airhypo', 5: 'Anti-Smog Breathing Mask', 6: 'Audio Recorder', 7: 'Auto Level Dampening Ear Protectors', 9: 'Binoculars', 10: 'Braindance Viewer', 11: 'Bug Detector', 12: 'Carryall', 13: 'Chemical Analyzer', 14: 'Computer', 15: 'Disposable Cell Phone', 16: 'Drum Synthesizer', 17: 'Duct Tape', 18: 'Flashlight', 19: 'Food Stick', 20: 'Glow Paint', 21: 'Glow Stick', 22: 'Grapple Gun', 23: 'Handcuffs', 24: 'Homing Tracer', 25: 'Inflatable Bed & Sleep-bag', 26: 'Kibble Pack', 27: 'Lock Picking Set', 28: 'Medscanner', 29: 'Medtech Bag', 30: 'Memory Chip', 31: 'MRE', 32: 'Personal CarePak', 33: 'Pocket Amplifier', 34: 'Radar Detector', 35: 'Radiation Suit', 36: 'Radio Communicator', 37: 'Radio Scanner/Music Player', 38: 'Road Flare', 39: 'Rope (60m/yd)', 40: 'Scrambler/Descrambler', 41: 'Smart Glasses', 42: 'Tech Bag', 43: 'Techscanner', 44: 'Techtool', 45: 'Tent and Camping Equipment', 46: 'Vial of Biotoxin', 47: 'Vial of Poison', 48: 'Video Camera', 49: 'Virtuality Goggles', 50: 'Cryopump', 51: 'Cryotank', 52: 'Antibiotic', 53: 'Rapidetox', 54: 'Speedheal', 55: 'Stim', 56: 'Surge', 57: 'Cyberdeck (Poor)', 58: 'Cyberdeck (Excellent)', 59: 'Black Lace', 60: 'Blue Glass', 61: 'Boost', 62: 'Smash', 63: 'Synthcoke', 64: 'Custom Item', 65: 'Linear Frame Beta', 66: 'Linear Frame Sigma' };
const PROGRAM_V1 = ['Eraser', 'See Ya', 'Speedy Gonzalvez', 'Worm', 'Armor', 'Flak', 'Shield', 'Banhammer', 'Sword', 'DeckKRASH', 'Hellbolt', 'Nervescrub', 'Poison Flatline', 'Superglue', 'Vrizzbolt', 'Asp', 'Giant', 'Hellhound', 'Kraken', 'Liche', 'Raven', 'Scorpion', 'Skunk', 'Wisp', 'Dragon', 'Killer', 'Sabertooth'];
const WEAPON_V1 = ['Light Melee', 'Medium Melee', 'Heavy Melee', 'Very Heavy Melee', 'Medium Pistol', 'Heavy Pistol', 'Very Heavy Pistol', 'SMG', 'Heavy SMG', 'Shotgun', 'Assault Rifle', 'Sniper Rifle', 'Bows', 'Grenade Launcher', 'Rocket Launcher', 'Air Pistol', 'Battleglove', 'Hurricane', 'Dartgun', 'Flamethrower', 'Kendachi Mono-Three', 'Malorian Arms 3516', 'Microwaver', 'Cowboy', 'Railgun', 'Railgun', 'Shrieker', 'Stun Baton', 'Stun Gun', 'Helix'];
const AMMO_V1 = ['Medium Pistol (Basic)', 'Heavy Pistol (Basic)', 'Very Heavy Pistol (Basic)', 'Shotgun Slug (Basic)', 'Rifle (Basic)', 'Shotgun Shell (Basic)', 'Arrow (Basic)', 'Medium Pistol (Armor-Piercing)', 'Heavy Pistol (Armor-Piercing)', 'Very Heavy Pistol (Armor-Piercing)', 'Shotgun Slug (Armor-Piercing)', 'Rifle (Armor-Piercing)', 'Arrow (Armor-Piercing)', 'Grenade (Armor-Piercing)', 'Rocket (Armor-Piercing)', 'Arrow (Biotoxin)', 'Grenade (Biotoxin)', 'Grenade (EMP)', 'Medium Pistol (Expansive)', 'Heavy Pistol (Expansive)', 'Very Heavy Pistol (Expansive)', 'Shotgun Slug (Expansive)', 'Rifle (Expansive)', 'Arrow (Expansive)', 'Grenade (Flashbang)', 'Medium Pistol (Incendiary)', 'Heavy Pistol (Incendiary)', 'Very Heavy Pistol (Incendiary)', 'Rifle (Incendiary)', 'Shotgun Shell (Incendiary)', 'Arrow (Incendiary)', 'Grenade (Incendiary)', 'Arrow (Poison)', 'Grenade (Poison)', 'Medium Pistol (Rubber)', 'Heavy Pistol (Rubber)', 'Very Heavy Pistol (Rubber)', 'Shotgun Slug (Rubber)', 'Rifle (Rubber)', 'Arrow (Rubber)', 'Arrow (Sleep)', 'Grenade (Sleep)', 'Medium Pistol (Smart)', 'Heavy Pistol (Smart)', 'Very Heavy Pistol (Smart)', 'Rifle (Smart)', 'Arrow (Smart)', 'Rocket (Smart)', 'Grenade (Smoke)', 'Grenade (Teargas)', 'Battery Pack', 'Paintball (Basic)', 'Paintball (Acid)'];
const CYBER_V1 = ['Biomonitor', 'Chemskin', 'EMP Threading', 'Light Tattoo', 'Shift Tacts', 'Skinwatch', 'Techhair', 'Neural Link', 'Interface Plugs', 'Braindance Recorder', 'Chipware Socket', 'Kerenzikov', 'Sandevistan', 'Chemical Analyzer', 'Memory Chip', 'Olfactory Boost', 'Pain Editor', 'Skill Chip', 'Tactile Boost', 'Cybereye', 'Anti-Dazzle', 'Chyron', 'Color Shift', 'Dartgun', 'Image Enhance', 'Low Light/IR/UV', 'MicroOptics', 'MicroVideo', 'Radiation Detector', 'Targeting Scope', 'TeleOptics', 'Virtuality', 'Cyberaudio Suite', 'Amplified Hearing', 'Audio Recorder', 'Bug Detector', 'Homing Tracer', 'Internal Agent', 'Level Damper', 'Radio Communicator', 'Radio Scanner/Music Player', 'Radar Detector', 'Scrambler/Descrambler', 'Voice Stress Analyzer', 'Audio Vox', 'Contraceptive Implant', 'Enhanced Antibodies', 'Cybersnake', 'Gills', 'Grafted Muscle and Bone Lace', 'Independent Air Supply', 'Midnight Lady Sexual Implant', 'Mr. Studd Sexual Implant', 'Nasal Filters', 'Radar/Sonar Implant', 'Toxin Binders', 'Vampyres', 'Hidden Holster', 'Skin Weave', 'Subdermal Armor', 'Subdermal Pocket', 'Cyberarm', 'Standard Hand', 'Big Knucks', 'Cyberdeck', 'Grapple Hand', 'Medscanner', 'Popup Grenade Launcher', 'Popup Melee Weapon', 'Popup Shield', 'Popup Ranged Weapon', 'Quick Change Mount', 'Rippers', 'Scratchers', 'Shoulder Cam', "Slice 'N Dice", 'Subdermal Grip', 'Techscanner', 'Tool Hand', 'Wolvers', 'Cyberleg', 'Standard Foot', 'Grip Foot', 'Jump Booster', 'Skate Foot', 'Talon Foot', 'Web Foot', 'Hardened Shielding', 'Plastic Covering', 'Realskinn Covering', 'Superchrome Covering', 'Artificial Shoulder Mount', 'Implanted Linear Frame Beta', 'Implanted Linear Frame Sigma', 'MultiOptic Mount', 'Sensor Array', 'Hardened Shielding', 'Plastic Covering', 'Realskinn Covering', 'Superchrome Covering'];

// ------------------------------------------------------------ nome em inglês → catálogo
const N = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const WEAPON_EN = { lightmelee: 'branca_leve', mediummelee: 'branca_media', heavymelee: 'branca_pesada', veryheavymelee: 'branca_mpesada', mediumpistol: 'pistola_media', heavypistol: 'pistola_pesada', veryheavypistol: 'pistola_mpesada', smg: 'smg', heavysmg: 'smg_pesada', shotgun: 'espingarda', assaultrifle: 'rifle_assalto', sniperrifle: 'rifle_sniper', bows: 'arco', bow: 'arco', crossbow: 'arco', bowsandcrossbows: 'arco', grenadelauncher: 'lanca_granadas', rocketlauncher: 'lanca_misseis' };
const EXOTIC_EN = { airpistol: 'pistola_ar', battleglove: 'luva_batalha', hurricane: 'hurricane', dartgun: 'dartgun', flamethrower: 'lanca_chamas', kendachimonothree: 'mono_three', monothree: 'mono_three', malorian: 'malorian', microwaver: 'microwaver', cowboy: 'cowboy', railgun: 'railgun', shrieker: 'shrieker', stunbaton: 'bastao_atordoante', stungun: 'pistola_atordoante', helix: 'helix' };
const ARMOR_EN = { leathers: 'couros', kevlar: 'kevlar', lightarmorjack: 'leve', bodyweight: 'traje', bodyweightsuit: 'traje', mediumarmorjack: 'media', heavyarmorjack: 'pesada', flak: 'flak', metalgear: 'metalgear' };
const GEAR_EN = { agent: 'agent', airhypo: 'airhypo', antismogbreathingmask: 'mascara', audiorecorder: 'gravador', autoleveldampeningearprotectors: 'abafador', binoculars: 'binoculos', braindanceviewer: 'bd_viewer', bugdetector: 'detector_escuta', carryall: 'carryall', chemicalanalyzer: 'analisador', computer: 'computador', cryopump: 'cryopump', cryotank: 'cryotank', cyberdeckpoor: 'deck_ma', cyberdeck: 'deck', cyberdeckexcellent: 'deck_ex', disposablecellphone: 'celular', drumsynthesizer: 'bateria_sint', ducttape: 'fita', electricguitarotherinstrument: 'guitarra', flashlight: 'lanterna', foodstick: 'food_stick', glowpaint: 'tinta_glow', glowstick: 'glow_stick', grapplegun: 'grapple', handcuffs: 'algemas', homingtracer: 'rastreador', inflatablebedsleepbag: 'cama', kibblepack: 'kibble', linearframebeta: 'frame_beta', linearframesigma: 'frame_sigma', lockpickingset: 'gazuas', medscanner: 'medscanner', medtechbag: 'medtech_bag', memorychip: 'chip', mre: 'mre', personalcarepak: 'carepak', pocketamplifier: 'amplificador', radardetector: 'detector_radar', radiocommunicator: 'radio', radioscannermusicplayer: 'scanner_radio', roadflare: 'sinalizador', rope60myd: 'corda', rope: 'corda', scramblerdescrambler: 'scrambler', smartglasses: 'smart_glasses', techbag: 'tech_bag', techscanner: 'techscanner', techtool: 'techtool', tentandcampingequipment: 'barraca', vialofbiotoxin: 'frasco_biotoxina', vialofpoison: 'frasco_veneno', videocamera: 'camera', virtualitygoggles: 'oculos_virtualidade' };
const CYBER_EN = {};
['biomonitor', 'chemskin', 'emp_threading', 'light_tattoo', 'shift_tacts', 'skinwatch', 'techhair', 'neural_link', 'interface_plugs', 'bd_recorder', 'chipware_socket', 'kerenzikov', 'sandevistan', 'chip_analisador', 'chip_memoria', 'olfactory', 'pain_editor', 'skill_chip', 'tactile', 'cybereye', 'anti_dazzle', 'chyron', 'color_shift', 'eye_dartgun', 'image_enhance', 'lowlight', 'microoptics', 'microvideo', 'rad_detector', 'targeting_scope', 'teleoptics', 'virtuality', 'cyberaudio', 'amp_hearing', 'audio_rec', 'bug_det', 'homing', 'internal_agent', 'level_damper', 'radio_comm', 'radio_scanner', 'radar_det', 'scrambler_i', 'voice_stress', 'audiovox', 'contraceptivo', 'antibodies', 'cybersnake', 'gills', 'muscle_lace', 'air_supply', 'midnight_lady', 'mr_studd', 'nasal', 'radar_sonar', 'toxin_binders', 'vampyres', 'hidden_holster', 'skin_weave', 'subdermal_armor', 'subdermal_pocket', 'cyberarm', 'standard_hand', 'big_knucks', 'arm_cyberdeck', 'grapple_hand', 'arm_medscanner', 'popup_gl', 'popup_melee', 'popup_shield', 'popup_ranged', 'quick_change', 'rippers', 'scratchers', 'shoulder_cam', 'slice_dice', 'subdermal_grip', 'arm_techscanner', 'tool_hand', 'wolvers', 'cyberleg', 'standard_foot', 'grip_foot', 'jump_booster', 'skate_foot', 'talon_foot', 'web_foot', 'hardened', 'plastic', 'realskinn', 'superchrome', 'shoulder_mount', 'frame_beta_i', 'frame_sigma_i', 'multioptic', 'sensor_array']
  .forEach((id, i) => { CYBER_EN[N(CYBER_V1[i])] = id; });
/** Nomes extras (suplementos e grafias dos livros) → id do catálogo; [id, tipo de arma retrátil]. */
const CYBER_EXTRA = {
  reflexcoprocesor: 'x_reflex_coproc', reflexcoprocessor: 'x_reflex_coproc', reflex: 'x_reflex_coproc', kiroshioptishield: 'x_optishield', kiroshioptishields: 'x_optishield', sycustfleshweave: 'x_fleshweave',
  combatjaw: 'x_combat_jaw', psiberstuffwatchman: 'x_watchman', ravenmicrocyberneticsmicrowaldo: 'x_microwaldo', leadsturnonshowofnails: 'x_show_off_nails', perfectfitcyberfoot: 'x_perfectfit',
  hardenedshielding: 'hardened', implantedlinearframesigma: 'frame_sigma_i', implantedlinearframebeta: 'frame_beta_i', linearframesigma: 'frame_sigma_i', linearframebeta: 'frame_beta_i',
  skinweave: 'skin_weave', subermalarmor: 'subdermal_armor', lowlightinfraredv: 'lowlight', lowlightinfrareduv: 'lowlight', medicalgradecyberarm: 'cyberarm', medicalgradecyberleg: 'cyberleg', medicalgradecybereye: 'cybereye',
  cyberaudio: 'cyberaudio', toolhand: 'tool_hand', realskincovering: 'realskinn', realskinncovering: 'realskinn', superchrome: 'superchrome', chipwaresocket: 'chipware_socket', chipware: 'chipware_socket',
  interfaceplugs: 'interface_plugs', plugs: 'interface_plugs', bonelace: 'muscle_lace', grafedmuscleandbonelace: 'muscle_lace', graftedmuscleandbonelace: 'muscle_lace', grafedmuscleandbone: 'muscle_lace', graftedmuscleandbone: 'muscle_lace', lace: 'muscle_lace',
  skilchip: 'skill_chip', skillchip: 'skill_chip', chemicalanalyzer: 'chip_analisador', jumpbosters: 'jump_booster', jumpboosters: 'jump_booster', amplifiedhearing: 'amp_hearing', amplified: 'amp_hearing',
  cyberarmwgrapplehand: 'grapple_hand', artificialshouldermount: 'shoulder_mount', multiopticmount: 'multioptic',
};
const POPUP = [[/chainknife/i, 'popup_melee', 'branca_media'], [/popup (?:melee )?(?:heavy )?melee|popup melee heavy/i, 'popup_melee', 'branca_pesada'], [/hellbringer/i, 'popup_ranged', 'pistola_mpesada'], [/popup kendachi flamethrower/i, 'popup_ranged', 'espingarda'], [/popup microwaver/i, 'popup_ranged', 'pistola_mpesada']];
/** "Cyberarm x2 w/ Hardened Shielding x2 & Wolvers" → [{ id, n }] (uma entrada por instalação). */
export function parseCyberEN(str) {
  const out = [];
  const one = (raw, times = 1) => {
    let s = String(raw).replace(/TUp\s*\([^)]*\)\s*/gi, '').replace(/\((?:ROF|\d)[^)]*\)?/g, '').trim();
    const mx = s.match(/\s*x(\d+)\s*$/i);
    const n = (mx ? +mx[1] : 1) * times;
    s = s.replace(/\s*x\d+\s*$/i, '').trim();
    if (!s || /^\d|^&|^none$/i.test(s)) return;
    const pop = POPUP.find(([re]) => re.test(s));
    if (pop) { for (let i = 0; i < n; i++) out.push({ id: pop[1], wtype: pop[2], label: s }); return; }
    const k = N(s).replace(/^w/, '');
    const id = CYBER_EXTRA[N(s)] || CYBER_EN[N(s)] || CYBER_EXTRA[k] || Object.entries(CYBER_EN).find(([kk]) => N(s).startsWith(kk))?.[1];
    for (let i = 0; i < n; i++) out.push({ id: id || '', label: s });
  };
  const [found, opts] = String(str).split(/\s+w\/\s*/i);
  const fm = found.match(/\s*x(\d+)\s*$/i);
  one(found);
  if (opts) for (const o of opts.split(/\s*(?:,|&)\s*/)) one(o);
  void fm;
  return out;
}
const AMMO_Q = [['armorpiercing', 'ap'], ['biotoxin', 'biotoxina'], ['emp', 'emp'], ['expansive', 'expansiva'], ['flashbang', 'flashbang'], ['incendiary', 'incendiaria'], ['poison', 'veneno'], ['rubber', 'borracha'], ['sleep', 'dormir'], ['smart', 'inteligente'], ['smoke', 'fumaca'], ['teargas', 'lacrimogeneo'], ['acid', 'basica'], ['basic', 'basica']];
const AMMO_C = [['veryheavypistol', 'pmp'], ['heavypistol', 'pp'], ['mediumpistol', 'pm'], ['shotgunslug', 'balote'], ['slug', 'balote'], ['shotgunshell', 'cartucho'], ['shell', 'cartucho'], ['rifle', 'rifle'], ['arrow', 'flecha'], ['grenade', 'granada'], ['rocket', 'missil']];
const ROLE_EN = { rockerboy: 'rockerboy', solo: 'solo', netrunner: 'netrunner', tech: 'tech', medtech: 'medtech', media: 'media', exec: 'exec', executive: 'exec', lawman: 'lawman', fixer: 'fixer', nomad: 'nomad' };
const nameOfV2 = (t) => String(t || '').replace(/([A-Z0-9])(?=[a-z0-9])/g, ' $1').trim();

/** Converte a exportação do Companion em dados de ficha do VTT. Devolve { name, kind, data, report }. */
export function convertCompanion(src) {
  const v2 = src.version === 2 || !!src.stats;
  const npc = src.characterType === 'NPC' || src.character_type_id === 1;
  const kind = npc ? 'cnpc' : 'edge';
  const d = cprDefaults(kind);
  const rep = { ok: [], miss: [] };
  // STATs
  if (v2) for (const [k, v] of Object.entries(src.stats || {})) { if (STAT_V2[k]) d.stats[STAT_V2[k]] = +v || 0; }
  else for (const s of src.stat || []) if (STAT_V1[s.stat_type_id]) d.stats[STAT_V1[s.stat_type_id]] = +s.points || 0;
  // habilidades
  for (const k of Object.keys(d.skills)) d.skills[k] = 0;
  const setSkill = (en, lv) => {
    if (/^interface$/i.test(en)) { d.net.iface = +lv || 0; return; }
    const key = SKILL_EN[en] || SKILL_EN[nameOfV2(en)] || Object.entries(SKILL_EN).find(([n]) => N(n) === N(en))?.[1];
    if (key) d.skills[key] = Math.max(+d.skills[key] || 0, +lv || 0); else rep.miss.push(`habilidade ${en}`);
  };
  const V2_FIX = { WardrobeAndStyle: 'Wardrobe & Style', PilotAir: 'Pilot Air Vehicle', PilotSea: 'Pilot Sea Vehicle', Language: 'Language (Streetslang)', WeaponsTech: 'Weaponstech', AirVehicleTech: 'Air Vehicle Tech', SeaVehicleTech: 'Sea Vehicle Tech', LandVehicleTech: 'Land Vehicle Tech', MeleeWeapon: 'Melee Weapon' };
  if (v2) for (const [k, v] of Object.entries(src.skills || {})) setSkill(V2_FIX[k] || k, v);
  else for (const s of src.skill || []) if (SKILL_V1[s.skill_type_id]) setSkill(SKILL_V1[s.skill_type_id], s.points);
  // papel (o export não tem campo fixo: procura chaves com "role" e o caminho de vida do papel)
  let role = '', rank = 0;
  for (const [k, v] of Object.entries(src)) {
    if (!/role/i.test(k)) continue;
    if (typeof v === 'string' && ROLE_EN[N(v)]) role = ROLE_EN[N(v)];
    if (typeof v === 'number' && /rank|level|ability/i.test(k)) rank = v;
    if (v && typeof v === 'object') for (const [k2, v2_] of Object.entries(v)) { if (typeof v2_ === 'string' && ROLE_EN[N(v2_)]) role ||= ROLE_EN[N(v2_)]; if (typeof v2_ === 'number' && /rank|level/i.test(k2)) rank ||= v2_; }
  }
  if (!role) { const m = String(src.background || '').match(/\b(Rockerboy|Solo|Netrunner|Medtech|Tech|Media|Exec|Lawman|Fixer|Nomad)\b/i); if (m) role = ROLE_EN[N(m[1])]; }
  if (!role && d.net.iface > 0) role = 'netrunner';
  if (role === 'netrunner' && d.net.iface) rank ||= d.net.iface;
  if (!npc) { d.role = role || 'solo'; d.rank = rank || 4; }
  else d.realname = role ? role : '';
  // HP e Humanidade
  const D = derived({ kind, data: d });
  d.hp = { cur: +src.health || D.hpMax, max: D.hpMax };
  d.humanity = { cur: +src.humanity || 10 * d.stats.emp, max: 10 * d.stats.emp };
  d.luck = d.stats.luck;
  d.eb = +(src.eurobucks ?? src.money ?? src.cash ?? src.eb ?? d.eb) || 0;
  d.rep = +(src.reputation ?? 0) || 0;
  d.ip = +(src.improvementPoints ?? src.improvement_points ?? 0) || 0;
  // itens
  d.weapons = []; d.cyber = []; d.gear = []; d.ammo = []; d.drugs = []; d.net.programs = [];
  const list = (k) => (Array.isArray(src[k]) ? src[k] : Object.values(src[k] || {}));
  const qOf = (it) => { const q = N(it.quality ?? (it.quality === 0 ? 'poor' : '')); return q === 'poor' || it.quality === 0 ? 'ma' : q === 'excellent' || it.quality === 2 ? 'excelente' : 'padrao'; };
  const addWeapon = (name, q, it) => {
    const n = N(name).replace(/weapon$/, '');
    const exo = Object.entries(EXOTIC_EN).find(([k]) => n.includes(k));
    if (exo) { const x = EXOTIC.find((e) => e.id === exo[1]); d.weapons.push(weaponFrom(x)); return rep.ok.push(x.name); }
    const id = WEAPON_EN[n.replace(/(poor|excellent|standard)$/, '')];
    if (!id) return rep.miss.push(`arma ${name}`);
    const w = weaponFrom(WEAPONS.find((x) => x.id === id), q);
    if (it?.description) w.name = `${w.name}`;
    if (q !== 'padrao') w.name += q === 'ma' ? ' (má qualidade)' : ' (excelente)';
    d.weapons.push(w); rep.ok.push(w.name);
  };
  const addArmor = (name) => {
    const n = N(name), head = /head|helmet/.test(n), base = n.replace(/(body|head|helmet|armor)$/g, '').replace(/body$/, '');
    const id = ARMOR_EN[base] || Object.entries(ARMOR_EN).find(([k]) => base.startsWith(k))?.[1];
    if (/shield/.test(n)) { d.gear.push({ id: 'escudo', name: 'Escudo à Prova de Balas', desc: '10 HP' }); return rep.ok.push('Escudo'); }
    if (!id) return rep.miss.push(`armadura ${name}`);
    const x = ARMORS.find((a) => a.id === id);
    if (x.both) { d.armor.head = armorFrom(x); d.armor.body = armorFrom(x); }
    else if (head) d.armor.head = armorFrom(x); else if ((+d.armor.body.sp || 0) <= x.sp || d.armor.body.name === 'Kevlar') d.armor.body = armorFrom(x);
    rep.ok.push(x.name + (head ? ' (cabeça)' : ''));
  };
  const addAmmo = (name, qty) => {
    const n = N(name);
    const q = AMMO_Q.find(([k]) => n.includes(k))?.[1] || 'basica', c = AMMO_C.find(([k]) => n.includes(k))?.[1];
    if (/battery/.test(n)) return d.gear.push({ name: 'Bateria', desc: `×${qty}` });
    if (!c) return rep.miss.push(`munição ${name}`);
    const j = d.ammo.findIndex((x) => x.id === q && x.cal === c);
    if (j >= 0) d.ammo[j].n += +qty || 0; else d.ammo.push({ id: q, cal: c, n: +qty || 0 });
    rep.ok.push(`${AMMO.find((a) => a.id === q)?.name} ${c} ×${qty}`);
  };
  const addGear = (name, qty, it) => {
    const n = N(name);
    const drug = DRUGS.find((x) => N(x.name) === n);
    if (drug) { d.drugs.push({ id: drug.id, doses: +qty || 1, active: false, addicted: false }); return rep.ok.push(drug.name); }
    const ph = PHARMA.find((x) => N(x.name) === n || N({ antibiotico: 'antibiotic' }[x.id]) === n);
    if (ph) { d.roleData.medtech.doses[ph.id] = (+d.roleData.medtech.doses[ph.id] || 0) + (+qty || 1); return rep.ok.push(ph.name); }
    const id = GEAR_EN[n];
    const g = GEAR.find((x) => x.id === id);
    if (g) { for (let i = 0; i < Math.max(1, Math.min(+qty || 1, 1)); i++) d.gear.push({ id: g.id, name: g.name + (+qty > 1 ? ` ×${qty}` : ''), desc: it?.description || g.d }); if (g.deck) d.net.deck = { name: g.name, slots: g.deck }; return rep.ok.push(g.name); }
    d.gear.push({ name: name + (+qty > 1 ? ` ×${qty}` : ''), desc: it?.description || '' }); rep.ok.push(`${name} (item livre)`);
  };
  const addCyber = (name, it) => {
    const id = CYBER_EN[N(name)] || Object.entries(CYBER_EN).find(([k]) => N(name).startsWith(k))?.[1];
    const c = CYBERWARE.find((x) => x.id === id);
    if (!c) { d.cyber.push({ name, hl: 0, desc: it?.description || '', installed: true }); return rep.miss.push(`cyberware ${name} (adicionado sem regra)`); }
    d.cyber.push({ id: c.id, name: c.name, hl: c.hl, installed: it?.installed !== false && it?.isInstalled !== false, desc: c.d });
    if (c.sp) d.subSP = { head: c.sp, body: c.sp };
    if (c.id === 'cyberarm') d.cyberarm = true;
    rep.ok.push(c.name);
  };
  const addProgram = (name) => {
    const it = PROGRAMS.find((x) => N(x.name) === N(name)) || ICE.find((x) => N(x.name) === N(name));
    if (!it) return rep.miss.push(`programa ${name}`);
    d.net.programs.push(it.per ? { id: it.id, name: it.name, cls: it.cls === 'apr' ? 'Black ICE antiprograma' : 'Black ICE antipessoal', ice: true, atk: it.atk, def: it.def, per: it.per, spd: it.spd, rez: { cur: it.rez, max: it.rez }, active: false, d: it.d }
      : { id: it.id, name: it.name, cls: it.cls, atk: it.atk, def: it.def, rez: { cur: it.rez, max: it.rez }, active: false, d: it.d });
    rep.ok.push(it.name);
  };
  if (v2) {
    for (const it of list('weapons')) addWeapon(nameOfV2(it.type), qOf(it), it);
    for (const it of list('armor')) addArmor(nameOfV2(it.type));
    for (const it of list('ammunition')) addAmmo(nameOfV2(it.type), it.quantity);
    for (const it of list('gear')) addGear(nameOfV2(it.type), it.quantity, it);
    for (const it of list('clothing')) d.gear.push({ id: 'moda', name: nameOfV2(it.type), desc: it.description || 'Moda' });
    for (const it of list('cyberware')) addCyber(nameOfV2(it.type), it);
    for (const it of list('programs')) addProgram(nameOfV2(it.type));
    for (const it of list('vehicles')) d.gear.push({ name: nameOfV2(it.type), desc: 'Veículo (crie-o na aba Atores › Veículos)' });
  } else {
    for (const it of src.weapon || []) addWeapon(WEAPON_V1[it.weapon_type_id] || '', it.quality === 0 ? 'ma' : it.quality === 2 ? 'excelente' : 'padrao', it);
    for (const it of src.armor || []) addArmor(ARMOR_V1[+it.armor_type_id] || '');
    for (const it of src.ammunition || []) addAmmo(AMMO_V1[it.ammunition_type_id] || '', it.quantity ?? it.amount ?? 10);
    for (const it of src.gear || []) addGear(GEAR_V1[it.gear_type_id] || 'Item', it.quantity ?? 1, it);
    for (const it of src.clothing || []) d.gear.push({ id: 'moda', name: `Roupa ${it.clothing_type_id ?? ''}`, desc: 'Moda' });
    for (const it of src.cybergear || []) addCyber(CYBER_V1[it.cybergear_type_id] || 'Cyberware', it);
    for (const it of src.program || []) addProgram(PROGRAM_V1[it.program_type_id] || '');
  }
  // caminho de vida e contatos
  const lp = [src.identifyingFeatures ?? src.identifying_features, src.background, src.personality ? `Personalidade\n${src.personality}` : ''].filter(Boolean).join('\n\n');
  d.lifepath = lp;
  const rel = (c) => (c.relationship === 'romance' ? 'Romance' : c.relationship === 'enemy' ? 'Inimigo' : c.contact_type_id === 1 ? 'Inimigo' : c.contact_type_id === 3 ? 'Romance' : 'Amigo');
  d.contacts = (src.contact || Object.values(src.contacts || {})).map((c) => ({ name: c.name || '', rel: rel(c), desc: [c.organization, c.position, c.details].filter(Boolean).join(' · ') }));
  if (src.notes) d.notes = src.notes;
  const name = src.handle || src.name || 'Importado';
  if (src.name && src.handle && src.name !== src.handle) d.realname = src.name;
  return { name, kind, data: d, report: rep };
}

/** Diálogo: código do Companion ou arquivo .json; aplica numa ficha existente ou cria uma nova. */
export async function importDialog(target) {
  const ans = await cask(`<h3>IMPORTAR DO CYBERPUNK RED COMPANION</h3>
    <p class="hint">No app (ou em cyberpunkred.com), abra o personagem → <b>Exportar</b>: ele gera um <b>código de 6 caracteres</b>. Cole aqui. Também dá para usar o arquivo .json exportado.</p>
    <div class="row"><label class="fld"><span>CÓDIGO DE EXPORTAÇÃO</span><input name="code" maxlength="12" placeholder="ex.: A1B2C3" style="text-transform:uppercase;letter-spacing:.2em;font-size:18px"></label></div>
    ${target ? `<p class="warnc">Vai SUBSTITUIR a ficha de ${esc(target.name)} (STATs, habilidades, itens, cyberware, caminho de vida).</p>` : ''}
    <div class="row end"><button class="ghost" data-x="1">Cancelar</button><button data-v="file">Abrir arquivo .json…</button><button class="primary" data-v="code">Importar código</button></div>`);
  if (!ans) return;
  let src;
  try {
    if (ans.v === 'file') { const f = await pickFile('.json,application/json'); if (!f) return; const j = JSON.parse(await f.text()); src = j.fields ? parseFirebase(j.fields) : j; }
    else { if (!ans.code.trim()) return toast('Digite o código', 'err'); toast('Buscando no Companion…'); src = await fetchCompanion(ans.code.toUpperCase()); }
  } catch (e) { console.error(e); return toast(`Não consegui importar: ${e.message}`, 'err'); }
  const out = convertCompanion(src);
  if (out.kind === 'cnpc' && !isGM() && !target) out.kind = 'edge';
  if (target) {
    send('actor.set', { id: target.id, path: 'data', value: { ...out.data, accent: target.data?.accent || out.data.accent } });
    send('actor.set', { id: target.id, path: 'name', value: out.name });
  } else send('actor.create', { kind: out.kind, name: out.name, data: out.data });
  const miss = out.report.miss;
  await cask(`<h3>IMPORTADO: ${esc(out.name)}</h3><p>${esc(out.data.role ? `${out.data.role.toUpperCase()} rank ${out.data.rank}` : 'NPC')} · ${out.report.ok.length} itens reconhecidos.</p>
    ${miss.length ? `<p class="warnc">Não reconhecidos (${miss.length}): ${esc(miss.join(', '))}</p>` : '<p class="okc">Tudo reconhecido.</p>'}
    <p class="hint">O export não informa o papel com certeza: confira o PAPEL e o rank na ficha. A Humanidade e o HP vêm do app.</p>
    <div class="row end"><button class="primary" data-v="ok">OK</button></div>`);
}
