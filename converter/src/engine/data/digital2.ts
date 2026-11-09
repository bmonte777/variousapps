import { D, type CategoryDef } from '../types';
import { u } from './helpers';

export const digital2: CategoryDef[] = [
  { id: 'datarate', name: 'Data transfer rate', group: 'Digital', dim: D.datarate, base: 'bit per second', defaultFrom: 'mbit', defaultTo: 'mbs', units: [
    u('bit', 'bit per second', 'bit/s', '1', { aliases: ['bps'] }), u('kbit', 'kilobit per second', 'kbit/s', '1e3', { aliases: ['kbps'] }),
    u('mbit', 'megabit per second', 'Mbit/s', '1e6', { aliases: ['mbps', 'Mbps'] }), u('gbit', 'gigabit per second', 'Gbit/s', '1e9', { aliases: ['gbps', 'Gbps'] }),
    u('tbit', 'terabit per second', 'Tbit/s', '1e12', { aliases: ['tbps'] }),
    u('bs', 'byte per second', 'B/s', '8'), u('kbs', 'kilobyte per second', 'kB/s', '8e3'), u('mbs', 'megabyte per second', 'MB/s', '8e6', { aliases: ['MBps'] }),
    u('gbs', 'gigabyte per second', 'GB/s', '8e9'), u('kibs', 'kibibyte per second', 'KiB/s', '8*1024'), u('mibs', 'mebibyte per second', 'MiB/s', '8*1024*1024'),
    u('gibs', 'gibibyte per second', 'GiB/s', '8*1024*1024*1024'), u('mibit', 'mebibit per second', 'Mibit/s', '1024*1024'), u('gibit', 'gibibit per second', 'Gibit/s', '1024*1024*1024'),
  ] },
];
