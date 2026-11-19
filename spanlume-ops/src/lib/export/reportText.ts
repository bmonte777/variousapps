// Fixed report wording in the three report languages (voice guide: PT-PT courteous third person, ES usted, EN direct).
import type { Lang } from '../models';

export type ReportKey =
  | 'report'
  | 'client'
  | 'site'
  | 'date'
  | 'ref'
  | 'service'
  | 'file'
  | 'version'
  | 'summary'
  | 'findingsCount'
  | 'keyFacts'
  | 'capacity'
  | 'standard'
  | 'conformity'
  | 'conformFull'
  | 'conformCondition'
  | 'scopeMethod'
  | 'scope'
  | 'method'
  | 'conditions'
  | 'time'
  | 'irradiance'
  | 'wind'
  | 'cloud'
  | 'ambient'
  | 'humidity'
  | 'emissivity'
  | 'reflected'
  | 'insideT'
  | 'load'
  | 'equipment'
  | 'calibration'
  | 'pilot'
  | 'thermographer'
  | 'findings'
  | 'id'
  | 'severity'
  | 'class'
  | 'location'
  | 'measured'
  | 'action'
  | 'actBy'
  | 'map'
  | 'mapNote'
  | 'findingSheet'
  | 'thermal'
  | 'visual'
  | 'tMax'
  | 'tRef'
  | 'dT'
  | 'loss'
  | 'coords'
  | 'appendix'
  | 'deliverables'
  | 'rawIndex'
  | 'flights'
  | 'large'
  | 'page'
  | 'of'
  | 'noFindings'
  | 'scaleNote'
  | 'severityScale'
  | 'prepared'
  | 'none'
  | 'battery'
  | 'crs';

export const RT: Record<Lang, Record<ReportKey, string>> = {
  en: {
    report: 'Inspection report', client: 'Client', site: 'Site', date: 'Survey date', ref: 'Booking', service: 'Service', file: 'File', version: 'Version',
    summary: 'Executive summary', findingsCount: 'Findings by severity', keyFacts: 'Key facts', capacity: 'Size', standard: 'Standard followed', conformity: 'Conformity',
    conformFull: 'Survey and report carried out in accordance with', conformCondition: 'Condition survey. This report does not claim conformity with', scopeMethod: 'Scope, method and conditions', scope: 'Scope', method: 'Method',
    conditions: 'Conditions log', time: 'Time', irradiance: 'Irradiance W/m²', wind: 'Wind m/s', cloud: 'Cloud /8', ambient: 'Air °C', humidity: 'RH %', emissivity: 'ε', reflected: 'Refl. °C', insideT: 'Inside °C', load: 'Load %',
    equipment: 'Equipment', calibration: 'Calibration', pilot: 'Remote pilot', thermographer: 'Thermographer', findings: 'Findings', id: 'ID', severity: 'Severity', class: 'Type', location: 'Location', measured: 'Measured', action: 'Recommended action', actBy: 'Act by',
    map: 'Overview map', mapNote: 'Finding positions in', findingSheet: 'Finding', thermal: 'Thermal', visual: 'Visual', tMax: 'Maximum', tRef: 'Reference', dT: 'ΔT', loss: 'Estimated loss', coords: 'Position',
    appendix: 'Appendix', deliverables: 'Delivered files', rawIndex: 'Raw data index', flights: 'Flights', large: 'Large files (download link)', page: 'Page', of: 'of', noFindings: 'No anomalies found within the scope of this survey.',
    scaleNote: 'Grid', severityScale: 'Severity scale', prepared: 'Prepared by', none: '—', battery: 'Battery', crs: 'Coordinate system',
  },
  pt: {
    report: 'Relatório de inspeção', client: 'Cliente', site: 'Local', date: 'Data do levantamento', ref: 'Reserva', service: 'Serviço', file: 'Ficheiro', version: 'Versão',
    summary: 'Resumo executivo', findingsCount: 'Anomalias por gravidade', keyFacts: 'Dados principais', capacity: 'Dimensão', standard: 'Norma seguida', conformity: 'Conformidade',
    conformFull: 'Levantamento e relatório realizados de acordo com', conformCondition: 'Levantamento de condição. Este relatório não declara conformidade com', scopeMethod: 'Âmbito, método e condições', scope: 'Âmbito', method: 'Método',
    conditions: 'Registo de condições', time: 'Hora', irradiance: 'Irradiância W/m²', wind: 'Vento m/s', cloud: 'Nebul. /8', ambient: 'Ar °C', humidity: 'HR %', emissivity: 'ε', reflected: 'Refl. °C', insideT: 'Interior °C', load: 'Carga %',
    equipment: 'Equipamento', calibration: 'Calibração', pilot: 'Piloto remoto', thermographer: 'Termografista', findings: 'Anomalias', id: 'ID', severity: 'Gravidade', class: 'Tipo', location: 'Localização', measured: 'Medição', action: 'Ação recomendada', actBy: 'Prazo',
    map: 'Mapa geral', mapNote: 'Posição das anomalias em', findingSheet: 'Anomalia', thermal: 'Térmica', visual: 'Visível', tMax: 'Máxima', tRef: 'Referência', dT: 'ΔT', loss: 'Perda estimada', coords: 'Posição',
    appendix: 'Anexo', deliverables: 'Ficheiros entregues', rawIndex: 'Índice de dados brutos', flights: 'Voos', large: 'Ficheiros grandes (ligação de descarga)', page: 'Página', of: 'de', noFindings: 'Não foram detetadas anomalias no âmbito deste levantamento.',
    scaleNote: 'Quadrícula', severityScale: 'Escala de gravidade', prepared: 'Preparado por', none: '—', battery: 'Bateria', crs: 'Sistema de coordenadas',
  },
  es: {
    report: 'Informe de inspección', client: 'Cliente', site: 'Emplazamiento', date: 'Fecha de inspección', ref: 'Reserva', service: 'Servicio', file: 'Archivo', version: 'Versión',
    summary: 'Resumen ejecutivo', findingsCount: 'Hallazgos por gravedad', keyFacts: 'Datos principales', capacity: 'Tamaño', standard: 'Norma aplicada', conformity: 'Conformidad',
    conformFull: 'Inspección e informe realizados conforme a', conformCondition: 'Inspección de estado. Este informe no declara conformidad con', scopeMethod: 'Alcance, método y condiciones', scope: 'Alcance', method: 'Método',
    conditions: 'Registro de condiciones', time: 'Hora', irradiance: 'Irradiancia W/m²', wind: 'Viento m/s', cloud: 'Nubes /8', ambient: 'Aire °C', humidity: 'HR %', emissivity: 'ε', reflected: 'Refl. °C', insideT: 'Interior °C', load: 'Carga %',
    equipment: 'Equipo', calibration: 'Calibración', pilot: 'Piloto a distancia', thermographer: 'Termógrafo', findings: 'Hallazgos', id: 'ID', severity: 'Gravedad', class: 'Tipo', location: 'Ubicación', measured: 'Medición', action: 'Acción recomendada', actBy: 'Plazo',
    map: 'Plano general', mapNote: 'Posición de los hallazgos en', findingSheet: 'Hallazgo', thermal: 'Térmica', visual: 'Visible', tMax: 'Máxima', tRef: 'Referencia', dT: 'ΔT', loss: 'Pérdida estimada', coords: 'Posición',
    appendix: 'Anexo', deliverables: 'Archivos entregados', rawIndex: 'Índice de datos brutos', flights: 'Vuelos', large: 'Archivos grandes (enlace de descarga)', page: 'Página', of: 'de', noFindings: 'No se detectaron anomalías en el alcance de esta inspección.',
    scaleNote: 'Cuadrícula', severityScale: 'Escala de gravedad', prepared: 'Preparado por', none: '—', battery: 'Batería', crs: 'Sistema de coordenadas',
  },
};
