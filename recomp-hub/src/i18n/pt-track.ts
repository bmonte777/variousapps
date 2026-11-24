// Portuguese (Portugal) for Recomp › Track (GPS walks and bike rides). English is the key, as in the
// other modules; phrases the hub already has (Save, Pause, Walk…) come from there. scripts/track.test.ts
// checks every L('…') of Track has its Portuguese, that nothing here is left over or repeats another
// module's line, and that the placeholders match.

export const PT_TRACK: Record<string, string> = {
  // ---------------------------------------------------------------- the screen and its chips
  Track: 'Percursos',
  'Walks and bike rides with GPS, saved with their route': 'Caminhadas e passeios de bicicleta com GPS, guardados com o percurso',
  Record: 'Gravar',
  Activities: 'Atividades',

  // ---------------------------------------------------------------- names
  'Morning ride': 'Passeio de bicicleta da manhã',
  'Afternoon ride': 'Passeio de bicicleta da tarde',
  'Evening ride': 'Passeio de bicicleta ao fim do dia',
  'Night ride': 'Passeio de bicicleta noturno',
  'Morning walk': 'Caminhada da manhã',
  'Afternoon walk': 'Caminhada da tarde',
  'Evening walk': 'Caminhada ao fim do dia',
  'Night walk': 'Caminhada noturna',
  'Bike ride': 'Passeio de bicicleta',

  // ---------------------------------------------------------------- the notification
  'Waiting for GPS…': 'À espera do GPS…',
  'Turn on location (GPS)': 'Ligue a localização (GPS)',
  'Walk and ride tracking': 'Gravação de caminhadas e passeios',

  // ---------------------------------------------------------------- messages
  'Recomp Hub needs your location to record the route.': 'O Recomp Hub precisa da sua localização para gravar o percurso.',
  'The recording could not start. Check the location permission and try again.': 'Não foi possível começar a gravar. Verifique a autorização de localização e tente de novo.',
  'Saved, and added to the daily log': 'Guardado e adicionado ao registo diário',
  'Could not save. Try again.': 'Não foi possível guardar. Tente de novo.',
  'Bike ride · {0} km': 'Passeio de bicicleta · {0} km',
  'This one is too short for the daily log (it needs at least a minute).': 'É demasiado curta para o registo diário (precisa de pelo menos um minuto).',
  'Added to the daily log': 'Adicionado ao registo diário',
  'Activity deleted': 'Atividade apagada',
  'GPX saved: {0}': 'GPX guardado: {0}',

  // ---------------------------------------------------------------- recording
  'The map could not load. The route is still being recorded.': 'O mapa não carregou. O percurso continua a ser gravado.',
  'No signal: map hidden, route still recorded': 'Sem rede: mapa escondido, percurso a ser gravado',
  'Satellite view': 'Vista de satélite',
  'Map view': 'Vista de mapa',
  'Centre on me': 'Centrar em mim',
  'Location is off': 'A localização está desligada',
  'Paused — nothing is recorded until you resume': 'Em pausa — nada é gravado até retomar',
  'GPS signal lost — still trying': 'Sinal de GPS perdido — a tentar de novo',
  'GPS good · ±{0} m': 'GPS bom · ±{0} m',
  'GPS fair · ±{0} m': 'GPS razoável · ±{0} m',
  'GPS weak · ±{0} m': 'GPS fraco · ±{0} m',
  'Avg speed': 'Vel. média',
  'Avg pace': 'Ritmo médio',
  Climb: 'Subida',
  'Tap again to finish': 'Toque de novo para terminar',
  Finish: 'Terminar',
  'You can lock the phone or switch apps: the recording carries on, with its notification.': 'Pode bloquear o telemóvel ou mudar de app: a gravação continua, com a sua notificação.',
  'Start recording': 'Começar a gravar',
  'Start walk': 'Começar caminhada',
  'Start ride': 'Começar passeio',
  'When you finish, the route, distance, time and climb are saved here, and the walk or ride can go straight into your daily log.':
    'Quando terminar, o percurso, a distância, o tempo e a subida ficam guardados aqui, e a caminhada ou o passeio pode ir diretamente para o registo diário.',
  'Before you go': 'Antes de sair',
  'Turn on location so the GPS can record your route.': 'Ligue a localização para o GPS poder gravar o seu percurso.',
  'Only approximate location': 'Só localização aproximada',
  'Allow precise location for Recomp Hub, or the route will be off by hundreds of metres.': 'Permita a localização exata ao Recomp Hub, senão o percurso fica desviado centenas de metros.',
  'Battery saver may stop the recording': 'A poupança de bateria pode parar a gravação',
  'On Xiaomi phones: Battery saver › No restrictions for Recomp Hub, so a long walk is recorded to the end.':
    'Nos telemóveis Xiaomi: Poupança de bateria › Sem restrições para o Recomp Hub, para que uma caminhada longa seja gravada até ao fim.',
  Battery: 'Bateria',
  'Notifications are off': 'As notificações estão desligadas',
  'The recording still works, but you will not see it in the notification shade to pause it.': 'A gravação funciona na mesma, mas não a verá na barra de notificações para a pôr em pausa.',
  'Walk or ride finished — save it': 'Caminhada ou passeio terminado — guarde-o',

  // ---------------------------------------------------------------- the summary
  Finished: 'Terminado',
  'Nice ride!': 'Belo passeio!',
  'Nice walk!': 'Bela caminhada!',
  'No route was recorded — the GPS never got a fix. You can still save the time, or discard it.': 'Não foi gravado nenhum percurso — o GPS nunca obteve posição. Pode guardar o tempo na mesma, ou descartar.',
  'Walk type in the daily log': 'Tipo de caminhada no registo diário',
  'Too short for the daily log (it needs at least a minute).': 'Demasiado curto para o registo diário (precisa de pelo menos um minuto).',
  '{0} · {1} min · {2} km on {3}': '{0} · {1} min · {2} km em {3}',
  'Workout “Other workout” · {0} min, with a note of the distance': 'Treino «Outro treino» · {0} min, com uma nota da distância',
  'Tap again to discard': 'Toque de novo para descartar',
  'Add to the daily log': 'Adicionar ao registo diário',

  // ---------------------------------------------------------------- numbers
  Distance: 'Distância',
  'Top speed': 'Vel. máxima',
  'Moving time': 'Tempo em movimento',
  Descent: 'Descida',
  Calories: 'Calorias',
  'Calories need a weight in the daily log.': 'As calorias precisam de um peso no registo diário.',
  'Paused for {0} (not counted).': 'Em pausa durante {0} (não contado).',
  Splits: 'Parciais',

  // ---------------------------------------------------------------- activities and progress
  'No walks or rides yet': 'Ainda sem caminhadas nem passeios',
  'Record one in Record: it appears here with its map, splits and climb, and your weekly progress builds up.':
    'Grave um em Gravar: aparece aqui com o mapa, os parciais e a subida, e o seu progresso semanal vai crescendo.',
  'This month': 'Este mês',
  'This year': 'Este ano',
  Walks: 'Caminhadas',
  Rides: 'Passeios',
  'Distance per week, last 12 weeks': 'Distância por semana, últimas 12 semanas',
  'km per week': 'km por semana',
  'Your bests': 'Os seus melhores',
  'Longest walk': 'Caminhada mais longa',
  'Fastest walk': 'Caminhada mais rápida',
  'Longest ride': 'Passeio mais longo',
  'Fastest ride': 'Passeio mais rápido',
  'Biggest climb': 'Maior subida',
  'All activities': 'Todas as atividades',
  'In the daily log': 'No registo diário',

  // ---------------------------------------------------------------- one activity
  'This activity is no longer here.': 'Esta atividade já não existe.',
  Rename: 'Mudar o nome',
  'No route was recorded for this one.': 'Não foi gravado nenhum percurso nesta.',
  Elevation: 'Altitude',
  'Elevation profile': 'Perfil de altitude',
  'Heights come from the phone’s GPS: good for climbs, less so for the exact altitude.': 'As alturas vêm do GPS do telemóvel: boas para as subidas, menos para a altitude exata.',
  'Export GPX (Strava, Komoot, Garmin…)': 'Exportar GPX (Strava, Komoot, Garmin…)',
  'Delete activity': 'Apagar atividade',
  'Delete this activity and its route?': 'Apagar esta atividade e o seu percurso?',
  'Also remove it from the daily log': 'Remover também do registo diário',
};
