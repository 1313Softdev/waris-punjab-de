const db = require('../db/connection');
const newsService = require('../services/newsService');

async function seed() {
  console.log('🌱 Starting database seed script...');
  await db.initDatabase();

  console.log('📰 Populating latest news articles from Punjab sources...');
  await newsService.getNews({ source: 'all' });

  const stats = await db.getVoteStats();
  console.log('✅ Seed completed successfully!');
  console.log(`📊 Total Supporters in DB: ${stats.totalVotes}`);
  console.log(`🏙️ Top Cities:`, stats.topCities.map(c => `${c.city} (${c.count})`).join(', '));
  process.exit(0);
}

seed().catch(err => {
  console.error('Seed error:', err);
  process.exit(1);
});
