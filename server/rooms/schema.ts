// Colyseus room state (schema v3, defineTypes so no decorators are needed).
import { ArraySchema, MapSchema, Schema, defineTypes } from '@colyseus/schema';
import { DEFAULT_SETTINGS } from '../../shared/lobby';

export class PlayerState extends Schema {
  id = ''; name = ''; carId = ''; paint = '#d81e2a'; finish = 'gloss'; driver = '';
  ready = false; bot = false; connected = true; ping = 0; slot = 0; joinOrder = 0;
  pos = 0; lap = 0; cp = 0; finished = false; finishTime = 0; bestLap = 0; lastLap = 0;
  dnf = false; score = 0; emote = ''; emoteAt = 0; level = 1; spectator = false; stats = '';
}
defineTypes(PlayerState, {
  id: 'string', name: 'string', carId: 'string', paint: 'string', finish: 'string', driver: 'string',
  ready: 'boolean', bot: 'boolean', connected: 'boolean', ping: 'number', slot: 'number', joinOrder: 'number',
  pos: 'number', lap: 'number', cp: 'number', finished: 'boolean', finishTime: 'number', bestLap: 'number', lastLap: 'number',
  dnf: 'boolean', score: 'number', emote: 'string', emoteAt: 'number', level: 'number', spectator: 'boolean', stats: 'string',
});

export class SettingsState extends Schema {
  mode = DEFAULT_SETTINGS.mode as string; track = DEFAULT_SETTINGS.track; laps = DEFAULT_SETTINGS.laps; bots = DEFAULT_SETTINGS.bots;
  drag = DEFAULT_SETTINGS.drag as string; driftTime = DEFAULT_SETTINGS.driftTime; collisions = DEFAULT_SETTINGS.collisions;
}
defineTypes(SettingsState, {
  mode: 'string', track: 'string', laps: 'number', bots: 'number', drag: 'string', driftTime: 'number', collisions: 'boolean',
});

export class ChatState extends Schema {
  from = ''; name = ''; text = ''; t = 0; system = false;
}
defineTypes(ChatState, { from: 'string', name: 'string', text: 'string', t: 'number', system: 'boolean' });

export class RoomState extends Schema {
  code = ''; phase = 'lobby'; hostId = ''; raceSeq = 0;
  countdownEnd = 0; raceStart = 0; raceDeadline = 0;
  settings = new SettingsState();
  players = new MapSchema<PlayerState>();
  chat = new ArraySchema<ChatState>();
}
defineTypes(RoomState, {
  code: 'string', phase: 'string', hostId: 'string', raceSeq: 'number',
  countdownEnd: 'number', raceStart: 'number', raceDeadline: 'number',
  settings: SettingsState, players: { map: PlayerState }, chat: [ChatState],
});
