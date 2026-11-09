import { D, type CategoryDef } from '../types';
import { u } from './helpers';

const GL = 'Light, sound and radiation';
const FT = '0.3048';

export const light: CategoryDef[] = [
  { id: 'illuminance', name: 'Illuminance', group: GL, dim: D.illuminance, base: 'lux', defaultFrom: 'fc', defaultTo: 'lx', units: [
    u('lx', 'lux', 'lx', '1', { aliases: ['lumen per square metre', 'lm/m²', 'lm/m2'] }), u('klx', 'kilolux', 'klx', '1000'), u('mlx', 'millilux', 'mlx', '0.001'),
    u('fc', 'foot-candle', 'fc', `1/(${FT}*${FT})`, { aliases: ['footcandle', 'foot candle', 'lm/ft²', 'lm/ft2'] }),
    u('ph', 'phot', 'ph', '1e4'), u('nx', 'nox', 'nx', '0.001'),
  ] },
  { id: 'luminance', name: 'Luminance', group: GL, dim: D.luminance, base: 'candela per square metre (nit)', defaultFrom: 'fl', defaultTo: 'nit', units: [
    u('nit', 'candela per square metre (nit)', 'cd/m²', '1', { aliases: ['nit', 'nits', 'cd/m2'] }), u('kcdm2', 'kilocandela per square metre', 'kcd/m²', '1000'),
    u('sb', 'stilb', 'sb', '1e4'), u('lam', 'lambert', 'L', '10000/pi', { aliases: ['lamberts'] }), u('mlam', 'millilambert', 'mL (lambert)', '10/pi'),
    u('fl', 'foot-lambert', 'fL', `1/(pi*${FT}*${FT})`, { aliases: ['footlambert', 'foot lambert'] }),
    u('asb', 'apostilb', 'asb', '1/pi'), u('cdft2', 'candela per square foot', 'cd/ft²', `1/(${FT}*${FT})`, { aliases: ['cd/ft2'] }),
    u('cdin2', 'candela per square inch', 'cd/in²', '1/(0.0254*0.0254)', { aliases: ['cd/in2'] }),
  ] },
  { id: 'lumint', name: 'Luminous intensity', group: GL, dim: D.luminous, base: 'candela', defaultFrom: 'cp', defaultTo: 'cd', units: [
    u('cd', 'candela', 'cd', '1', { aliases: ['candelas'] }), u('mcd', 'millicandela', 'mcd', '0.001'), u('kcd', 'kilocandela', 'kcd', '1000'),
    u('cp', 'candlepower', 'cp', '0.981', { aliases: ['candle power'] }), u('hk', 'Hefner candle', 'HK', '0.903', { aliases: ['hefner', 'hefnerkerze'] }),
    u('lmsr', 'lumen per steradian', 'lm/sr', '1', { aliases: ['lm/sr'] }),
  ] },
  { id: 'lumflux', name: 'Luminous flux', group: GL, dim: D.luminous, base: 'lumen', defaultFrom: 'cdsr', defaultTo: 'lm', units: [
    u('lm', 'lumen', 'lm', '1', { aliases: ['lumens'] }), u('mlm', 'millilumen', 'mlm', '0.001'), u('klm', 'kilolumen', 'klm', '1000'),
    u('cdsr', 'candela-steradian', 'cd·sr', '1', { aliases: ['cd sr'] }),
  ] },
  { id: 'activity', name: 'Radioactivity', group: GL, dim: D.activity, base: 'becquerel', defaultFrom: 'ci', defaultTo: 'bq', units: [
    u('bq', 'becquerel', 'Bq', '1', { aliases: ['becquerels'] }), u('kbq', 'kilobecquerel', 'kBq', '1e3'), u('mbq', 'megabecquerel', 'MBq', '1e6'), u('gbq', 'gigabecquerel', 'GBq', '1e9'),
    u('tbq', 'terabecquerel', 'TBq', '1e12'), u('ci', 'curie', 'Ci', '3.7e10', { aliases: ['curies'] }), u('mci', 'millicurie', 'mCi', '3.7e7'), u('uci', 'microcurie', 'µCi', '3.7e4', { aliases: ['uci'] }),
    u('rd', 'rutherford', 'Rd', '1e6'), u('dpm', 'disintegration per minute', 'dpm', '1/60'), u('dps', 'disintegration per second', 'dps', '1'),
  ] },
  { id: 'absdose', name: 'Absorbed dose', group: GL, dim: D.dose, base: 'gray', defaultFrom: 'rad', defaultTo: 'gy', units: [
    u('gy', 'gray', 'Gy', '1', { aliases: ['grays'] }), u('mgy', 'milligray', 'mGy', '0.001'), u('ugy', 'microgray', 'µGy', '1e-6'),
    u('rad', 'rad', 'rad (dose)', '0.01', { aliases: ['rads'] }), u('cgy', 'centigray', 'cGy', '0.01'), u('ergg', 'erg per gram', 'erg/g', '1e-4'),
  ] },
  { id: 'eqdose', name: 'Equivalent dose', group: GL, dim: D.dose, base: 'sievert', defaultFrom: 'rem', defaultTo: 'sv', units: [
    u('sv', 'sievert', 'Sv', '1', { aliases: ['sieverts'] }), u('msv', 'millisievert', 'mSv', '0.001'), u('usv', 'microsievert', 'µSv', '1e-6', { aliases: ['usv'] }),
    u('rem', 'rem', 'rem', '0.01', { aliases: ['rems'] }), u('mrem', 'millirem', 'mrem', '1e-5'), u('urem', 'microrem', 'µrem', '1e-8'),
  ] },
  { id: 'exposure', name: 'Radiation exposure', group: GL, dim: D.exposure, base: 'coulomb per kilogram', defaultFrom: 'r', defaultTo: 'ckg', units: [
    u('ckg', 'coulomb per kilogram', 'C/kg', '1', { aliases: ['c/kg'] }), u('r', 'roentgen', 'R', '2.58e-4', { aliases: ['röntgen', 'roentgens'] }),
    u('mr', 'milliroentgen', 'mR', '2.58e-7'), u('ur', 'microroentgen', 'µR', '2.58e-10'),
  ] },
];
