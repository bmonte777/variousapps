import { D, type CategoryDef } from '../types';
import { u } from './helpers';

const C = '299792458';
const GE = 'Electricity and magnetism';

export const electrical: CategoryDef[] = [
  { id: 'current', name: 'Current', group: GE, dim: D.current, base: 'ampere', defaultFrom: 'ma', defaultTo: 'a', units: [
    u('a', 'ampere', 'A', '1', { aliases: ['amp', 'amps', 'amperes'] }),
    u('ka', 'kiloampere', 'kA', '1000'), u('ma', 'milliampere', 'mA', '0.001', { aliases: ['milliamp', 'milliamps'] }),
    u('ua', 'microampere', 'µA', '1e-6', { aliases: ['ua', 'microamp'] }), u('na', 'nanoampere', 'nA', '1e-9'),
    u('aba', 'abampere (biot)', 'abA', '10', { aliases: ['biot'] }),
    u('stata', 'statampere', 'statA', `0.1/${C}`),
  ] },
  { id: 'voltage', name: 'Voltage', group: GE, dim: D.voltage, base: 'volt', defaultFrom: 'mv', defaultTo: 'v', units: [
    u('v', 'volt', 'V', '1', { aliases: ['volts'] }), u('kv', 'kilovolt', 'kV', '1000'), u('megav', 'megavolt', 'MV', '1e6'),
    u('mv', 'millivolt', 'mV', '0.001'), u('uv', 'microvolt', 'µV', '1e-6', { aliases: ['uv'] }), u('nv', 'nanovolt', 'nV', '1e-9'),
    u('abv', 'abvolt', 'abV', '1e-8'), u('statv', 'statvolt', 'statV', '299.792458'),
  ] },
  { id: 'resistance', name: 'Resistance', group: GE, dim: D.resistance, base: 'ohm', defaultFrom: 'kohm', defaultTo: 'ohm', units: [
    u('ohm', 'ohm', 'Ω', '1', { aliases: ['ohms', 'ohm'] }), u('mohm', 'milliohm', 'mΩ', '0.001'),
    u('kohm', 'kiloohm', 'kΩ', '1000', { aliases: ['kilohm', 'kilohms', 'kohm'] }), u('megohm', 'megaohm', 'MΩ', '1e6', { aliases: ['megohm', 'megohms'] }),
    u('gohm', 'gigaohm', 'GΩ', '1e9'), u('uohm', 'microohm', 'µΩ', '1e-6'),
    u('abohm', 'abohm', 'abΩ', '1e-9'), u('statohm', 'statohm', 'statΩ', `${C}*${C}/100000`),
  ] },
  { id: 'conductance', name: 'Conductance', group: GE, dim: D.conductance, base: 'siemens', defaultFrom: 'mho', defaultTo: 's', units: [
    u('s', 'siemens', 'S', '1', { aliases: ['siemen'] }), u('ms', 'millisiemens', 'mS', '0.001'), u('us', 'microsiemens', 'µS', '1e-6', { aliases: ['us'] }),
    u('mho', 'mho', '℧', '1', { aliases: ['mhos'] }), u('abmho', 'abmho', 'abmho', '1e9'),
  ] },
  { id: 'capacitance', name: 'Capacitance', group: GE, dim: D.capacitance, base: 'farad', defaultFrom: 'uf', defaultTo: 'nf', units: [
    u('f', 'farad', 'F', '1', { aliases: ['farads'] }), u('mf', 'millifarad', 'mF', '0.001'), u('uf', 'microfarad', 'µF', '1e-6', { aliases: ['uf', 'mfd'] }),
    u('nf', 'nanofarad', 'nF', '1e-9'), u('pf', 'picofarad', 'pF', '1e-12'), u('abf', 'abfarad', 'abF', '1e9'),
    u('statf', 'statfarad', 'statF', `100000/(${C}*${C})`),
  ] },
  { id: 'inductance', name: 'Inductance', group: GE, dim: D.inductance, base: 'henry', defaultFrom: 'mh', defaultTo: 'uh', units: [
    u('h', 'henry', 'H', '1', { aliases: ['henries', 'henrys'] }), u('mh', 'millihenry', 'mH', '0.001'), u('uh', 'microhenry', 'µH', '1e-6', { aliases: ['uh'] }),
    u('nh', 'nanohenry', 'nH', '1e-9'), u('abh', 'abhenry', 'abH', '1e-9'), u('stath', 'stathenry', 'statH', `${C}*${C}/100000`),
  ] },
  { id: 'charge', name: 'Electric charge', group: GE, dim: D.charge, base: 'coulomb', defaultFrom: 'mah', defaultTo: 'c', units: [
    u('c', 'coulomb', 'C', '1', { aliases: ['coulombs'] }), u('mc', 'millicoulomb', 'mC', '0.001'), u('uc', 'microcoulomb', 'µC', '1e-6', { aliases: ['uc'] }),
    u('nc', 'nanocoulomb', 'nC', '1e-9'), u('ah', 'ampere-hour', 'Ah', '3600', { aliases: ['amp hour', 'amp-hour'] }),
    u('mah', 'milliampere-hour', 'mAh', '3.6', { aliases: ['milliamp hour'] }), u('faraday', 'faraday', 'F (faraday)', '96485.33212', { aliases: ['faradays'] }),
    u('e', 'elementary charge', 'e', '1.602176634e-19'), u('abc', 'abcoulomb', 'abC', '10'), u('statc', 'statcoulomb (franklin)', 'statC', `0.1/${C}`, { aliases: ['franklin'] }),
  ] },
  { id: 'efield', name: 'Electric field strength', group: GE, dim: D.efield, base: 'volt per metre', defaultFrom: 'kvcm', defaultTo: 'vm', units: [
    u('vm', 'volt per metre', 'V/m', '1', { aliases: ['v/m'] }), u('kvm', 'kilovolt per metre', 'kV/m', '1000', { aliases: ['kv/m'] }),
    u('mvm', 'millivolt per metre', 'mV/m', '0.001'), u('vcm', 'volt per centimetre', 'V/cm', '100', { aliases: ['v/cm'] }),
    u('kvcm', 'kilovolt per centimetre', 'kV/cm', '1e5', { aliases: ['kv/cm'] }), u('vmm', 'volt per millimetre', 'V/mm', '1000', { aliases: ['v/mm'] }),
    u('vin', 'volt per inch', 'V/in', '1/0.0254', { aliases: ['v/in'] }),
  ] },
  { id: 'magflux', name: 'Magnetic flux', group: GE, dim: D.magflux, base: 'weber', defaultFrom: 'mx', defaultTo: 'wb', units: [
    u('wb', 'weber', 'Wb', '1', { aliases: ['webers', 'volt-second', 'V·s'] }), u('mwb', 'milliweber', 'mWb', '0.001'), u('uwb', 'microweber', 'µWb', '1e-6'),
    u('mx', 'maxwell', 'Mx', '1e-8', { aliases: ['maxwells'] }), u('kmx', 'kilomaxwell', 'kMx', '1e-5'),
  ] },
  { id: 'fluxdensity', name: 'Magnetic flux density', group: GE, dim: D.fluxdensity, base: 'tesla', defaultFrom: 'g', defaultTo: 'mt', units: [
    u('t', 'tesla', 'T', '1', { aliases: ['teslas'] }), u('mt', 'millitesla', 'mT', '0.001'), u('ut', 'microtesla', 'µT', '1e-6', { aliases: ['ut'] }),
    u('nt', 'nanotesla', 'nT', '1e-9'), u('g', 'gauss', 'G', '1e-4', { aliases: ['gauss'] }), u('mg', 'milligauss', 'mG', '1e-7'),
    u('kg', 'kilogauss', 'kG', '0.1'), u('gamma', 'gamma', 'γ', '1e-9'), u('wbm2', 'weber per square metre', 'Wb/m²', '1', { aliases: ['wb/m2'] }),
  ] },
  { id: 'hfield', name: 'Magnetic field strength', group: GE, dim: D.hfield, base: 'ampere per metre', defaultFrom: 'oe', defaultTo: 'am', units: [
    u('am', 'ampere per metre', 'A/m', '1', { aliases: ['a/m'] }), u('kam', 'kiloampere per metre', 'kA/m', '1000', { aliases: ['ka/m'] }),
    u('acm', 'ampere per centimetre', 'A/cm', '100', { aliases: ['a/cm'] }), u('amm', 'ampere per millimetre', 'A/mm', '1000', { aliases: ['a/mm'] }),
    u('oe', 'oersted', 'Oe', '1000/(4*pi)', { aliases: ['oersteds'] }), u('ain', 'ampere per inch', 'A/in', '1/0.0254'),
  ] },
];
