import { D, type CategoryDef } from '../types';
import { u } from './helpers';

const GR = 'Regional and historical';

export const regional: CategoryDef[] = [
  { id: 'hlength', name: 'Historical length', group: GR, dim: D.length, base: 'metre', defaultFrom: 'covado', defaultTo: 'm', units: [
    u('m', 'metre', 'm', '1'), u('cm', 'centimetre', 'cm', '0.01'), u('ft', 'foot', 'ft', '0.3048'), u('in', 'inch', 'in', '0.0254'),
    u('covado', 'côvado', 'côvado', '0.66', { variant: 'PT', aliases: ['covado', 'covados'] }), u('palmo', 'palmo', 'palmo', '0.22', { variant: 'PT', aliases: ['palmos'] }),
    u('vara', 'vara', 'vara', '1.10', { variant: 'PT', aliases: ['varas'] }), u('petp', 'pé (Portuguese foot)', 'pé', '0.33', { variant: 'PT', aliases: ['pe'] }),
    u('polegada', 'polegada', 'polegada', '0.0275', { variant: 'PT', aliases: ['polegadas'] }), u('braca', 'braça', 'braça', '2.2', { variant: 'PT', aliases: ['braca', 'bracas'] }),
    u('sun', 'sun', 'sun', '1/33', { variant: 'JP' }), u('shaku', 'shaku', 'shaku', '10/33', { variant: 'JP' }), u('ken', 'ken', 'ken', '20/11', { variant: 'JP' }),
    u('jo', 'jō', 'jō', '100/33', { variant: 'JP', aliases: ['jo'] }), u('cho', 'chō', 'chō', '1200/11', { variant: 'JP', aliases: ['cho'] }), u('ri', 'ri', 'ri', '43200/11', { variant: 'JP' }),
    u('cun', 'cùn', 'cùn', '1/30', { variant: 'CN', aliases: ['cun'] }), u('chi', 'chǐ', 'chǐ', '1/3', { variant: 'CN', aliases: ['chi'] }), u('zhang', 'zhàng', 'zhàng', '10/3', { variant: 'CN', aliases: ['zhang'] }),
    u('li', 'lǐ', 'lǐ', '500', { variant: 'CN', aliases: ['li'] }),
    u('barleycorn', 'barleycorn', 'barleycorn', '0.0254/3', { variant: 'EN', aliases: ['barleycorns'] }), u('span', 'span', 'span', '0.2286', { variant: 'EN', aliases: ['spans'] }),
    u('cubit', 'cubit', 'cubit', '0.4572', { variant: 'EN', aliases: ['cubits'] }), u('ell', 'ell', 'ell', '1.143', { variant: 'EN', aliases: ['ells'] }),
    u('pes', 'pes (Roman foot)', 'pes', '0.296', { variant: 'RO approx', aliases: ['roman foot'] }), u('passus', 'passus', 'passus', '1.48', { variant: 'RO approx' }),
    u('milp', 'mille passus (Roman mile)', 'mille passus', '1480', { variant: 'RO approx', aliases: ['roman mile'] }),
    u('didot', 'Didot point', 'pt (Didot)', '0.000376065', { variant: 'typo', aliases: ['didot point'] }), u('cicero', 'cicero', 'cicero', '0.004512780', { variant: 'typo' }),
  ] },
  { id: 'hmass', name: 'Historical mass', group: GR, dim: D.mass, base: 'kilogram', defaultFrom: 'arroba', defaultTo: 'kg', units: [
    u('kg', 'kilogram', 'kg', '1'), u('g', 'gram', 'g', '0.001'), u('lb', 'pound', 'lb', '0.45359237'),
    u('arratel', 'arrátel', 'arrátel', '0.459', { variant: 'PT', aliases: ['arratel', 'arrateis'] }), u('onca', 'onça', 'onça', '0.0286875', { variant: 'PT', aliases: ['onca'] }),
    u('marco', 'marco', 'marco', '0.2295', { variant: 'PT', aliases: ['marcos'] }), u('arroba', 'arroba', '@', '14.688', { variant: 'PT', aliases: ['arrobas', 'arroba'] }),
    u('quintalpt', 'quintal (Portuguese)', 'quintal', '58.752', { variant: 'PT', aliases: ['quintal'] }),
    u('monme', 'monme', 'monme', '0.00375', { variant: 'JP', aliases: ['momme'] }), u('kin', 'kin', 'kin', '0.6', { variant: 'JP' }), u('kan', 'kan', 'kan', '3.75', { variant: 'JP' }),
    u('qian', 'qián', 'qián', '0.005', { variant: 'CN', aliases: ['qian'] }), u('liang', 'liǎng', 'liǎng', '0.05', { variant: 'CN', aliases: ['liang', 'tael'] }),
    u('jin', 'jīn', 'jīn', '0.5', { variant: 'CN', aliases: ['jin', 'catty'] }), u('dan', 'dàn (picul)', 'dàn', '50', { variant: 'CN', aliases: ['dan', 'picul'] }),
    u('tola', 'tola', 'tola', '0.0116638038', { variant: 'IN', aliases: ['tolas'] }), u('seer', 'seer', 'seer', '0.93310430', { variant: 'IN', aliases: ['ser'] }),
    u('maund', 'maund', 'maund', '37.3241722', { variant: 'IN', aliases: ['maunds'] }),
    u('dram', 'dram (avoirdupois)', 'dr', '0.45359237/256', { variant: 'EN', aliases: ['drams'] }), u('scruple', 'scruple', 'scruple', '0.0012959782', { variant: 'EN', aliases: ['scruples'] }),
    u('dwt', 'pennyweight', 'dwt', '0.00155517384', { variant: 'EN', aliases: ['pennyweights'] }), u('quarter', 'quarter (28 lb)', 'qr', '12.70058636', { variant: 'EN', aliases: ['quarters'] }),
    u('cwt', 'hundredweight (long)', 'cwt', '50.80234544', { variant: 'UK', aliases: ['long hundredweight'] }), u('cental', 'cental (short hundredweight)', 'cental', '45.359237', { variant: 'US', aliases: ['short hundredweight'] }),
    u('libra', 'libra (Roman pound)', 'libra', '0.3273', { variant: 'RO approx' }),
  ] },
  { id: 'harea', name: 'Historical area', group: GR, dim: D.area, base: 'square metre', defaultFrom: 'tsubo', defaultTo: 'm2', units: [
    u('m2', 'square metre', 'm²', '1'), u('ha', 'hectare', 'ha', '10000'), u('ac', 'acre', 'ac', '4046.8564224'),
    u('tsubo', 'tsubo', 'tsubo', '400/121', { variant: 'JP', aliases: ['tsubos'] }), u('se', 'se', 'se', '12000/121', { variant: 'JP' }), u('tan', 'tan', 'tan', '120000/121', { variant: 'JP' }),
    u('chojp', 'chō (area)', 'chō²', '1200000/121', { variant: 'JP' }), u('mu', 'mǔ', 'mǔ', '10000/15', { variant: 'CN', aliases: ['mu'] }), u('qing', 'qǐng', 'qǐng', '1000000/15', { variant: 'CN', aliases: ['qing'] }),
    u('guntha', 'guntha', 'guntha', '101.1714', { variant: 'IN' }), u('rood', 'rood', 'rood', '1011.7141056', { variant: 'EN', aliases: ['roods'] }),
    u('perch', 'square perch', 'sq perch', '25.29285264', { variant: 'EN', aliases: ['square rod'] }),
  ] },
  { id: 'hvolume', name: 'Historical volume', group: GR, dim: D.volume, base: 'cubic metre', defaultFrom: 'almude', defaultTo: 'l', units: [
    u('l', 'litre', 'L', '0.001'), u('m3', 'cubic metre', 'm³', '1'),
    u('quartilho', 'quartilho', 'quartilho', '0.00035', { variant: 'PT', aliases: ['quartilhos'] }), u('canada', 'canada', 'canada', '0.0014', { variant: 'PT', aliases: ['canadas'] }),
    u('almude', 'almude (Lisbon)', 'almude', '0.0168', { variant: 'PT', aliases: ['almudes'] }), u('pipa', 'pipa (26 almudes)', 'pipa', '0.4368', { variant: 'PT', aliases: ['pipas'] }),
    u('alqueire', 'alqueire (Lisbon, dry)', 'alqueire', '0.0138', { variant: 'PT', aliases: ['alqueires'] }), u('moio', 'moio (60 alqueires)', 'moio', '0.828', { variant: 'PT', aliases: ['moios'] }),
    u('go', 'gō', 'gō', '2.401/1331/10', { variant: 'JP', aliases: ['go'] }), u('sho', 'shō', 'shō', '2.401/1331', { variant: 'JP', aliases: ['sho'] }),
    u('to', 'to', 'to', '2.401/1331*10', { variant: 'JP' }), u('koku', 'koku', 'koku', '2.401/1331*100', { variant: 'JP' }),
    u('sheng', 'shēng', 'shēng', '0.001', { variant: 'CN', aliases: ['sheng'] }), u('dou', 'dǒu', 'dǒu', '0.01', { variant: 'CN', aliases: ['dou'] }),
    u('gill', 'gill (UK)', 'gill', '0.00454609/32', { variant: 'UK', aliases: ['gills'] }), u('firkin', 'firkin (9 UK gal)', 'firkin', '9*0.00454609', { variant: 'UK', aliases: ['firkins'] }),
    u('bushuk', 'bushel (UK)', 'bu (UK)', '8*0.00454609', { variant: 'UK' }), u('peckuk', 'peck (UK)', 'pk (UK)', '2*0.00454609', { variant: 'UK' }),
    u('hogshead', 'hogshead (wine, 63 US gal)', 'hogshead', '63*0.003785411784', { variant: 'US', aliases: ['hogsheads'] }),
    u('hogsheadbeer', 'hogshead (beer, 54 UK gal)', 'hogshead (beer)', '54*0.00454609', { variant: 'UK' }), u('barrelbeer', 'barrel (beer, 36 UK gal)', 'barrel (UK beer)', '36*0.00454609', { variant: 'UK' }),
  ] },
];
