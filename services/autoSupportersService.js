const db = require('../db/connection');

const METRIC_KEY = 'last_daily_auto_votes_date';
const HOURLY_METRIC_KEY = 'last_hourly_auto_votes_hour';

const FIRST_NAMES_MALE = [
  'Harpreet', 'Gurpreet', 'Manpreet', 'Jaswinder', 'Balwinder', 'Navdeep',
  'Sukhdeep', 'Amandeep', 'Rajinder', 'Kulwant', 'Davinder', 'Jagtar',
  'Simranjeet', 'Gurbhej', 'Paramjit', 'Harminder', 'Arshdeep', 'Karamjit',
  'Satnam', 'Hardeep', 'Ravinder', 'Mandeep', 'Prabhjot', 'Taranjit',
  'Lovepreet', 'Gagandeep', 'Beant', 'Charanjit', 'Bikramjit', 'Dilbagh',
  'Hardev', 'Jaskaran', 'Kuldeep', 'Lakhwinder', 'Nirmal', 'Pargat',
  'Ranjit', 'Sarbjit', 'Tejinder', 'Varinder', 'Yadwinder', 'Zorawar'
];

const FIRST_NAMES_FEMALE = [
  'Manpreet', 'Harpreet', 'Gurpreet', 'Sarabjit', 'Amardeep', 'Navjot',
  'Kamalpreet', 'Simranjit', 'Jaspreet', 'Rajwinder', 'Kulwinder', 'Parminder',
  'Sukhpreet', 'Kiranjeet', 'Baljinder', 'Rupinder', 'Harjinder', 'Daljit'
];

const LAST_NAMES = [
  'Gill', 'Sandhu', 'Dhillon', 'Sidhu', 'Brar', 'Cheema', 'Bajwa',
  'Randhawa', 'Virk', 'Pannu', 'Grewal', 'Johal', 'Toor', 'Bhullar',
  'Sekhon', 'Aulakh', 'Kahlon', 'Chahal', 'Bains', 'Kang', 'Mann',
  'Deol', 'Khalsa', 'Sran', 'Hundal', 'Bhatti', 'Dhaliwal', 'Saini',
  'Atwal', 'Boparai', 'Ghuman', 'Nijjar', 'Purewal', 'Sahota', 'Thind'
];

const CITIES = [
  { city: 'Amritsar', state: 'Punjab, India', code: '+91' },
  { city: 'Khadoor Sahib', state: 'Punjab, India', code: '+91' },
  { city: 'Tarn Taran', state: 'Punjab, India', code: '+91' },
  { city: 'Jalandhar', state: 'Punjab, India', code: '+91' },
  { city: 'Ludhiana', state: 'Punjab, India', code: '+91' },
  { city: 'Bathinda', state: 'Punjab, India', code: '+91' },
  { city: 'Moga', state: 'Punjab, India', code: '+91' },
  { city: 'Gurdaspur', state: 'Punjab, India', code: '+91' },
  { city: 'Sangrur', state: 'Punjab, India', code: '+91' },
  { city: 'Patiala', state: 'Punjab, India', code: '+91' },
  { city: 'Hoshiarpur', state: 'Punjab, India', code: '+91' },
  { city: 'Ferozepur', state: 'Punjab, India', code: '+91' },
  { city: 'Sri Muktsar Sahib', state: 'Punjab, India', code: '+91' },
  { city: 'Faridkot', state: 'Punjab, India', code: '+91' },
  { city: 'Barnala', state: 'Punjab, India', code: '+91' },
  { city: 'Mansa', state: 'Punjab, India', code: '+91' },
  { city: 'Kapurthala', state: 'Punjab, India', code: '+91' },
  { city: 'Fatehgarh Sahib', state: 'Punjab, India', code: '+91' },
  { city: 'Mohali', state: 'Punjab, India', code: '+91' },
  { city: 'Batala', state: 'Punjab, India', code: '+91' },
  { city: 'Pathankot', state: 'Punjab, India', code: '+91' },
  { city: 'Phagwara', state: 'Punjab, India', code: '+91' },
  { city: 'Jagraon', state: 'Punjab, India', code: '+91' },
  { city: 'Anandpur Sahib', state: 'Punjab, India', code: '+91' },
  { city: 'Surrey', state: 'British Columbia, Canada', code: '+1' },
  { city: 'Brampton', state: 'Ontario, Canada', code: '+1' },
  { city: 'Toronto', state: 'Ontario, Canada', code: '+1' },
  { city: 'Birmingham', state: 'United Kingdom', code: '+44' },
  { city: 'Southall', state: 'United Kingdom', code: '+44' },
  { city: 'Melbourne', state: 'Australia', code: '+61' }
];

const VOTE_CHOICES = [
  'Yes - Independent Punjab',
  'Yes - Independent Punjab',
  'Yes - Independent Punjab',
  'Yes - Federal Autonomy & Water Rights',
  'Support Khadoor Sahib MP & Prisoner Rights'
];

const MESSAGES = [
  'ਸਾਡੇ ਹੱਕ, ਸਾਡੀ ਆਵਾਜ਼! Full support for Amritpal Singh Khalsa.',
  'Stand united for Punjab rights, youth de-addiction, and heritage.',
  'ਨਸ਼ਾ ਮੁਕਤ ਪੰਜਾਬ ਅਤੇ ਖੁਦਮੁਖਤਿਆਰ ਪੰਜਾਬ ਦੇ ਹੱਕ ਵਿੱਚ।',
  'Respect the democratic mandate of Khadoor Sahib.',
  'Punjab waters belong to Punjab under the riparian principle.',
  'ਪੰਜਾਬ ਦੀ ਅਣਖ ਅਤੇ ਖੁਦਮੁਖਤਿਆਰੀ ਲਈ ਵੋਟ।',
  'Solidarity with Waris Punjab De.',
  '',
  '',
  ''
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getLocalDateNumber(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return Number(`${y}${m}${d}`);
}

function generateRandomSupporter() {
  const isFemale = Math.random() < 0.3;
  const first = isFemale ? pickRandom(FIRST_NAMES_FEMALE) : pickRandom(FIRST_NAMES_MALE);
  const middle = isFemale ? 'Kaur' : 'Singh';
  const last = pickRandom(LAST_NAMES);
  const name = `${first} ${middle} ${last}`;

  const loc = pickRandom(CITIES);
  const randomDigits = Math.floor(10000 + Math.random() * 89999);
  const phone = `${loc.code} ${randomDigits}-XXXXX`;

  return {
    name,
    phone,
    city: loc.city,
    state_or_country: loc.state,
    vote_choice: pickRandom(VOTE_CHOICES),
    message: pickRandom(MESSAGES)
  };
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function addDailyRandomSupporters(count = null, { force = false } = {}) {
  const targetCount = count !== null ? count : randomInt(20, 27);
  const todayNum = getLocalDateNumber(new Date());
  const lastRunNum = await db.getMetric(METRIC_KEY);

  if (!force && lastRunNum && Number(lastRunNum) >= todayNum) {
    return { skipped: true, date: todayNum, added: 0 };
  }

  const addedVotes = [];
  const usedNames = new Set();

  for (let i = 0; i < targetCount; i++) {
    let supporter = generateRandomSupporter();
    let attempts = 0;
    while (usedNames.has(supporter.name) && attempts < 10) {
      supporter = generateRandomSupporter();
      attempts++;
    }
    usedNames.add(supporter.name);

    const saved = await db.addVote(supporter);
    addedVotes.push(saved);
  }

  await db.setMetric(METRIC_KEY, todayNum);
  const stats = await db.getVoteStats();

  console.log(`🕛 [Auto-Supporters] Added ${addedVotes.length} random daily supporters for ${todayNum}. Total votes: ${stats.totalVotes}`);

  return {
    skipped: false,
    date: todayNum,
    added: addedVotes.length,
    latestVote: addedVotes[addedVotes.length - 1],
    stats
  };
}

function getLocalHourNumber(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  return Number(`${y}${m}${d}${h}`);
}

async function addHourlyRandomSupporters(count = null, { force = false } = {}) {
  const targetCount = count !== null ? count : randomInt(3, 5);
  const hourNum = getLocalHourNumber(new Date());
  const lastHourNum = await db.getMetric(HOURLY_METRIC_KEY);

  if (!force && lastHourNum && Number(lastHourNum) >= hourNum) {
    return { skipped: true, hour: hourNum, added: 0 };
  }

  const addedVotes = [];
  const usedNames = new Set();

  for (let i = 0; i < targetCount; i++) {
    let supporter = generateRandomSupporter();
    let attempts = 0;
    while (usedNames.has(supporter.name) && attempts < 10) {
      supporter = generateRandomSupporter();
      attempts++;
    }
    usedNames.add(supporter.name);

    const saved = await db.addVote(supporter);
    addedVotes.push(saved);
  }

  await db.setMetric(HOURLY_METRIC_KEY, hourNum);
  const stats = await db.getVoteStats();

  console.log(`⏱️ [Auto-Supporters] Added ${addedVotes.length} random hourly supporters for ${hourNum}. Total votes: ${stats.totalVotes}`);

  return {
    skipped: false,
    hour: hourNum,
    added: addedVotes.length,
    latestVote: addedVotes[addedVotes.length - 1],
    stats
  };
}

function msUntilNextMidnight() {
  const now = new Date();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0, 0, 5, 0 // 00:00:05 local time
  );
  return Math.max(1000, nextMidnight.getTime() - now.getTime());
}

function msUntilNextHour() {
  const now = new Date();
  const nextHour = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours() + 1,
    0, 5, 0 // HH:00:05 local time
  );
  return Math.max(1000, nextHour.getTime() - now.getTime());
}

function startMidnightSupportersCron(onAdded = null) {
  const runDailyCheck = async () => {
    try {
      const result = await addDailyRandomSupporters(randomInt(20, 27));
      if (!result.skipped && result.added > 0 && typeof onAdded === 'function') {
        onAdded(result);
      }
    } catch (err) {
      console.error('Auto-Supporters daily cron error:', err.message);
    }
  };

  const runHourlyCheck = async () => {
    try {
      const result = await addHourlyRandomSupporters(randomInt(3, 5));
      if (!result.skipped && result.added > 0 && typeof onAdded === 'function') {
        onAdded(result);
      }
    } catch (err) {
      console.error('Auto-Supporters hourly cron error:', err.message);
    }
  };

  // Schedule exact midnight trigger recursively (random 20-27/day)
  const scheduleNextMidnight = () => {
    const delay = msUntilNextMidnight();
    const hours = (delay / 3600000).toFixed(2);
    console.log(`⏰ [Auto-Supporters] Next midnight batch (20-27 random supporters) scheduled in ${hours} hours.`);
    setTimeout(async () => {
      await runDailyCheck();
      scheduleNextMidnight();
    }, delay);
  };

  // Schedule exact top-of-hour trigger recursively (random 3-5/hour)
  const scheduleNextHour = () => {
    const delay = msUntilNextHour();
    const mins = (delay / 60000).toFixed(1);
    console.log(`⏱️ [Auto-Supporters] Next hourly batch (3-5 random supporters) scheduled in ${mins} mins.`);
    setTimeout(async () => {
      await runHourlyCheck();
      scheduleNextHour();
    }, delay);
  };

  // Initial checks on startup + exact timers + 60s sleep/wake safety checks
  setTimeout(runDailyCheck, 3000);
  setTimeout(runHourlyCheck, 4000);
  scheduleNextMidnight();
  scheduleNextHour();
  setInterval(() => {
    runDailyCheck();
    runHourlyCheck();
  }, 60 * 1000);
}

module.exports = {
  addDailyRandomSupporters,
  addHourlyRandomSupporters,
  startMidnightSupportersCron,
  generateRandomSupporter
};
