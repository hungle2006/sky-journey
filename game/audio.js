// Original synthesized ambience. All layers are available offline and opt-in.
export function createFlightAudio() {
  let context, master, filters, engine, enabled = false;
  const layers = new Map();
  const levels = {engine: .7, cabin: .6, wind: .65, rain: .65, runway: .5};
  const smooth = (param, value, time, seconds = .3) => param.setTargetAtTime(value, time, seconds);
  function initialize() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('AudioContext unavailable');
    context = new Audio();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    const length = context.sampleRate * 5;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 27;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const edge = Math.min(1, i / 128, (length - 1 - i) / 128);
      data[i] = (seed / 4294967296 * 2 - 1) * edge;
    }
    filters = {};
    for (const [name, frequency, type] of [
      ['cabin', 175, 'lowpass'], ['wind', 650, 'lowpass'],
      ['rain', 2300, 'highpass'], ['runway', 110, 'lowpass']
    ]) {
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = frequency;
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(master);
      source.start(0, layers.size * .87);
      layers.set(name, gain.gain);
      filters[name] = filter;
    }
    engine = context.createOscillator();
    const gain = context.createGain();
    gain.gain.value = 0;
    engine.frequency.value = 48;
    engine.connect(gain).connect(master);
    engine.start();
    layers.set('engine', gain.gain);
  }
  async function enable() {
    if (!context) initialize();
    await context.resume();
    enabled = true;
    smooth(master.gain, .38, context.currentTime);
  }
  function disable() {
    enabled = false;
    if (context) smooth(master.gain, 0, context.currentTime, .16);
  }
  function update(flight, view, weather) {
    if (!enabled) return;
    const time = context.currentTime;
    const power = flight.active && !flight.paused ? flight.throttle : .10;
    const outside = view === 'aircraft';
    const window = view.startsWith('window');
    const rolling = flight.altitude < 20 && flight.velocity > 4;
    const targets = {
      engine: .035 + power * .08,
      cabin: outside ? .015 : view === 'cabin' ? .17 : .10,
      wind: (outside ? .18 : window ? .055 : .030) * Math.min(1, flight.velocity / 400),
      rain: weather === 'rain' && flight.altitude < 4500 ? (outside ? .075 : .025) : 0,
      runway: rolling ? Math.min(.20, flight.velocity / 950) : 0
    };
    for (const [name, value] of Object.entries(targets)) smooth(layers.get(name), value * levels[name], time);
    smooth(engine.frequency, 40 + power * 55, time);
    smooth(filters.wind.frequency, outside ? 1200 : window ? 600 : 350, time);
  }
  function dispose() {
    enabled = false;
    if (context) { void context.close(); context = undefined; }
    layers.clear();
  }
  return {enable, disable, update, dispose, get enabled() { return enabled; }};
}
