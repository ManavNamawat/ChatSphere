(function(){
  const thread = document.getElementById('thread');
  const form = document.getElementById('chat-form');
  const input = document.getElementById('input');
  const sendBtn = document.getElementById('send-btn');
  const suggestions = document.getElementById('suggestions');
  const micBtn = document.getElementById('mic-btn');
  const speakToggle = document.getElementById('speak-toggle');
  const clearBtn = document.getElementById('clear-btn');

  const HISTORY_KEY = 'chatsphere.history.v1';
  const TTS_KEY = 'chatsphere.tts.v1';

  const history = [];
  let ttsEnabled = localStorage.getItem(TTS_KEY) === '1';
  let singTriggeredThisTurn = false;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function scrollToBottom(){
    thread.scrollTop = thread.scrollHeight;
  }

  function pick(arr){ return arr[Math.floor(Math.random() * arr.length)]; }

  function showToast(text){
    let toast = document.getElementById('toast');
    if(!toast){
      toast = document.createElement('div');
      toast.id = 'toast';
      toast.className = 'toast';
      document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  // =========================================================
  // 0a. LIGHTWEIGHT MARKDOWN — bold/italic + safe HTML escaping
  // =========================================================
  function escapeHtml(s){
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderMarkdownLite(raw){
    let s = escapeHtml(raw);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*(?!\*)(.+?)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/\n/g, '<br>');
    return s;
  }

  function formatTime(date){
    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  // =========================================================
  // 0b. MESSAGE RENDERING — bubbles, timestamps, copy, TTS
  // =========================================================
  function addMessage(text, sender, opts){
    opts = opts || {};
    const ts = opts.ts || Date.now();

    const row = document.createElement('div');
    row.className = 'row ' + sender;

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = sender === 'bot' ? '◎' : 'Y';

    const col = document.createElement('div');
    col.className = 'msg-col';

    const bubble = document.createElement('div');
    bubble.className = 'bubble';

    const meta = document.createElement('div');
    meta.className = 'msg-meta';

    const timeSpan = document.createElement('span');
    timeSpan.className = 'ts';
    timeSpan.textContent = formatTime(new Date(ts));
    meta.appendChild(timeSpan);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'meta-btn';
    copyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"></rect><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"></path></svg><span>Copy</span>';
    copyBtn.addEventListener('click', () => copyText(text, copyBtn));
    meta.appendChild(copyBtn);

    if(sender === 'bot'){
      const speakBtn = document.createElement('button');
      speakBtn.type = 'button';
      speakBtn.className = 'meta-btn';
      speakBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 9 8 9 12 5 12 19 8 15 3 15 3 9"></polygon><path d="M15.5 8.5a5 5 0 0 1 0 7"></path></svg><span>Listen</span>';
      speakBtn.addEventListener('click', () => speakText(text));
      meta.appendChild(speakBtn);
    }

    col.appendChild(bubble);
    col.appendChild(meta);
    row.appendChild(avatar);
    row.appendChild(col);
    thread.appendChild(row);

    if(sender === 'bot' && opts.animate && !reduceMotion && text.length <= 500){
      typeIntoBubble(bubble, text);
    }else{
      bubble.innerHTML = renderMarkdownLite(text);
    }

    scrollToBottom();
    return row;
  }

  function typeIntoBubble(bubble, text){
    let i = 0;
    const step = Math.max(1, Math.round(text.length / 90));
    const interval = setInterval(() => {
      i += step;
      if(i >= text.length){
        bubble.innerHTML = renderMarkdownLite(text);
        clearInterval(interval);
        scrollToBottom();
        return;
      }
      bubble.textContent = text.slice(0, i);
      scrollToBottom();
    }, 12);
  }

  async function copyText(text, btn){
    try{
      if(navigator.clipboard && navigator.clipboard.writeText){
        await navigator.clipboard.writeText(text);
      }else{
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      const original = btn.innerHTML;
      btn.classList.add('copied');
      btn.querySelector('span').textContent = 'Copied';
      setTimeout(() => { btn.classList.remove('copied'); btn.querySelector('span').textContent = 'Copy'; }, 1400);
    }catch(e){
      showToast("Couldn't copy — your browser blocked clipboard access.");
    }
  }

  function speakText(text){
    if(!('speechSynthesis' in window)){
      showToast("Voice playback isn't supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const plain = text.replace(/\*\*/g, '').replace(/\n+/g, '. ');
    const utter = new SpeechSynthesisUtterance(plain);
    utter.rate = 1;
    window.speechSynthesis.speak(utter);
  }

  function showTyping(){
    const row = document.createElement('div');
    row.className = 'row bot';
    row.id = 'typing-row';

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = '◎';

    const bubble = document.createElement('div');
    bubble.className = 'bubble typing';
    bubble.innerHTML = '<span></span><span></span><span></span>';

    row.appendChild(avatar);
    row.appendChild(bubble);
    thread.appendChild(row);
    scrollToBottom();
  }

  function hideTyping(){
    const row = document.getElementById('typing-row');
    if(row) row.remove();
  }

  // =========================================================
  // 0c. PERSISTENCE — restore/save chat history locally
  // =========================================================
  function saveHistory(){
    try{ localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); }catch(e){ /* storage full/unavailable */ }
  }

  function loadHistory(){
    try{
      const raw = localStorage.getItem(HISTORY_KEY);
      if(!raw) return false;
      const saved = JSON.parse(raw);
      if(!Array.isArray(saved) || !saved.length) return false;
      saved.forEach(m => {
        history.push(m);
        addMessage(m.text, m.role, { ts: m.ts, animate: false });
      });
      suggestions.style.display = 'none';
      return true;
    }catch(e){
      return false;
    }
  }

  function clearConversation(){
    thread.innerHTML = '';
    history.length = 0;
    localStorage.removeItem(HISTORY_KEY);
    suggestions.style.display = '';
    window.speechSynthesis && window.speechSynthesis.cancel();
    setTimeout(() => {
      addMessage("Conversation cleared. What would you like to talk about?", 'bot', { animate: true });
      history.push({ role: 'bot', text: "Conversation cleared. What would you like to talk about?", ts: Date.now() });
      saveHistory();
    }, 150);
  }

  // =========================================================
  // 1. MATH ENGINE — arithmetic, percentages, roots, powers
  // =========================================================
  const mathTriggerTest = /(\d+\s*[\+\-\*x×÷\/\^%]\s*\d+)|(\bsqrt\b|\bsquare root\b)|(\d+(\.\d+)?\s*%\s*of\s*\d+(\.\d+)?)|(\bwhat('| i)?s\b.*\d.*[\+\-\*\/\^%])|(\bcalculate\b)|(\bsolve\b)|(\bsquared\b|\bcubed\b)/i;

  function normalizeMathExpression(raw){
    let s = raw.toLowerCase();

    // "X% of Y" -> (X/100)*Y
    const percentOf = s.match(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/);
    if(percentOf){
      return `(${percentOf[1]}/100)*${percentOf[2]}`;
    }

    s = s.replace(/what('| i)?s\b/g, '')
         .replace(/\bcalculate\b/g, '')
         .replace(/\bsolve\b/g, '')
         .replace(/\bcompute\b/g, '')
         .replace(/\bequals?\b/g, '')
         .replace(/[?=]/g, '')
         .replace(/\bplus\b/g, '+')
         .replace(/\bminus\b/g, '-')
         .replace(/\btimes\b|\bmultiplied by\b/g, '*')
         .replace(/\bdivided by\b/g, '/')
         .replace(/\bto the power of\b/g, '^')
         .replace(/\bsquare root of\b/g, 'sqrt')
         .replace(/×/g, '*')
         .replace(/÷/g, '/')
         .replace(/(\d+(?:\.\d+)?)\s*squared/g, '($1^2)')
         .replace(/(\d+(?:\.\d+)?)\s*cubed/g, '($1^3)');

    return s.trim();
  }

  function getMathReply(message){
    if(!mathTriggerTest.test(message)) return null;
    const expr = normalizeMathExpression(message);
    if(!expr || typeof math === 'undefined') return null;
    try{
      const result = math.evaluate(expr);
      if(typeof result === 'number' && !isNaN(result)){
        const rounded = Math.round(result * 1e6) / 1e6;
        return `${expr} = ${rounded}`;
      }
      return null;
    }catch(e){
      return null; // let it fall through to other handlers
    }
  }

  // =========================================================
  // 1b. UNIT & CURRENCY CONVERSION
  // =========================================================
  const unitAliasMap = {
    kilometers:'km', kilometres:'km', kilometer:'km', kilometre:'km',
    miles:'mi', mile:'mi',
    meters:'m', metres:'m', meter:'m', metre:'m',
    feet:'ft', foot:'ft',
    inches:'in', inch:'in',
    yards:'yd', yard:'yd',
    centimeters:'cm', centimeter:'cm', centimetres:'cm', centimetre:'cm',
    millimeters:'mm', millimeter:'mm',
    kilograms:'kg', kilogram:'kg',
    grams:'g', gram:'g',
    ounces:'oz', ounce:'oz',
    liters:'L', litres:'L', liter:'L', litre:'L',
    milliliters:'mL', milliliter:'mL',
    gallons:'gal', gallon:'gal',
    celsius:'degC', c:'degC',
    fahrenheit:'degF', f:'degF',
    kelvin:'degK', k:'degK',
    hours:'hour', hour:'hour', hrs:'hour', hr:'hour',
    minutes:'minute', mins:'minute', min:'minute',
    seconds:'second', secs:'second', sec:'second',
    days:'day', day:'day'
  };

  const CURRENCY_ALIASES = {
    usd:'USD', dollar:'USD', dollars:'USD', '$':'USD',
    inr:'INR', rupee:'INR', rupees:'INR', rs:'INR', '₹':'INR',
    eur:'EUR', euro:'EUR', euros:'EUR', '€':'EUR',
    gbp:'GBP', pound:'GBP', pounds:'GBP', '£':'GBP',
    jpy:'JPY', yen:'JPY', '¥':'JPY',
    aud:'AUD', cad:'CAD', chf:'CHF',
    cny:'CNY', yuan:'CNY', rmb:'CNY',
    sgd:'SGD', aed:'AED', sar:'SAR', rub:'RUB', brl:'BRL', mxn:'MXN',
    zar:'ZAR', krw:'KRW', nzd:'NZD', hkd:'HKD', sek:'SEK', nok:'NOK',
    dkk:'DKK', pln:'PLN', thb:'THB', idr:'IDR', myr:'MYR', php:'PHP',
    vnd:'VND', try:'TRY', egp:'EGP', ngn:'NGN', pkr:'PKR', bdt:'BDT', lkr:'LKR'
  };

  function resolveCurrencyCode(token){
    const t = token.toLowerCase();
    if(CURRENCY_ALIASES[t]) return CURRENCY_ALIASES[t];
    if(/^[a-zA-Z]{3}$/.test(token) && Object.values(CURRENCY_ALIASES).includes(token.toUpperCase())) return token.toUpperCase();
    return null;
  }

  function resolveUnitToken(tok){
    const t = tok.toLowerCase().replace(/[°]/g, '');
    return unitAliasMap[t] || tok;
  }

  function parseConversionQuery(message){
    const m = message.trim().match(/^(?:convert\s+)?[\$₹€£]?\s*(-?\d+(?:\.\d+)?)\s*([a-zA-Z°$₹€£]+)\s+(?:to|in|into|as)\s+([a-zA-Z°$₹€£]+)\??\s*$/i);
    if(!m) return null;
    return { amount: parseFloat(m[1]), from: m[2], to: m[3] };
  }

  async function convertCurrency(amount, from, to){
    if(from === to) return `${amount} ${from} = ${amount} ${to}`;
    try{
      const res = await fetch(`https://api.frankfurter.app/latest?amount=${amount}&from=${from}&to=${to}`);
      if(!res.ok) return `I couldn't convert ${from} to ${to} right now — that currency pair might not be supported.`;
      const data = await res.json();
      const rate = data.rates && data.rates[to];
      if(rate === undefined) return `I don't have exchange rates for "${from}" to "${to}".`;
      const rounded = Math.round(rate * 100) / 100;
      return `${amount} ${from} = ${rounded} ${to} (via frankfurter.app, ECB reference rates)`;
    }catch(e){
      return `I couldn't reach the currency service just now — check your connection and try again.`;
    }
  }

  function convertUnit(amount, fromRaw, toRaw){
    if(typeof math === 'undefined') return null;
    const from = resolveUnitToken(fromRaw);
    const to = resolveUnitToken(toRaw);
    try{
      const resultUnit = math.evaluate(`${amount} ${from} to ${to}`);
      const num = resultUnit.toNumber(to);
      const rounded = Math.round(num * 1e4) / 1e4;
      return `${amount} ${fromRaw} = ${rounded} ${toRaw}`;
    }catch(e){
      return null;
    }
  }

  async function getConversionReply(message){
    const parsed = parseConversionQuery(message);
    if(!parsed) return null;
    const fromCcy = resolveCurrencyCode(parsed.from);
    const toCcy = resolveCurrencyCode(parsed.to);
    if(fromCcy && toCcy){
      return await convertCurrency(parsed.amount, fromCcy, toCcy);
    }
    return convertUnit(parsed.amount, parsed.from, parsed.to);
  }

  // =========================================================
  // 1c. TIME ZONES — local Intl-based lookup, no network needed
  // =========================================================
  const cityTimezones = {
    "new york":"America/New_York","los angeles":"America/Los_Angeles","san francisco":"America/Los_Angeles",
    "chicago":"America/Chicago","toronto":"America/Toronto","vancouver":"America/Vancouver",
    "mexico city":"America/Mexico_City","sao paulo":"America/Sao_Paulo","buenos aires":"America/Argentina/Buenos_Aires",
    "london":"Europe/London","paris":"Europe/Paris","berlin":"Europe/Berlin","madrid":"Europe/Madrid",
    "rome":"Europe/Rome","amsterdam":"Europe/Amsterdam","moscow":"Europe/Moscow","istanbul":"Europe/Istanbul",
    "dubai":"Asia/Dubai","mumbai":"Asia/Kolkata","delhi":"Asia/Kolkata","new delhi":"Asia/Kolkata",
    "jaipur":"Asia/Kolkata","bangalore":"Asia/Kolkata","bengaluru":"Asia/Kolkata","kolkata":"Asia/Kolkata","chennai":"Asia/Kolkata","hyderabad":"Asia/Kolkata",
    "tokyo":"Asia/Tokyo","beijing":"Asia/Shanghai","shanghai":"Asia/Shanghai","hong kong":"Asia/Hong_Kong",
    "singapore":"Asia/Singapore","seoul":"Asia/Seoul","bangkok":"Asia/Bangkok","jakarta":"Asia/Jakarta",
    "manila":"Asia/Manila","kuala lumpur":"Asia/Kuala_Lumpur","hanoi":"Asia/Ho_Chi_Minh",
    "karachi":"Asia/Karachi","dhaka":"Asia/Dhaka","kathmandu":"Asia/Kathmandu","colombo":"Asia/Colombo",
    "tehran":"Asia/Tehran","riyadh":"Asia/Riyadh",
    "sydney":"Australia/Sydney","melbourne":"Australia/Melbourne","auckland":"Pacific/Auckland","wellington":"Pacific/Auckland",
    "cairo":"Africa/Cairo","johannesburg":"Africa/Johannesburg","lagos":"Africa/Lagos","nairobi":"Africa/Nairobi",
    "honolulu":"Pacific/Honolulu"
  };

  function getTimeForCity(cityRaw){
    const city = cityRaw.trim().replace(/[?.!]+$/, '').toLowerCase();
    const tz = cityTimezones[city];
    if(!tz) return `I don't have a timezone on file for "${capitalizeWords(city)}" yet — try a major city like Tokyo, London, or New York.`;
    try{
      const formatted = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: true
      }).format(new Date());
      return `It's currently ${formatted} in ${capitalizeWords(city)} (${tz}).`;
    }catch(e){
      return `I couldn't work out the time for "${capitalizeWords(city)}".`;
    }
  }

  function getTimezoneReply(message){
    const m = message.match(/\btime\s+(?:is\s+it\s+)?(?:currently\s+)?(?:in|at)\s+([a-zA-Z\s]+)/i);
    if(!m) return null;
    const city = m[1].trim().replace(/[?.!]+$/, '');
    if(!city) return null;
    return getTimeForCity(city);
  }

  // =========================================================
  // 2. GENERAL KNOWLEDGE — capitals + quick facts
  // =========================================================
  const capitals = {
    "india":"New Delhi","united states":"Washington, D.C.","usa":"Washington, D.C.",
    "united kingdom":"London","uk":"London","france":"Paris","germany":"Berlin",
    "italy":"Rome","spain":"Madrid","russia":"Moscow","china":"Beijing","japan":"Tokyo",
    "south korea":"Seoul","north korea":"Pyongyang","canada":"Ottawa","australia":"Canberra",
    "brazil":"Brasília","mexico":"Mexico City","egypt":"Cairo","south africa":"Pretoria",
    "nigeria":"Abuja","kenya":"Nairobi","pakistan":"Islamabad","bangladesh":"Dhaka",
    "nepal":"Kathmandu","sri lanka":"Sri Jayawardenepura Kotte","afghanistan":"Kabul",
    "indonesia":"Jakarta","thailand":"Bangkok","vietnam":"Hanoi","philippines":"Manila",
    "malaysia":"Kuala Lumpur","singapore":"Singapore","saudi arabia":"Riyadh",
    "uae":"Abu Dhabi","united arab emirates":"Abu Dhabi","turkey":"Ankara","iran":"Tehran",
    "iraq":"Baghdad","israel":"Jerusalem","greece":"Athens","portugal":"Lisbon",
    "netherlands":"Amsterdam","belgium":"Brussels","switzerland":"Bern","austria":"Vienna",
    "sweden":"Stockholm","norway":"Oslo","denmark":"Copenhagen","finland":"Helsinki",
    "poland":"Warsaw","ukraine":"Kyiv","argentina":"Buenos Aires","chile":"Santiago",
    "colombia":"Bogotá","peru":"Lima","new zealand":"Wellington"
  };

  function capitalizeWords(s){
    return s.replace(/\b\w/g, c => c.toUpperCase());
  }

  function getCapitalForCountry(countryRaw){
    const key = countryRaw.trim().replace(/[?.!]+$/, '').toLowerCase();
    const capital = capitals[key];
    return capital
      ? `The capital of ${capitalizeWords(key)} is ${capital}.`
      : `I don't have "${capitalizeWords(key)}" in my capitals list yet.`;
  }

  function getCapitalReply(message){
    const m = message.match(/capital of\s+([a-zA-Z\s]+)/i);
    if(!m) return null;
    return getCapitalForCountry(m[1]);
  }

  const facts = [
    { test:/how many continents/i, answer:"There are 7 continents: Africa, Antarctica, Asia, Australia, Europe, North America, and South America." },
    { test:/largest planet/i, answer:"Jupiter is the largest planet in our solar system." },
    { test:/smallest planet/i, answer:"Mercury is the smallest planet in our solar system." },
    { test:/speed of light/i, answer:"The speed of light in a vacuum is about 299,792 km/s (roughly 186,282 miles per second)." },
    { test:/boiling point of water/i, answer:"Water boils at 100°C (212°F) at standard atmospheric pressure." },
    { test:/freezing point of water/i, answer:"Water freezes at 0°C (32°F) at standard atmospheric pressure." },
    { test:/how many bones.*(human|body)/i, answer:"An adult human body has 206 bones." },
    { test:/chemical symbol for gold/i, answer:"The chemical symbol for gold is Au." },
    { test:/chemical (formula|symbol) for water/i, answer:"Water's chemical formula is H2O." },
    { test:/tallest mountain/i, answer:"Mount Everest is the tallest mountain above sea level, at about 8,849 meters." },
    { test:/longest river/i, answer:"The Nile is often cited as the longest river in the world (about 6,650 km), though the Amazon is a close rival." },
    { test:/how many planets/i, answer:"There are 8 planets in our solar system." },
    { test:/value of pi|what('s| is) pi\b/i, answer:"Pi (π) is approximately 3.14159." },
    { test:/largest ocean/i, answer:"The Pacific Ocean is the largest and deepest ocean on Earth." },
    { test:/largest country/i, answer:"Russia is the largest country in the world by land area." },
    { test:/most populous country|largest population/i, answer:"India and China are currently the world's two most populous countries." }
  ];

  function getFactReply(message){
    for(const f of facts){
      if(f.test.test(message)) return f.answer;
    }
    return null;
  }

  // =========================================================
  // 3. WORD DEFINITIONS — free dictionary API
  // =========================================================
  async function getDefinitionForWord(word){
    try{
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
      if(!res.ok) return `I couldn't find a definition for "${word}".`;
      const data = await res.json();
      const meaning = data[0] && data[0].meanings && data[0].meanings[0];
      const def = meaning && meaning.definitions && meaning.definitions[0] && meaning.definitions[0].definition;
      const pos = meaning && meaning.partOfSpeech;
      return def ? `${word} (${pos}): ${def}` : `I couldn't find a definition for "${word}".`;
    }catch(e){
      return `I couldn't reach the dictionary service just now — check your connection and try again.`;
    }
  }

  function getDefinitionReply(message){
    const m = message.match(/\bdefine\s+([a-zA-Z\-]+)/i)
           || message.match(/definition of\s+([a-zA-Z\-]+)/i)
           || message.match(/meaning of\s+([a-zA-Z\-]+)/i)
           || message.match(/what does\s+([a-zA-Z\-]+)\s+mean/i);
    if(!m) return null;
    return getDefinitionForWord(m[1]);
  }

  // =========================================================
  // 3b. WIKIPEDIA SUMMARIES — broad "who/what is" catch-all
  // =========================================================
  async function fetchWikipediaSummary(topicRaw){
    const topic = topicRaw.trim().replace(/[?.!]+$/, '');
    if(!topic) return null;
    try{
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic.replace(/\s+/g, '_'))}`);
      if(!res.ok) return `I couldn't find anything on Wikipedia for "${topic}".`;
      const data = await res.json();
      if(data.type === 'disambiguation') return `"${capitalizeWords(topic)}" could mean a few different things — try being more specific (e.g. "who is ${topic} (scientist)").`;
      const extract = data.extract;
      return extract ? `${extract}\n\n(source: Wikipedia)` : `I couldn't find a summary for "${topic}".`;
    }catch(e){
      return `I couldn't reach Wikipedia just now — check your connection and try again.`;
    }
  }

  function getWikiReply(message){
    const m = message.match(/\b(?:who is|who was|what is|what are|tell me about)\s+([a-zA-Z0-9\s\-']+)/i);
    if(!m) return null;
    const topic = m[1].trim().replace(/[?.!]+$/, '');
    if(!topic || topic.length < 2) return null;
    return fetchWikipediaSummary(topic);
  }

  // =========================================================
  // 4. WEATHER — Open-Meteo (no API key needed)
  // =========================================================
  const weatherCodeMap = {
    0:"clear sky", 1:"mostly clear", 2:"partly cloudy", 3:"overcast",
    45:"fog", 48:"depositing rime fog",
    51:"light drizzle", 53:"moderate drizzle", 55:"dense drizzle",
    61:"slight rain", 63:"moderate rain", 65:"heavy rain",
    71:"slight snow", 73:"moderate snow", 75:"heavy snow",
    80:"rain showers", 81:"moderate rain showers", 82:"violent rain showers",
    95:"thunderstorm", 96:"thunderstorm with hail", 99:"severe thunderstorm with hail"
  };

  function describeWeatherCode(code){
    return weatherCodeMap[code] || "unusual conditions";
  }

  async function fetchWeatherFor(lat, lon, label){
    try{
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&temperature_unit=celsius`);
      const data = await res.json();
      const cw = data.current_weather;
      if(!cw) return `I couldn't fetch the weather for ${label} right now.`;
      const desc = describeWeatherCode(cw.weathercode);
      return `Right now in ${label}: ${cw.temperature}°C, ${desc}, wind ${cw.windspeed} km/h.`;
    }catch(e){
      return `I couldn't reach the weather service just now — check your connection and try again.`;
    }
  }

  function getBrowserLocation(){
    return new Promise((resolve) => {
      if(!navigator.geolocation){ resolve(null); return; }
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        () => resolve(null),
        { timeout: 6000 }
      );
    });
  }

  const weatherWord = '(?:weather|whether|temperature|climate|forecast)';

  function extractWeatherPlace(message){
    // "weather/whether/temperature of|in|at|for <place>"
    const m1 = message.match(new RegExp(weatherWord + '\\s*(?:of|in|at|for)\\s+([a-zA-Z\\s,]+)', 'i'));
    // "<place> weather" (place stated first, e.g. "jaipur weather")
    const m2 = !m1 && message.match(new RegExp('^\\s*([a-zA-Z\\s,]+?)\\s+' + weatherWord + '\\b', 'i'));
    const m = m1 || m2;
    if(!m) return null;

    let place = m[1].trim().replace(/[?.!]+$/, '').replace(/,+$/, '').trim();
    // filler words that aren't actually place names
    if(/^(the|current|today'?s?|now|right now|outside)$/i.test(place)) return null;
    return place || null;
  }

  async function getWeatherForPlace(place){
    const query = place.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    try{
      const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1`);
      const geoData = await geoRes.json();
      if(!geoData.results || !geoData.results.length){
        return `I couldn't find a place called "${place}". Double-check the spelling and try again (e.g. "weather in Jaipur").`;
      }
      const { latitude, longitude, name, country } = geoData.results[0];
      return await fetchWeatherFor(latitude, longitude, `${name}, ${country}`);
    }catch(e){
      return `I couldn't reach the weather service just now — check your connection and try again.`;
    }
  }

  async function getWeatherReply(message){
    if(!new RegExp('\\b' + weatherWord + '\\b', 'i').test(message)) return null;
    // "whether" is also a real word — skip if it's used as a conjunction, not the weather typo
    if(/\b(know|sure|unsure|check|wonder|decide|see|determine|figure out|clarify|ask)\s+whether\b/i.test(message)) return null;

    const place = extractWeatherPlace(message);
    if(place) return await getWeatherForPlace(place);

    // no place named — try the browser's location
    const loc = await getBrowserLocation();
    if(!loc){
      return "I couldn't access your location (this needs a secure https:// page, or location permission). Try asking 'weather in <city>' instead.";
    }
    return await fetchWeatherFor(loc.lat, loc.lon, "your location");
  }

  // =========================================================
  // 5. LIVE NEWS — Google News RSS via rss2json (no API key)
  // =========================================================
  function cleanHeadline(title){
    // Google News titles are "Headline - Source Name" — trim the trailing source
    return title.replace(/\s+-\s+[^-]+$/, '').trim();
  }

  async function getNewsForPlace(place){
    const rssUrl = place
      ? `https://news.google.com/rss/search?q=${encodeURIComponent(place)}&hl=en-US&gl=US&ceid=US:en`
      : `https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en`;

    try{
      const apiUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`;
      const res = await fetch(apiUrl);
      const data = await res.json();

      if(data.status !== 'ok' || !data.items || !data.items.length){
        return place
          ? `I couldn't find recent news for "${capitalizeWords(place)}".`
          : `I couldn't fetch the latest news right now.`;
      }

      const items = data.items.slice(0, 5);
      const label = place ? capitalizeWords(place) : "around the world";
      const lines = items.map((it, i) => `${i + 1}. ${cleanHeadline(it.title)}`);
      return `Here's the latest news ${place ? 'for' : ''} ${label}:\n${lines.join('\n')}`;
    }catch(e){
      return `I couldn't reach the news service just now — check your connection and try again.`;
    }
  }

  async function getNewsReply(message){
    if(!/\bnews\b/i.test(message)) return null;

    let place = null;
    const m1 = message.match(/news\s*(?:in|about|for|on|regarding)\s+([a-zA-Z\s]+)/i);
    const m2 = !m1 && message.match(/^\s*([a-zA-Z\s]+?)\s+news\b/i);
    const m = m1 || m2;
    if(m){
      const candidate = m[1].trim().replace(/[?.!]+$/, '');
      if(!/^(the|latest|top|today'?s?|breaking|current)$/i.test(candidate)){
        place = candidate;
      }
    }

    return await getNewsForPlace(place);
  }

  // =========================================================
  // 6. ORIGINAL RULE-BASED CHIT-CHAT ENGINE
  // =========================================================
  const rules = [
    { test: /\b(who (developed|made|created|built)|your (developer|creator))\b/i,
      reply: () => "I was developed by Mr Manav." },
    { test: /\bhi|hello|hey|yo|hola\b/i,
      reply: () => pick(["Hey there! What's on your mind?", "Hello! How can I help today?", "Hi! Good to see you."]) },
    { test: /\bhow are you\b/i,
      reply: () => "I'm just a bundle of if-statements, but I'm running smoothly! How about you?" },
    { test: /\b(your name|who are you)\b/i,
      reply: () => "I'm ChatSphere — a lightweight chatbot built with plain HTML, CSS, and JavaScript, with math, conversions, weather, news, time zones, Wikipedia, dictionary lookups, and voice." },
    { test: /\b(what can you do|help|capabilities)\b/i,
      reply: () => "I can chat, do math ('15% of 240', 'sqrt(144)+7^2'), convert units and currency ('5 km to miles', '100 usd to inr'), tell you live weather ('weather in Tokyo'), fetch real-time news ('news in France'), tell the time anywhere ('time in Tokyo'), look up capitals ('capital of Japan'), summarize topics from Wikipedia ('who is Marie Curie'), define words ('define serendipity'), sing you a little original song ('sing me a song'), and listen/speak with the mic and speaker buttons. Type /help for a command list." },
    { test: /\bjoke\b/i,
      reply: () => pick([
        "Why do programmers prefer dark mode? Because light attracts bugs.",
        "I told my computer I needed a break, and now it won't stop sending me KitKats.",
        "There are 10 types of people: those who understand binary, and those who don't.",
        "Why did the developer go broke? Because they used up all their cache."
      ]) },
    { test: /\b(time)\b/i,
      reply: () => "Right now it's " + new Date().toLocaleTimeString() + " on your device. (Try 'time in Tokyo' for another city.)" },
    { test: /\b(date|today)\b/i,
      reply: () => "Today's date is " + new Date().toLocaleDateString(undefined, { weekday:'long', year:'numeric', month:'long', day:'numeric' }) + "." },
    { test: /\b(thank|thanks|thx)\b/i,
      reply: () => pick(["You're welcome!", "Anytime!", "Glad I could help."]) },
    { test: /\b(bye|goodbye|see you)\b/i,
      reply: () => "Goodbye! Come back anytime." },
    { test: /\b(sad|upset|tired|stressed)\b/i,
      reply: () => "Sorry to hear that. I'm just a simple bot, but I hope things get easier soon." },
    { test: /\bsphere\b/i,
      reply: () => "That's my namesake! A sphere has no edges — kind of like a conversation that can go anywhere." },
    { test: /\?$/,
      reply: () => pick([
        "That's a good question — I'm a simple bot, so I might not have a deep answer, but tell me more.",
        "Hmm, I don't have a specific answer for that, but I'm listening.",
      ]) }
  ];

  function getRuleReply(message){
    for(const rule of rules){
      if(rule.test.test(message)) return rule.reply();
    }
    return null;
  }

  function getFallbackReply(){
    return pick([
      "I'm not quite sure how to respond to that yet — try math, conversions, weather, capitals, or /help.",
      "Interesting! I don't have a rule for that one, but keep talking.",
      "I didn't quite catch that. Try asking about the weather, a math problem, a conversion, or type /help."
    ]);
  }

  // =========================================================
  // 6b. SING A SONG — original tune + sing-song voice, text always shown
  // =========================================================
  // An original little jingle written for ChatSphere (not based on any
  // existing song) — safe to synthesize and play with no copyright concerns.
  const NOTE_FREQ = {
    C4:261.63, D4:293.66, E4:329.63, F4:349.23, G4:392.00, A4:440.00, B4:493.88,
    C5:523.25, D5:587.33, E5:659.25, F5:698.46, G5:783.99
  };
  const SING_MELODY = [
    ['C4',0.26],['E4',0.26],['G4',0.26],['C5',0.4],
    ['B4',0.26],['G4',0.26],['E4',0.26],['D4',0.4],
    ['E4',0.26],['G4',0.26],['C5',0.26],['G4',0.55]
  ];
  const SING_LINES = [
    "Little sphere of light, spinning through the night,",
    "ask me anything, I'll try to get it right.",
    "Math and weather too, news and words for you,",
    "ChatSphere's here to sing this little tune to you!"
  ];

  let audioCtx = null;
  function getAudioCtx(){
    try{
      if(!audioCtx){
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if(!Ctx) return null;
        audioCtx = new Ctx();
      }
      if(audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    }catch(e){
      return null;
    }
  }

  function playTone(ctx, freq, startTime, duration){
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.18, startTime + 0.03);
    gain.gain.linearRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  // Plays the instrumental jingle. Returns its duration in seconds (0 if
  // the Web Audio API isn't available or playback failed for any reason).
  function playMelody(){
    try{
      const ctx = getAudioCtx();
      if(!ctx) return 0;
      let t = ctx.currentTime + 0.05;
      let total = 0;
      SING_MELODY.forEach(([note, dur]) => {
        playTone(ctx, NOTE_FREQ[note], t, dur);
        t += dur;
        total += dur;
      });
      return total;
    }catch(e){
      return 0;
    }
  }

  // Reads the lyrics aloud with a bit of pitch variation per line so it
  // leans toward "sung" rather than flatly narrated. Independent of the
  // melody — runs (or fails) on its own.
  function singLyricsAloud(delayMs){
    if(!('speechSynthesis' in window)) return;
    try{
      window.speechSynthesis.cancel();
      const pitches = [1.35, 0.85, 1.2, 1.0];
      setTimeout(() => {
        SING_LINES.forEach((line, i) => {
          const utter = new SpeechSynthesisUtterance(line);
          utter.pitch = pitches[i % pitches.length];
          utter.rate = 0.85;
          window.speechSynthesis.speak(utter);
        });
      }, delayMs);
    }catch(e){
      // speech synthesis unavailable — the lyrics are still shown as text
    }
  }

  // Fires both the tune and the sing-song voice. Either (or both) can
  // silently no-op if unsupported/blocked — the lyrics in the chat bubble
  // are the one guaranteed way the "song" always comes through.
  function playSingSequence(){
    const melodyDuration = playMelody();
    singLyricsAloud(melodyDuration > 0 ? melodyDuration * 1000 + 150 : 0);
  }

  function getSingReply(){
    singTriggeredThisTurn = true;
    playSingSequence();
    return `🎵 Here's my song for you:\n\n${SING_LINES.join('\n')} 🎵`;
  }

  // =========================================================
  // 7. SLASH COMMANDS — deterministic shortcuts, bypass NLP
  // =========================================================
  const HELP_TEXT = "Commands:\n/weather <city>\n/news [topic]\n/define <word>\n/capital <country>\n/convert <amount> <unit> to <unit>\n/time <city>\n/wiki <topic>\n/sing — sing you a little original song\n/speak — toggle voice replies\n/clear — wipe the conversation\n/help — show this list";

  async function handleSlashCommand(raw){
    const parts = raw.trim().slice(1).split(/\s+/);
    const cmd = (parts.shift() || '').toLowerCase();
    const args = parts.join(' ').trim();

    switch(cmd){
      case 'weather':
        return args ? await getWeatherForPlace(args) : "Usage: /weather <city> — e.g. /weather Jaipur";
      case 'news':
        return await getNewsForPlace(args || null);
      case 'define':
        return args ? await getDefinitionForWord(args) : "Usage: /define <word>";
      case 'capital':
        return args ? getCapitalForCountry(args) : "Usage: /capital <country>";
      case 'convert': {
        if(!args) return "Usage: /convert <amount> <unit> to <unit> — e.g. /convert 10 usd to inr";
        const parsed = parseConversionQuery(args);
        if(!parsed) return "I couldn't parse that. Try: /convert 10 usd to inr";
        const fromCcy = resolveCurrencyCode(parsed.from);
        const toCcy = resolveCurrencyCode(parsed.to);
        if(fromCcy && toCcy) return await convertCurrency(parsed.amount, fromCcy, toCcy);
        return convertUnit(parsed.amount, parsed.from, parsed.to) || "I couldn't convert those units.";
      }
      case 'time':
        return args ? getTimeForCity(args) : "Usage: /time <city> — e.g. /time Tokyo";
      case 'wiki':
        return args ? await fetchWikipediaSummary(args) : "Usage: /wiki <topic>";
      case 'sing':
        return getSingReply();
      case 'speak':
        ttsEnabled = !ttsEnabled;
        localStorage.setItem(TTS_KEY, ttsEnabled ? '1' : '0');
        updateSpeakButton();
        return ttsEnabled ? "Voice replies are now on — I'll read my answers aloud." : "Voice replies are now off.";
      case 'help':
        return HELP_TEXT;
      default:
        return `Unknown command "/${cmd}". Try /help to see what I support.`;
    }
  }

  // =========================================================
  // MASTER DISPATCH — pluggable skill registry, priority order
  // =========================================================
  const skills = [
    { id:'math', test: m => mathTriggerTest.test(m), handle: m => getMathReply(m) },
    { id:'conversion', test: m => !!parseConversionQuery(m), handle: m => getConversionReply(m) },
    { id:'timezone', test: m => /\btime\s+(?:is\s+it\s+)?(?:currently\s+)?(?:in|at)\s+[a-zA-Z]/i.test(m), handle: m => getTimezoneReply(m) },
    { id:'capital', test: m => /capital of\s+[a-zA-Z]/i.test(m), handle: m => getCapitalReply(m) },
    { id:'fact', test: m => facts.some(f => f.test.test(m)), handle: m => getFactReply(m) },
    { id:'weather', test: m => new RegExp('\\b' + weatherWord + '\\b', 'i').test(m), handle: m => getWeatherReply(m) },
    { id:'news', test: m => /\bnews\b/i.test(m), handle: m => getNewsReply(m) },
    { id:'definition', test: m => /\bdefine\s+[a-zA-Z\-]+/i.test(m) || /definition of\s+[a-zA-Z\-]+/i.test(m) || /meaning of\s+[a-zA-Z\-]+/i.test(m) || /what does\s+[a-zA-Z\-]+\s+mean/i.test(m), handle: m => getDefinitionReply(m) },
    { id:'wiki', test: m => /\b(who is|who was|what is|what are|tell me about)\s+[a-zA-Z]/i.test(m), handle: m => getWikiReply(m) },
    { id:'sing', test: m => /\bsing\b/i.test(m), handle: () => getSingReply() },
    { id:'rule', test: () => true, handle: m => getRuleReply(m) }
  ];

  async function getReply(message){
    singTriggeredThisTurn = false;
    const trimmed = message.trim();
    if(trimmed.startsWith('/')){
      return await handleSlashCommand(trimmed);
    }
    for(const skill of skills){
      if(skill.test(trimmed)){
        const reply = await skill.handle(trimmed);
        if(reply) return reply;
      }
    }
    return getFallbackReply();
  }

  // =========================================================
  // SEND / RECEIVE FLOW
  // =========================================================
  async function handleSend(text){
    text = text.trim();
    if(!text) return;

    if(text.toLowerCase() === '/clear'){
      input.value = '';
      input.style.height = 'auto';
      clearConversation();
      return;
    }

    const userTs = Date.now();
    addMessage(text, 'user', { ts: userTs });
    history.push({ role: 'user', text, ts: userTs });
    saveHistory();
    input.value = '';
    input.style.height = 'auto';
    suggestions.style.display = 'none';

    showTyping();
    const minDelay = new Promise(res => setTimeout(res, 450 + Math.random() * 400));

    try{
      const [reply] = await Promise.all([getReply(text), minDelay]);
      hideTyping();
      const botTs = Date.now();
      addMessage(reply, 'bot', { ts: botTs, animate: true });
      history.push({ role: 'bot', text: reply, ts: botTs });
      saveHistory();
      if(ttsEnabled && !singTriggeredThisTurn) speakText(reply);
    }catch(e){
      hideTyping();
      const errReply = "Something went wrong on my end — try that again.";
      const botTs = Date.now();
      addMessage(errReply, 'bot', { ts: botTs, animate: true });
      history.push({ role: 'bot', text: errReply, ts: botTs });
      saveHistory();
    }
  }

  form.addEventListener('submit', function(e){
    e.preventDefault();
    handleSend(input.value);
  });

  input.addEventListener('keydown', function(e){
    if(e.key === 'Enter' && !e.shiftKey){
      e.preventDefault();
      handleSend(input.value);
    }
  });

  input.addEventListener('input', function(){
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 100) + 'px';
  });

  suggestions.addEventListener('click', function(e){
    const chip = e.target.closest('.chip');
    if(chip) handleSend(chip.textContent);
  });

  // =========================================================
  // HEADER CONTROLS — clear chat, voice reply toggle
  // =========================================================
  function updateSpeakButton(){
    speakToggle.classList.toggle('active', ttsEnabled);
    speakToggle.classList.toggle('muted', !ttsEnabled);
    speakToggle.setAttribute('aria-pressed', String(ttsEnabled));
    speakToggle.title = ttsEnabled ? 'Voice replies on (click to mute)' : 'Toggle voice replies';
  }
  updateSpeakButton();

  speakToggle.addEventListener('click', function(){
    ttsEnabled = !ttsEnabled;
    localStorage.setItem(TTS_KEY, ttsEnabled ? '1' : '0');
    updateSpeakButton();
    if(!ttsEnabled) window.speechSynthesis && window.speechSynthesis.cancel();
    showToast(ttsEnabled ? 'Voice replies on' : 'Voice replies off');
  });

  clearBtn.addEventListener('click', function(){
    clearConversation();
  });

  // =========================================================
  // VOICE INPUT — Web Speech API (where supported)
  // =========================================================
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(SpeechRecognitionCtor){
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    let listening = false;

    recognition.addEventListener('result', function(e){
      const transcript = e.results[0][0].transcript;
      input.value = transcript;
      input.dispatchEvent(new Event('input'));
      handleSend(transcript);
    });

    recognition.addEventListener('end', function(){
      listening = false;
      micBtn.classList.remove('recording');
      micBtn.setAttribute('aria-pressed', 'false');
    });

    recognition.addEventListener('error', function(e){
      listening = false;
      micBtn.classList.remove('recording');
      micBtn.setAttribute('aria-pressed', 'false');
      if(e.error === 'not-allowed' || e.error === 'service-not-allowed'){
        showToast("Microphone access was blocked — allow it in your browser settings.");
      }else if(e.error !== 'no-speech' && e.error !== 'aborted'){
        showToast("Voice input hit a snag — try again.");
      }
    });

    micBtn.addEventListener('click', function(){
      if(listening){
        recognition.stop();
        return;
      }
      try{
        recognition.start();
        listening = true;
        micBtn.classList.add('recording');
        micBtn.setAttribute('aria-pressed', 'true');
      }catch(e){
        showToast("Couldn't start the microphone — try again.");
      }
    });
  }else{
    micBtn.classList.add('unsupported');
    micBtn.title = "Voice input isn't supported in this browser";
    micBtn.addEventListener('click', function(){
      showToast("Voice input isn't supported in this browser.");
    });
  }

  // =========================================================
  // BOOT — restore saved history, or show the welcome message
  // =========================================================
  const restored = loadHistory();
  if(!restored){
    setTimeout(() => {
      const welcome = "Welcome to ChatSphere! I can chat, do math, convert units & currency, check live weather, fetch real-time news, tell the time anywhere, look up capitals, summarize topics from Wikipedia, define words, sing you a little song, and talk back with voice. Ask me anything, or type /help.";
      addMessage(welcome, 'bot', { ts: Date.now(), animate: true });
      history.push({ role: 'bot', text: welcome, ts: Date.now() });
      saveHistory();
    }, 300);
  }
})();