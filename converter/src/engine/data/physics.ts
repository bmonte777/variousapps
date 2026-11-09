import { D, type CategoryDef } from '../types';
import { u } from './helpers';

const G = '9.80665';
const LB = '0.45359237';
const FT = '0.3048';
const IN = '0.0254';
const BTU = '1055.05585262';

export const physics: CategoryDef[] = [
  {
    id: 'pressure', name: 'Pressure', group: 'Physics and engineering', dim: D.pressure, base: 'pascal',
    defaultFrom: 'psi', defaultTo: 'bar',
    units: [
      u('pa', 'pascal', 'Pa', '1', { aliases: ['pascals'] }),
      u('kpa', 'kilopascal', 'kPa', '1000', { aliases: ['kilopascals'] }),
      u('mpa', 'megapascal', 'MPa', '1e6', { aliases: ['megapascals'] }),
      u('gpa', 'gigapascal', 'GPa', '1e9', { aliases: ['gigapascals'] }),
      u('hpa', 'hectopascal', 'hPa', '100', { aliases: ['hectopascals'] }),
      u('mbar', 'millibar', 'mbar', '100', { aliases: ['millibars', 'mb'] }),
      u('bar', 'bar', 'bar', '1e5', { aliases: ['bars'] }),
      u('atm', 'standard atmosphere', 'atm', '101325', { aliases: ['atmosphere', 'atmospheres'] }),
      u('at', 'technical atmosphere', 'at', `98066.5`, { aliases: ['technical atmospheres', 'kgf/cm2'] }),
      u('torr', 'torr', 'Torr', '101325/760', { aliases: ['torrs'] }),
      u('mmhg', 'millimetre of mercury', 'mmHg', '133.322387415', { aliases: ['mm hg', 'millimeter of mercury'] }),
      u('inhg', 'inch of mercury', 'inHg', '25.4*133.322387415', { aliases: ['in hg', 'inches of mercury'] }),
      u('psi', 'pound per square inch', 'psi', `${LB}*${G}/(${IN}*${IN})`, { aliases: ['lbf/in2', 'pounds per square inch'] }),
      u('ksi', 'kilopound per square inch', 'ksi', `1000*${LB}*${G}/(${IN}*${IN})`, { aliases: ['kpsi'] }),
      u('inh2o', 'inch of water', 'inH₂O', '249.08891', { aliases: ['inh2o', 'in h2o', 'inches of water'] }),
      u('mh2o', 'metre of water', 'mH₂O', '9806.65', { aliases: ['mh2o', 'm h2o', 'metres of water'] }),
    ],
  },
  {
    id: 'energy', name: 'Energy', group: 'Physics and engineering', dim: D.energy, base: 'joule',
    defaultFrom: 'kcal', defaultTo: 'kj',
    units: [
      u('j', 'joule', 'J', '1', { aliases: ['joules'] }),
      u('kj', 'kilojoule', 'kJ', '1000', { aliases: ['kilojoules'] }),
      u('mj', 'megajoule', 'MJ', '1e6', { aliases: ['megajoules'] }),
      u('gj', 'gigajoule', 'GJ', '1e9', { aliases: ['gigajoules'] }),
      u('cal', 'calorie (thermochemical)', 'cal', '4.184', { variant: 'th', aliases: ['calories', 'cal th'] }),
      u('calit', 'calorie (International Table)', 'cal (IT)', '4.1868', { variant: 'IT', aliases: ['cal it'] }),
      u('kcal', 'kilocalorie (food Calorie)', 'kcal', '4184', { aliases: ['Cal', 'kilocalories', 'calorie (food)', 'food calorie', 'calories (food)'] }),
      u('wh', 'watt-hour', 'Wh', '3600', { aliases: ['watt hour', 'watt hours'] }),
      u('kwh', 'kilowatt-hour', 'kWh', '3.6e6', { aliases: ['kilowatt hour', 'kilowatt hours'] }),
      u('ev', 'electronvolt', 'eV', '1.602176634e-19', { aliases: ['electron volt', 'electronvolts'] }),
      u('btu', 'British thermal unit (IT)', 'BTU', BTU, { variant: 'IT', aliases: ['btus', 'btu it'] }),
      u('therm', 'therm (US)', 'therm', '105480400', { variant: 'US', aliases: ['therms'] }),
      u('ftlbf', 'foot-pound force', 'ft·lbf', `${LB}*${G}*${FT}`, { aliases: ['ft lbf', 'foot pound', 'foot-pound', 'ft-lb'] }),
      u('erg', 'erg', 'erg', '1e-7', { aliases: ['ergs'] }),
      u('tnt', 'ton of TNT', 't TNT', '4.184e9', { aliases: ['tons of tnt', 'ton tnt'] }),
      u('latm', 'litre-atmosphere', 'L·atm', '101.325', { aliases: ['litre atmosphere', 'l atm'] }),
    ],
  },
  {
    id: 'power', name: 'Power', group: 'Physics and engineering', dim: D.power, base: 'watt',
    defaultFrom: 'hp', defaultTo: 'kw',
    units: [
      u('w', 'watt', 'W', '1', { aliases: ['watts'] }),
      u('mw', 'milliwatt', 'mW', '0.001', { aliases: ['milliwatts'] }),
      u('kw', 'kilowatt', 'kW', '1000', { aliases: ['kilowatts'] }),
      u('megaw', 'megawatt', 'MW', '1e6', { aliases: ['megawatts'] }),
      u('gw', 'gigawatt', 'GW', '1e9', { aliases: ['gigawatts'] }),
      u('hp', 'horsepower (mechanical)', 'hp', `550*${LB}*${G}*${FT}`, { variant: 'mech', aliases: ['horsepower', 'hp mech', 'bhp'] }),
      u('ps', 'horsepower (metric)', 'PS', `75*${G}`, { variant: 'metric', aliases: ['cv', 'ch', 'hp metric', 'metric horsepower'] }),
      u('hpe', 'horsepower (electric)', 'hp (elec)', '746', { variant: 'elec', aliases: ['hp elec', 'electric horsepower'] }),
      u('btuh', 'BTU per hour', 'BTU/h', `${BTU}/3600`, { aliases: ['btu/hr', 'btuh'] }),
      u('tr', 'ton of refrigeration', 'TR', `12000*${BTU}/3600`, { aliases: ['refrigeration ton', 'tons of refrigeration'] }),
      u('ftlbfs', 'foot-pound force per second', 'ft·lbf/s', `${LB}*${G}*${FT}`, { aliases: ['ft lbf/s'] }),
      u('cals', 'calorie per second', 'cal/s', '4.184', { aliases: ['calories per second'] }),
    ],
  },
  {
    id: 'data', name: 'Data storage', group: 'Digital', dim: D.data, base: 'bit',
    defaultFrom: 'gb', defaultTo: 'gib',
    units: [
      u('bit', 'bit', 'bit', '1', { aliases: ['bits', 'b'] }),
      u('nib', 'nibble', 'nibble', '4', { aliases: ['nibbles'] }),
      u('b', 'byte', 'B', '8', { aliases: ['bytes'] }),
      u('kb', 'kilobyte', 'kB', '8e3', { variant: 'SI', aliases: ['kilobytes', 'KB'] }),
      u('mb', 'megabyte', 'MB', '8e6', { variant: 'SI', aliases: ['megabytes'] }),
      u('gb', 'gigabyte', 'GB', '8e9', { variant: 'SI', aliases: ['gigabytes'] }),
      u('tb', 'terabyte', 'TB', '8e12', { variant: 'SI', aliases: ['terabytes'] }),
      u('pb', 'petabyte', 'PB', '8e15', { variant: 'SI', aliases: ['petabytes'] }),
      u('kib', 'kibibyte', 'KiB', '8*1024', { variant: 'IEC', aliases: ['kibibytes'] }),
      u('mib', 'mebibyte', 'MiB', '8*1024*1024', { variant: 'IEC', aliases: ['mebibytes'] }),
      u('gib', 'gibibyte', 'GiB', '8*1024*1024*1024', { variant: 'IEC', aliases: ['gibibytes'] }),
      u('tib', 'tebibyte', 'TiB', '8*1024*1024*1024*1024', { variant: 'IEC', aliases: ['tebibytes'] }),
      u('pib', 'pebibyte', 'PiB', '8*1024*1024*1024*1024*1024', { variant: 'IEC', aliases: ['pebibytes'] }),
      u('kbit', 'kilobit', 'kbit', '1000', { aliases: ['kilobits', 'kb (bits)'] }),
      u('mbit', 'megabit', 'Mbit', '1e6', { aliases: ['megabits'] }),
      u('gbit', 'gigabit', 'Gbit', '1e9', { aliases: ['gigabits'] }),
    ],
  },
];
