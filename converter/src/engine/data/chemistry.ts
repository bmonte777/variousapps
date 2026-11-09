import { D, type CategoryDef } from '../types';
import { u } from './helpers';

const GC = 'Chemistry';
const LB = '0.45359237';

export const chemistry: CategoryDef[] = [
  { id: 'amount', name: 'Amount of substance', group: GC, dim: D.amount, base: 'mole', defaultFrom: 'mmol', defaultTo: 'mol', units: [
    u('mol', 'mole', 'mol', '1', { aliases: ['moles'] }), u('kmol', 'kilomole', 'kmol', '1000'), u('mmol', 'millimole', 'mmol', '0.001'),
    u('umol', 'micromole', 'µmol', '1e-6', { aliases: ['umol'] }), u('nmol', 'nanomole', 'nmol', '1e-9'), u('lbmol', 'pound-mole', 'lb-mol', `${LB}*1000`),
  ] },
  { id: 'molarity', name: 'Molarity', group: GC, dim: D.molarity, base: 'mole per cubic metre', defaultFrom: 'mmoll', defaultTo: 'moll', units: [
    u('molm3', 'mole per cubic metre', 'mol/m³', '1', { aliases: ['mol/m3'] }), u('moll', 'mole per litre', 'mol/L', '1000', { aliases: ['M', 'molar', 'mol/l', 'mol/dm³'] }),
    u('mmoll', 'millimole per litre', 'mmol/L', '1', { aliases: ['mM', 'mmol/l'] }), u('umoll', 'micromole per litre', 'µmol/L', '0.001', { aliases: ['µM', 'uM', 'umol/l'] }),
    u('nmoll', 'nanomole per litre', 'nmol/L', '1e-6', { aliases: ['nM'] }), u('molcm3', 'mole per cubic centimetre', 'mol/cm³', '1e6', { aliases: ['mol/cm3'] }),
    u('kmolm3', 'kilomole per cubic metre', 'kmol/m³', '1000', { aliases: ['kmol/m3'] }),
  ] },
  { id: 'massconc', name: 'Mass concentration', group: GC, dim: D.massconc, base: 'kilogram per cubic metre', defaultFrom: 'mgdl', defaultTo: 'gl', units: [
    u('kgm3', 'kilogram per cubic metre', 'kg/m³', '1', { aliases: ['kg/m3'] }), u('gl', 'gram per litre', 'g/L', '1', { aliases: ['g/l'] }),
    u('mgl', 'milligram per litre', 'mg/L', '0.001', { aliases: ['mg/l'] }), u('ugl', 'microgram per litre', 'µg/L', '1e-6', { aliases: ['ug/l'] }),
    u('ngl', 'nanogram per litre', 'ng/L', '1e-9'), u('mgdl', 'milligram per decilitre', 'mg/dL', '0.01', { aliases: ['mg/dl'] }),
    u('gdl', 'gram per decilitre', 'g/dL', '10', { aliases: ['g/dl', 'g/100ml', 'g/100 mL'] }), u('gml', 'gram per millilitre', 'g/mL', '1000', { aliases: ['g/ml'] }),
    u('mgml', 'milligram per millilitre', 'mg/mL', '1', { aliases: ['mg/ml'] }), u('lbgal', 'pound per US gallon', 'lb/gal (US)', `${LB}/0.003785411784`, { variant: 'US' }),
    u('grgal', 'grain per US gallon', 'gr/gal (US)', '0.00006479891/0.003785411784', { variant: 'US', aliases: ['gpg'] }),
  ] },
  { id: 'massfrac', name: 'Mass fraction', group: GC, dim: D.none, base: 'fraction (1)', defaultFrom: 'ppm', defaultTo: 'pct', units: [
    u('frac', 'fraction', '1', '1', { aliases: ['ratio'] }), u('pct', 'percent', '%', '0.01', { aliases: ['percent', 'per cent'] }),
    u('permille', 'per mille', '‰', '0.001', { aliases: ['permille', 'per mil'] }), u('bp', 'basis point', 'bp', '1e-4', { aliases: ['bps', 'basis points'] }),
    u('ppm', 'part per million', 'ppm', '1e-6', { aliases: ['mg/kg', 'µg/g', 'ug/g'] }), u('ppb', 'part per billion', 'ppb', '1e-9'), u('ppt', 'part per trillion', 'ppt', '1e-12'),
    u('gkg', 'gram per kilogram', 'g/kg', '0.001'),
  ] },
];
